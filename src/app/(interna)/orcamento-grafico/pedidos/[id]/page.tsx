'use client'

/**
 * Andamento do Pedido/Proposta — status fiel (spec comercial-pedido-status-fiel).
 * Tela enxuta: cabeçalho com fases, pré-impressão como cartão central, conversa com o
 * representante em ícone, e o histórico completo na aba Log. As transições (avançar,
 * perdido, cancelar, devolver) ficam no menu ⋮.
 */
import { useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  Title, Stack, Group, Paper, Text, Badge, Button, Loader, Center, Timeline,
  Select, Textarea, Modal, Tooltip, Alert, Tabs, Menu, ActionIcon, Stepper, PasswordInput,
} from '@mantine/core'
import PedidoPropostaForm from '../PedidoPropostaForm'
import PreImpressaoCard from '@/components/comercial/PreImpressaoCard'
import AlteracaoRepBanner from '@/components/comercial/AlteracaoRepBanner'
import { BotaoChatDocumento } from '@/components/comercial/PainelChatRepresentante'
import FluxoPedidoBanner from '@/components/comercial/FluxoPedidoBanner'
import MenuPropostaComercial from '@/components/comercial/MenuPropostaComercial'
import FichaMasterPedidoPanel from '@/components/comercial/FichaMasterPedidoPanel'
import PreImpressaoVerificacaoPanel from '@/components/comercial/PreImpressaoVerificacaoPanel'
import MateriaisPedidoPanel from '@/components/comercial/MateriaisPedidoPanel'
import { usePedidoFluxo } from '@/components/comercial/usePedidoFluxo'
import {
  IconArrowBack, IconArrowRight, IconArrowBackUp, IconCircleCheck, IconAlertTriangle,
  IconDots, IconCalculator, IconExternalLink, IconBan, IconThumbDown,
} from '@tabler/icons-react'
import { api } from '@/lib/api'
import { notifications } from '@mantine/notifications'

const STATUS_MACRO_CONFIG: Record<string, { color: string; label: string }> = {
  RECEBIDO: { color: 'gray', label: 'Recebido' },
  EM_PRE_IMPRESSAO: { color: 'blue', label: 'Em pré-impressão' },
  EM_ORCAMENTO: { color: 'cyan', label: 'Em orçamento' },
  EM_APROVACAO: { color: 'grape', label: 'Em aprovação' },
  APROVADO: { color: 'teal', label: 'Aprovado' },
  EM_PRODUCAO: { color: 'indigo', label: 'Em produção' },
  FATURADO: { color: 'green', label: 'Faturado' },
  PERDIDO: { color: 'red', label: 'Perdido' },
  CANCELADO: { color: 'dark', label: 'Cancelado' },
}

const SITUACAO_LABEL: Record<string, string> = {
  TRIAGEM: 'Triagem',
  PRE_IMPRESSAO_EM_ANDAMENTO: 'Pré-impressão em andamento',
  PRE_IMPRESSAO_AGUARDA_INFO: 'Aguardando informação',
  ORCAMENTO_EM_ANDAMENTO: 'Orçamento em andamento',
  PROPOSTA_ENVIADA_AGUARDA_CLIENTE: 'Proposta enviada (aguarda cliente)',
  APROVACAO_ARTE_PENDENTE: 'Aprovação de arte pendente',
  PROVA_PENDENTE: 'Prova pendente',
  APROVADO: 'Aprovado',
  EM_PRODUCAO: 'Em produção',
  FATURADO: 'Faturado',
  PERDIDO: 'Perdido',
  CANCELADO: 'Cancelado',
}

const SETOR_LABEL: Record<string, string> = {
  PRE_IMPRESSAO: 'Pré-impressão', ORCAMENTO: 'Orçamento', COMERCIAL: 'Comercial',
  REPRESENTANTE: 'Representante', CLIENTE: 'Cliente',
}

