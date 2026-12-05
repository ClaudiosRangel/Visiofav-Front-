'use client'

/**
 * Detalhe do Pedido/Proposta — status fiel (spec comercial-pedido-status-fiel).
 * Linha do tempo + ações: transições permitidas, devolver para setor, correção
 * de tipo, registro manual de aprovação de arte, edição das Respostas_Pedido.
 * Tudo aditivo: consome as rotas /pedidos-proposta/:id/* novas; degrada sem erro
 * quando a API não traz os campos novos.
 */
import { useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  Title, Stack, Group, Paper, Text, Badge, Button, Loader, Center, Timeline,
  Select, Textarea, Modal, Divider, Tooltip, Alert, Tabs, SimpleGrid,
} from '@mantine/core'
import PedidoPropostaForm from '../PedidoPropostaForm'
import AprovacaoEtapaPanel from '@/components/comercial/AprovacaoEtapaPanel'
import ConclusaoEtapasPreImpressao from '@/components/comercial/ConclusaoEtapasPreImpressao'
import ChatRepresentante from '@/components/comercial/ChatRepresentante'
import { IconMessage } from '@tabler/icons-react'
import FluxoPedidoBanner from '@/components/comercial/FluxoPedidoBanner'
import FichaMasterPedidoPanel from '@/components/comercial/FichaMasterPedidoPanel'
import MateriaisPedidoPanel from '@/components/comercial/MateriaisPedidoPanel'
import { usePedidoFluxo } from '@/components/comercial/usePedidoFluxo'
import {
  IconArrowBack, IconArrowRight, IconArrowBackUp, IconHistory, IconEdit,
  IconCircleCheck, IconAlertTriangle, IconLink,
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
  const listarChatRep = useCallback(async () => (await api.get(`/orcamento-grafico/pedidos-proposta/${id}/mensagens-rep`)).data, [id])
  const enviarChatRep = useCallback(async (texto: string) => { await api.post(`/orcamento-grafico/pedidos-proposta/${id}/mensagens-rep`, { texto }) }, [id])
  const [loading, setLoading] = useState(true)
  const [acao, setAcao] = useState(false)

  const [devolverSetor, setDevolverSetor] = useState<string | null>(null)
  const [devolverMotivo, setDevolverMotivo] = useState('')
  const [modalDevolver, setModalDevolver] = useState(false)


  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const [sit, tr, lt, det] = await Promise.all([
        api.get(`/orcamento-grafico/pedidos-proposta/${id}/situacao`).then((r) => r.data).catch(() => null),
        api.get(`/orcamento-grafico/pedidos-proposta/${id}/transicoes`).then((r) => r.data).catch(() => null),
        api.get(`/orcamento-grafico/pedidos-proposta/${id}/linha-do-tempo`, { params: { size: 200 } }).then((r) => r.data).catch(() => null),
        api.get(`/orcamento-grafico/pedidos-proposta/${id}`).then((r) => r.data).catch(() => null),
      ])
      setSituacao(sit)
      setTransicoes(tr)
      setEventos(lt?.itens ?? [])
      setPedido(det)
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

  if (loading) return <Center py="xl"><Loader /></Center>

  const temStatusFiel = !!situacao?.statusMacro
  const macro = situacao?.statusMacro
  const macroCfg = macro ? STATUS_MACRO_CONFIG[macro] : null

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Group gap="xs">
          <Button variant="subtle" leftSection={<IconArrowBack size={16} />} onClick={() => router.push('/orcamento-grafico/pedidos')}>
            Voltar
          </Button>
          <Title order={3}>Pedido / Proposta nº {pedido?.numero ?? '—'}</Title>
        </Group>
        {pedido?.orcamentoGraficoId && (
          <Button variant="light" leftSection={<IconEdit size={16} />} onClick={() => router.push(`/orcamento-grafico/${pedido.orcamentoGraficoId}`)}>
            Abrir orçamento vinculado
          </Button>
        )}
      </Group>

      <FluxoPedidoBanner pedidoId={id} onChanged={() => { void carregar(); void fluxo.recarregar() }} />
      <Tabs value={aba} onChange={(v) => setAba(v || 'andamento')} keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="andamento">Andamento</Tabs.Tab>
          <Tabs.Tab value="dados" leftSection={<IconEdit size={14} />}>Dados do pedido (editar)</Tabs.Tab>
          <Tabs.Tab value="ficha">Ficha Master e Sigla</Tabs.Tab>
          <Tabs.Tab value="materiais">Imagens e envios</Tabs.Tab>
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

      {temStatusFiel && (
        <Paper p="md" withBorder>
          <Group gap="xl" wrap="wrap">
            <div>
              <Text size="xs" c="dimmed">Status macro</Text>
              <Badge size="lg" color={macroCfg?.color || 'gray'}>{macroCfg?.label || macro}</Badge>
            </div>
            <div>
              <Text size="xs" c="dimmed">Situação interna</Text>
              <Text fw={500}>{SITUACAO_LABEL[situacao!.situacaoInterna] || situacao!.situacaoInterna}</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">Com quem está</Text>
              <Text fw={500}>{situacao?.setorResponsavel ? (SETOR_LABEL[situacao.setorResponsavel] || situacao.setorResponsavel) : '—'}</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">Tempo parado</Text>
              <Text fw={500}>{situacao?.tempoParadoMinutos == null ? '—' : `${situacao.tempoParadoMinutos} min`}</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">Rodada</Text>
              <Badge variant="light" color={situacao!.rodada > 1 ? 'orange' : 'gray'}>{situacao!.rodada}ª</Badge>
            </div>
            {pedido?.tipoPedidoDerivado && (
              <div>
                <Text size="xs" c="dimmed">Classificação</Text>
                <Group gap={4}>
                  <Text fw={500}>{TIPO_DERIVADO_LABEL[pedido.tipoPedidoDerivado] || pedido.tipoPedidoDerivado}</Text>
                  {pedido.classificacaoAConfirmar && <Badge variant="light" color="yellow">revisar</Badge>}
                  {pedido.tipoPedidoDivergente && <Badge variant="light" color="orange">divergente</Badge>}
                </Group>
              </div>
            )}
          </Group>
        </Paper>
      )}

      {temStatusFiel && transicoes && (
        <Paper p="md" withBorder>
          <Text fw={600} mb="xs">Ações</Text>
          <Group gap="xs" wrap="wrap">
            {transicoes.avanco.map((dest) => {
              const encerrar = dest === 'PERDIDO' || dest === 'CANCELADO'
              return (
                <Button
                  key={dest}
                  size="compact-sm"
                  color={encerrar ? (dest === 'PERDIDO' ? 'orange' : 'red') : 'blue'}
                  variant={encerrar ? 'light' : 'filled'}
                  leftSection={<IconArrowRight size={14} />}
                  loading={acao}
                  onClick={() => {
                    if (encerrar) {
                      const motivo = window.prompt(`Motivo para ${SITUACAO_LABEL[dest]} (mín. 5 caracteres):`) || ''
                      if (motivo.trim().length >= 5) transicionar(dest, motivo.trim())
                    } else {
                      transicionar(dest)
                    }
                  }}
                >
                  {SITUACAO_LABEL[dest] || dest}
                </Button>
              )
            })}
            {transicoes.retorno.length > 0 && (
              <Tooltip label="Devolver para um setor anterior">
                <Button size="compact-sm" variant="light" color="grape" leftSection={<IconArrowBackUp size={14} />}
                  onClick={() => setModalDevolver(true)}>
                  Devolver para…
                </Button>
              </Tooltip>
            )}
            {transicoes.avanco.length === 0 && transicoes.retorno.length === 0 && (
              <Text size="sm" c="dimmed">Nenhuma ação disponível (pedido finalizado).</Text>
            )}
          </Group>
        </Paper>
      )}

      {/* Pós-aprovação da arte: se há cálculo/orçamento, direciona para validar/conferir */}
      {pedido?.aprovacaoArteEm && pedido?.orcamentoGraficoId && (
        <Alert color="cyan" icon={<IconCircleCheck size={16} />}
          title="Arte aprovada — conferir/validar o cálculo">
          <Group justify="space-between" wrap="nowrap">
            <Text size="sm">
              A arte foi aprovada pelo cliente e existe um orçamento vinculado. Prossiga para conferir e validar o cálculo.
            </Text>
            <Button size="compact-sm" color="cyan"
              onClick={() => router.push(`/orcamento-grafico/${pedido.orcamentoGraficoId}`)}>
              Conferir / validar cálculo
            </Button>
          </Group>
        </Alert>
      )}

      {/* Aprovação de Mockup e Arte (link do cliente ou registro manual) */}
      <Paper p="md" withBorder>
        <Group gap="xs" mb="xs"><IconLink size={18} /><Text fw={600}>Aprovação de Mockup e Arte</Text></Group>
        <Text size="xs" c="dimmed" mb="sm">
          Cada estágio tem o seu link e os seus arquivos. O cliente aprova, pede alteração (com descrição e imagens) ou cancela com motivo. Você também pode registrar o resultado manualmente.
        </Text>
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
          <Paper p="sm" withBorder>
            <Text fw={600} size="sm">Mockup</Text>
            <AprovacaoEtapaPanel pedidoId={id} etapa="MOCKUP" mode="PEDIDO" onChanged={carregar} />
          </Paper>
          <Paper p="sm" withBorder>
            <Text fw={600} size="sm">Arte</Text>
            <AprovacaoEtapaPanel pedidoId={id} etapa="ARTE" mode="PEDIDO" onChanged={carregar} />
          </Paper>
        </SimpleGrid>
      </Paper>

      {pedido?.quemEnviaProposta && (
        <Paper p="sm" withBorder>
          <Group gap="xs">
            <Text size="sm" fw={600}>Envio do orçamento ao cliente:</Text>
            <Badge color={pedido.quemEnviaProposta === 'REPRESENTANTE' ? 'grape' : 'teal'} variant="light">
              {pedido.quemEnviaProposta === 'REPRESENTANTE' ? 'O representante envia ao cliente' : 'O Setor de Orçamento envia direto ao cliente'}
            </Badge>
          </Group>
        </Paper>
      )}

      <ConclusaoEtapasPreImpressao pedidoId={id} onChanged={carregar} />

      {pedido?.origem === 'REPRESENTANTE' && (
        <Paper p="md" withBorder>
          <Group gap="xs" mb="xs"><IconMessage size={18} /><Text fw={600}>Conversa com o representante</Text></Group>
          <ChatRepresentante meuTipo="COMERCIAL" listar={listarChatRep} enviar={enviarChatRep} />
        </Paper>
      )}

      <Paper p="md" withBorder>
        <Group gap="xs" mb="sm"><IconHistory size={18} /><Text fw={600}>Linha do tempo</Text></Group>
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
      </Stack>
        </Tabs.Panel>
      </Tabs>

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