const TIPO_DERIVADO_LABEL: Record<string, string> = {
  REPETICAO: 'Repetição', ALTERACAO: 'Alteração', PRODUTO_NOVO: 'Produto novo',
}

const ORCAMENTO_STATUS_LABEL: Record<string, { label: string; color: string }> = {
  RASCUNHO: { label: 'Em cálculo', color: 'gray' },
  ENVIADO: { label: 'Enviado', color: 'blue' },
  APROVADO: { label: 'Aprovado', color: 'teal' },
  CONVERTIDO: { label: 'Convertido em pedido', color: 'green' },
  RECUSADO: { label: 'Recusado', color: 'red' },
}

/** Fases exibidas na barra, em ordem. APROVADO conta como Aprovação concluída. */
const FASES: { macro: string; label: string }[] = [
  { macro: 'RECEBIDO', label: 'Recebido' },
  { macro: 'EM_PRE_IMPRESSAO', label: 'Pré-impressão' },
  { macro: 'EM_ORCAMENTO', label: 'Orçamento' },
  { macro: 'EM_APROVACAO', label: 'Aprovação' },
  { macro: 'EM_PRODUCAO', label: 'Produção' },
]

function indiceFase(macro?: string): number {
  if (!macro) return 0
  if (macro === 'APROVADO') return 4
  if (macro === 'FATURADO') return FASES.length
  const i = FASES.findIndex((f) => f.macro === macro)
  return i < 0 ? 0 : i
}

function fmtTempo(min?: number | null): string {
  if (min == null) return ''
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h ${min % 60} min`
  return `${Math.floor(h / 24)} d ${h % 24} h`
}

interface Evento {
  id: string
  tipoEvento?: string | null
  origem?: string | null
  usuarioId?: string | null
  motivo?: string | null
  setorOrigem?: string | null
  setorDestino?: string | null
  situacaoAnterior?: string | null
  situacaoNova?: string | null
  estadoAnterior?: string | null
  estadoNovo?: string | null
  criadoEm: string
}

interface Situacao {
  situacaoInterna: string
  statusMacro: string
  setorResponsavel?: string | null
  rodada: number
  tempoParadoMinutos?: number | null
}

interface TransicoesResp {
  situacaoAtual: string
  avanco: string[]
  retorno: string[]
}

function fmt(d: string): string {
  return new Date(d).toLocaleString('pt-BR')
}

export default function DetalhePedidoStatusPage() {
  const router = useRouter()
  const params = useParams()
  const id = params?.id as string

  // Aba inicial: ?aba=dados abre direto a edição dos campos do pedido.
  const [aba, setAba] = useState<string>('andamento')
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('aba') === 'dados') setAba('dados')
  }, [])
  const fluxo = usePedidoFluxo({ pedidoId: id })
  const [situacao, setSituacao] = useState<Situacao | null>(null)
  const [transicoes, setTransicoes] = useState<TransicoesResp | null>(null)
  const [eventos, setEventos] = useState<Evento[]>([])
  const [pedido, setPedido] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [acao, setAcao] = useState(false)
  const [pedidoVenda, setPedidoVenda] = useState<{ id: string; numero: number; status: string; situacaoLiberacao: string | null } | null>(null)

  const [devolverSetor, setDevolverSetor] = useState<string | null>(null)
  const [devolverMotivo, setDevolverMotivo] = useState('')
  const [modalDevolver, setModalDevolver] = useState(false)
  const [modalLiberar, setModalLiberar] = useState(false)
  const [senhaLiberar, setSenhaLiberar] = useState('')

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const [sit, tr, lt, det, pv] = await Promise.all([
        api.get(`/orcamento-grafico/pedidos-proposta/${id}/situacao`).then((r) => r.data).catch(() => null),
        api.get(`/orcamento-grafico/pedidos-proposta/${id}/transicoes`).then((r) => r.data).catch(() => null),
        api.get(`/orcamento-grafico/pedidos-proposta/${id}/linha-do-tempo`, { params: { size: 200 } }).then((r) => r.data).catch(() => null),
        api.get(`/orcamento-grafico/pedidos-proposta/${id}`).then((r) => r.data).catch(() => null),
        api.get(`/orcamento-grafico/pedidos-proposta/${id}/pedido-venda`).then((r) => r.data).catch(() => null),
      ])
      setSituacao(sit)
      setTransicoes(tr)
      setEventos(lt?.itens ?? [])
      setPedido(det)
      setPedidoVenda(pv?.pedidoVenda ?? null)
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao carregar', color: 'red' })
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { document.title = `Pedido ${pedido?.numero ?? ''}` }, [pedido])

  async function transicionar(destino: string, motivo?: string) {
    setAcao(true)
    try {
      await api.post(`/orcamento-grafico/pedidos-proposta/${id}/transicao`, { destino, motivo })
      notifications.show({ title: 'Transição aplicada', message: SITUACAO_LABEL[destino] ?? destino, color: 'green' })
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Não foi possível', message: err?.response?.data?.message || 'Falha na transição', color: 'red' })
    } finally {
      setAcao(false)
    }
  }

async function liberarPcp() {
  setAcao(true)
  try {
    const { data } = await api.post(`/orcamento-grafico/pedidos-proposta/${id}/liberar`, { senha: senhaLiberar || undefined })
    const ops = (data?.opsEmitidas ?? []).filter((o: any) => o.status === 'ok').map((o: any) => o.numero)
    notifications.show({ title: 'Liberado para o PCP', message: ops.length ? `OP(s) gerada(s): ${ops.join(', ')}.` : 'Liberado. Nenhuma OP nova foi gerada.', color: 'green' })
    setModalLiberar(false)
    setSenhaLiberar('')
    carregar()
  } catch (err: any) {
    const d = err?.response?.data
    const msg = d?.code === 'FASES_PENDENTES'
      ? (d?.fasesPendentes ?? []).map((f: any) => `• ${f.motivo}`).join('\n')
      : d?.message || 'Falha ao liberar para o PCP'
    notifications.show({ title: 'Não foi possível liberar', message: msg, color: 'red', autoClose: 9000 })
  } finally {
    setAcao(false)
  }
}

async function efetivarPedido() {
  if (!window.confirm('Efetivar o pedido? Será criado o Pedido de Venda em Vendas, ainda não liberado para faturamento.')) return
  setAcao(true)
  try {
    const { data } = await api.post(`/orcamento-grafico/pedidos-proposta/${id}/efetivar`, {})
    notifications.show({ title: 'Pedido efetivado', message: `Pedido de Venda ${data?.numeroPedido ?? ''} criado (produzindo, ainda não liberado para faturamento).`, color: 'green' })
    carregar()
  } catch (err: any) {
    notifications.show({ title: 'Não foi possível efetivar', message: err?.response?.data?.message || 'Falha ao efetivar o pedido', color: 'red' })
  } finally {
    setAcao(false)
  }
}

  async function solicitarConferencia() {
    setAcao(true)
    try {
      await api.post(`/orcamento-grafico/comercial/pedidos-proposta/${id}/conferencia-calculo/solicitar`)
      notifications.show({ title: 'Enviado para conferência', message: 'O orçamento foi avisado para conferir o cálculo.', color: 'green' })
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Não foi possível', message: err?.response?.data?.message || 'Falha ao pedir a conferência', color: 'red' })
    } finally {
      setAcao(false)
    }
  }
  function encerrar(dest: string) {
    const motivo = window.prompt(`Motivo para ${SITUACAO_LABEL[dest]} (mín. 5 caracteres):`) || ''
    if (motivo.trim().length >= 5) void transicionar(dest, motivo.trim())
  }

  async function devolver() {
    if (!devolverSetor || devolverMotivo.trim().length < 5) return
    setAcao(true)
    try {
      await api.post(`/orcamento-grafico/pedidos-proposta/${id}/devolver`, {
        setorDestino: devolverSetor, motivo: devolverMotivo.trim(),
      })
      notifications.show({ title: 'Devolvido', message: `Para ${SETOR_LABEL[devolverSetor] ?? devolverSetor}.`, color: 'green' })
      setModalDevolver(false); setDevolverSetor(null); setDevolverMotivo('')
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Não foi possível devolver', message: err?.response?.data?.message || 'Falha', color: 'red' })
    } finally {
      setAcao(false)
    }
  }

  if (loading && !pedido) return <Center py="xl"><Loader /></Center>

  const temStatusFiel = !!situacao?.statusMacro
  const macro = situacao?.statusMacro
  const macroCfg = macro ? STATUS_MACRO_CONFIG[macro] : null
  const encerrado = macro === 'PERDIDO' || macro === 'CANCELADO'
  const faseAtual = indiceFase(macro)
  const podeConferir = !!pedido?.podeConferirCalculo && !!pedido?.orcamentoGraficoId
  const avancos = (transicoes?.avanco ?? []).filter((d) => d !== 'PERDIDO' && d !== 'CANCELADO')
  const podePerdido = transicoes?.avanco.includes('PERDIDO')
  const podeCancelar = transicoes?.avanco.includes('CANCELADO')
  const temRetorno = (transicoes?.retorno.length ?? 0) > 0
  const orcStatus = pedido?.orcamentoStatus ? (ORCAMENTO_STATUS_LABEL[pedido.orcamentoStatus] ?? { label: pedido.orcamentoStatus, color: 'gray' }) : null
  const comQuem = situacao?.setorResponsavel ? (SETOR_LABEL[situacao.setorResponsavel] || situacao.setorResponsavel) : null
  const tempo = fmtTempo(situacao?.tempoParadoMinutos)

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-start" wrap="wrap">
        <Group gap="xs" align="center">
          <Button variant="subtle" leftSection={<IconArrowBack size={16} />} onClick={() => router.push('/orcamento-grafico/pedidos')}>
            Voltar
          </Button>
          <Title order={3}>Pedido / Proposta nº {pedido?.numero ?? '—'}</Title>
          {macroCfg && <Badge color={macroCfg.color} size="lg">{macroCfg.label}</Badge>}
          {pedido?.origem === 'REPRESENTANTE' && <Badge variant="light" color="grape">Representante</Badge>}
          {pedido?.tipoPedidoDerivado && (
            <Badge variant="light" color="gray">{TIPO_DERIVADO_LABEL[pedido.tipoPedidoDerivado] || pedido.tipoPedidoDerivado}</Badge>
          )}
          {pedido?.classificacaoAConfirmar && <Badge variant="light" color="yellow">revisar classificação</Badge>}
          {pedido?.tipoPedidoDivergente && <Badge variant="light" color="orange">tipo divergente</Badge>}
          {situacao && situacao.rodada > 1 && <Badge variant="light" color="orange">{situacao.rodada}ª rodada</Badge>}
          {pedido && !pedido.preImpressaoVerificadaEm && <Badge color="yellow" variant="light" size="lg">Pré-impressão a verificar</Badge>}
          {pedido?.conferenciaCalculo === 'EM_CONFERENCIA' && (
            <Badge color="yellow" variant="light" size="lg">{pedido.conferenciaInvalidada ? 'Conferência de cálculo a refazer' : 'Em conferência de cálculo'}</Badge>
          )}
          {pedido?.conferenciaCalculo === 'CONCLUIDA' && <Badge color="green" variant="light" size="lg">Conferência de cálculo concluída</Badge>}
        </Group>
        <Group gap="xs">
          {pedido?.origem === 'REPRESENTANTE' && <BotaoChatDocumento origem={{ tipo: 'pedido', id }} soIcone />}
          <Tooltip label={podeConferir ? 'Abrir o orçamento e ver o cálculo' : 'Disponível quando o orçamento for concluído'}>
            <span>
              <Button variant="light" color="cyan" leftSection={<IconCalculator size={16} />} disabled={!podeConferir}
                onClick={() => router.push(`/orcamento-grafico/${pedido.orcamentoGraficoId}`)}>
                Ver cálculo
              </Button>
            </span>
          </Tooltip>
          {!pedido?.liberadoPcpEm && (pedido?.orcamentoStatus === 'APROVADO' || pedido?.orcamentoStatus === 'CONVERTIDO') && (
            <Tooltip label="Gera as OPs dos itens e libera o PCP. É diferente de efetivar a venda.">
              <Button color="indigo" leftSection={<IconArrowRight size={16} />} loading={acao} onClick={() => { setSenhaLiberar(''); setModalLiberar(true) }}>
                Liberar para PCP
              </Button>
            </Tooltip>
          )}
          {pedido?.liberadoPcpEm && <Badge color="indigo" variant="light" size="lg">Liberado para o PCP</Badge>}
          {pedido?.orcamentoStatus === 'APROVADO' && !pedidoVenda && (
            <Button color="teal" leftSection={<IconArrowRight size={16} />} loading={acao} onClick={() => void efetivarPedido()}>
              Efetivar pedido
            </Button>
          )}
          {pedidoVenda && (
            <Tooltip label="Abrir o Pedido de Venda em Vendas">
              <Button variant="light" color="teal" onClick={() => router.push(`/vendas/pedidos/${pedidoVenda.id}`)}>
                Pedido de Venda nº {pedidoVenda.numero}{pedidoVenda.situacaoLiberacao === 'PRODUZINDO' ? ' · Produzindo' : ''}
              </Button>
            </Tooltip>
          )}
          {pedido?.podeSolicitarConferencia && (
            <Button color="cyan" leftSection={<IconCalculator size={16} />} loading={acao} onClick={() => void solicitarConferencia()}>
              Enviar para conferência de cálculo
            </Button>
          )}
          {pedido?.orcamentoGraficoId && <MenuPropostaComercial orcamentoId={pedido.orcamentoGraficoId} rotulo="Proposta" />}
          {!encerrado && (avancos.length > 0 || podePerdido || podeCancelar || temRetorno) && (
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon variant="default" size="lg" aria-label="Mais ações" loading={acao}><IconDots size={18} /></ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                {avancos.map((d) => (
                  <Menu.Item key={d} leftSection={<IconArrowRight size={14} />} onClick={() => transicionar(d)}>
                    {SITUACAO_LABEL[d] || d}
                  </Menu.Item>
                ))}
                {temRetorno && (
                  <Menu.Item leftSection={<IconArrowBackUp size={14} />} onClick={() => setModalDevolver(true)}>
                    Devolver para…
                  </Menu.Item>
                )}
                {(podePerdido || podeCancelar) && (avancos.length > 0 || temRetorno) && <Menu.Divider />}
                {podePerdido && (
                  <Menu.Item color="orange" leftSection={<IconThumbDown size={14} />} onClick={() => encerrar('PERDIDO')}>Marcar como perdido</Menu.Item>
                )}
                {podeCancelar && (
                  <Menu.Item color="red" leftSection={<IconBan size={14} />} onClick={() => encerrar('CANCELADO')}>Cancelar pedido</Menu.Item>
                )}
              </Menu.Dropdown>
            </Menu>
          )}
        </Group>
      </Group>

      {pedido && (pedido.produtoNome || pedido.clienteNome) && (
        <Paper px="md" py="xs" withBorder radius="md">
          <Group gap="lg" wrap="wrap">
            <Text size="sm"><Text span c="dimmed" size="xs">Produto </Text><Text span fw={700}>{pedido.produtoNome || '—'}</Text></Text>
            {pedido.tipoEmbalagem && <Text size="sm"><Text span c="dimmed" size="xs">Tipo </Text>{pedido.tipoEmbalagem}</Text>}
            {(pedido.tiragensTexto || pedido.quantidade) && (
              <Text size="sm"><Text span c="dimmed" size="xs">Tiragens </Text>{pedido.tiragensTexto || pedido.quantidade}</Text>
            )}
            {pedido.clienteNome && <Text size="sm"><Text span c="dimmed" size="xs">Cliente </Text>{pedido.clienteNome}</Text>}
          </Group>
        </Paper>
      )}
      {temStatusFiel && !encerrado && (
        <Paper p="md" withBorder radius="md">
          <Stepper active={faseAtual} size="sm" allowNextStepsSelect={false}>
            {FASES.map((f, i) => (
              <Stepper.Step
                key={f.macro}
                label={f.label}
                description={i === faseAtual && comQuem ? `Com: ${comQuem}${tempo ? ` · ${tempo}` : ''}` : undefined}
              />
            ))}
          </Stepper>
          {situacao && (
            <Text size="xs" c="dimmed" mt="sm">
              Situação: {SITUACAO_LABEL[situacao.situacaoInterna] || situacao.situacaoInterna}
            </Text>
          )}
        </Paper>
      )}

      {encerrado && (
        <Alert color={macro === 'PERDIDO' ? 'orange' : 'red'} icon={<IconBan size={16} />}
          title={macro === 'PERDIDO' ? 'Pedido perdido' : 'Pedido cancelado'}>
          Este pedido foi encerrado. O histórico está na aba Log.
        </Alert>
      )}

      <Tabs value={aba} onChange={(v) => setAba(v || 'andamento')} keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="andamento">Andamento</Tabs.Tab>
          <Tabs.Tab value="dados">Dados do pedido</Tabs.Tab>
          <Tabs.Tab value="ficha">Ficha Master e Sigla</Tabs.Tab>
          <Tabs.Tab value="materiais">Imagens e envios</Tabs.Tab>
          <Tabs.Tab value="log">Log</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="dados" pt="md">
          <PedidoPropostaForm pedidoId={id} />
        </Tabs.Panel>

        <Tabs.Panel value="ficha" pt="md">
          <FichaMasterPedidoPanel pedidoId={id} setor="COMERCIAL" somenteLeitura={fluxo.bloqueado('COMERCIAL')} onSalvo={fluxo.recarregar} />
        </Tabs.Panel>

        <Tabs.Panel value="materiais" pt="md">
          <MateriaisPedidoPanel pedidoId={id} />
        </Tabs.Panel>

        <Tabs.Panel value="andamento" pt="md">
          <Stack gap="md">
            {!temStatusFiel && (
              <Alert color="gray" icon={<IconAlertTriangle size={16} />}>
                Este pedido ainda não tem o status detalhado disponível.
              </Alert>
            )}

            <FluxoPedidoBanner pedidoId={id} onChanged={() => { void carregar(); void fluxo.recarregar() }} />
            {pedido?.origem === 'REPRESENTANTE' && <AlteracaoRepBanner pedidoId={id} onDecidido={carregar} />}

            <PreImpressaoVerificacaoPanel pedidoId={id} editavel={false} />
            <PreImpressaoCard pedidoId={id} onChanged={carregar} />

            <Paper p="md" withBorder radius="md">
              <Group justify="space-between" wrap="nowrap">
                <Group gap="sm">
                  <Text fw={600}>Orçamento</Text>
                  {pedido?.orcamentoGraficoId ? (
                    orcStatus && <Badge variant="light" color={orcStatus.color}>{orcStatus.label}</Badge>
                  ) : (
                    <Text size="sm" c="dimmed">Ainda não encaminhado ao Orçamento</Text>
                  )}
                  {pedido?.quemEnviaProposta && (
                    <Badge variant="outline" color={pedido.quemEnviaProposta === 'REPRESENTANTE' ? 'grape' : 'teal'}>
                      {pedido.quemEnviaProposta === 'REPRESENTANTE' ? 'Representante envia ao cliente' : 'Orçamento envia ao cliente'}
                    </Badge>
                  )}
                </Group>
                {pedido?.orcamentoGraficoId && (
                  <Button variant="light" leftSection={<IconExternalLink size={16} />}
                    onClick={() => router.push(`/orcamento-grafico/${pedido.orcamentoGraficoId}`)}>
                    Abrir
                  </Button>
                )}
              </Group>
            </Paper>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="log" pt="md">
          <Paper p="md" withBorder radius="md">
            {eventos.length === 0 ? (
              <Text size="sm" c="dimmed">Sem eventos registrados.</Text>
            ) : (
              <Timeline active={eventos.length} bulletSize={18} lineWidth={2}>
                {eventos.map((e) => (
                  <Timeline.Item key={e.id} bullet={<IconCircleCheck size={12} />} title={e.tipoEvento || `${e.estadoAnterior} → ${e.estadoNovo}`}>
                    <Text size="xs" c="dimmed">{fmt(e.criadoEm)} · {e.origem || e.usuarioId || 'sistema'}</Text>
                    {(e.situacaoAnterior || e.situacaoNova) && (
                      <Text size="sm">
                        {SITUACAO_LABEL[e.situacaoAnterior || ''] || e.situacaoAnterior || '—'}
                        {' → '}
                        {SITUACAO_LABEL[e.situacaoNova || ''] || e.situacaoNova || '—'}
                      </Text>
                    )}
                    {(e.setorOrigem || e.setorDestino) && (
                      <Text size="xs" c="dimmed">
                        {SETOR_LABEL[e.setorOrigem || ''] || e.setorOrigem || '—'} → {SETOR_LABEL[e.setorDestino || ''] || e.setorDestino || '—'}
                      </Text>
                    )}
                    {e.motivo && <Text size="sm" fs="italic">“{e.motivo}”</Text>}
                  </Timeline.Item>
                ))}
              </Timeline>
            )}
          </Paper>
        </Tabs.Panel>
      </Tabs>

      <Modal opened={modalLiberar} onClose={() => setModalLiberar(false)} title="Liberar para o PCP" centered>
        <Stack gap="sm">
          <Text size="sm">Gera as OPs dos itens do orçamento e libera o PCP para acompanhar a produção. A venda é efetivada à parte.</Text>
          <PasswordInput label="Sua senha (assinatura)" description="Exigida quando a empresa pede assinatura na liberação." value={senhaLiberar} onChange={(e) => setSenhaLiberar(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalLiberar(false)}>Cancelar</Button>
            <Button color="indigo" loading={acao} onClick={() => void liberarPcp()}>Liberar</Button>
          </Group>
        </Stack>
      </Modal>
      <Modal opened={modalDevolver} onClose={() => setModalDevolver(false)} title="Devolver para setor" centered>
        <Stack gap="md">
          <Select
            label="Setor de destino" placeholder="Escolha o setor" withAsterisk
            data={(transicoes?.retorno ?? []).map((sit) => {
              // mapeia situação de retorno → setor (aproximação p/ rótulo)
              const setor = sit.startsWith('PRE_IMPRESSAO') ? 'PRE_IMPRESSAO'
                : sit.startsWith('ORCAMENTO') ? 'ORCAMENTO'
                  : sit.startsWith('PROPOSTA') ? 'CLIENTE' : 'COMERCIAL'
              return { value: setor, label: SETOR_LABEL[setor] }
            }).filter((v, i, arr) => arr.findIndex((x) => x.value === v.value) === i)}
            value={devolverSetor} onChange={setDevolverSetor}
          />
          <Textarea label="Motivo" withAsterisk placeholder="Explique por que está devolvendo (mín. 5 caracteres)"
            minRows={3} value={devolverMotivo} onChange={(e) => setDevolverMotivo(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalDevolver(false)}>Cancelar</Button>
            <Button color="grape" loading={acao} disabled={!devolverSetor || devolverMotivo.trim().length < 5} onClick={devolver}>
              Devolver
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
