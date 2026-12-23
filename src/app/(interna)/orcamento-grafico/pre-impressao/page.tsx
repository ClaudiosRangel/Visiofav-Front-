'use client'

/**
 * Board da Pré-Impressão (spec comercial-pre-impressao-board).
 * Lista os pedidos em EM_PRE_IMPRESSAO e, ao abrir um, mostra as 4 etapas
 * (Mockup → Arte → Padrão → Ficha Técnica) com ações de iniciar/concluir/voltar.
 * Consome /orcamento-grafico/pre-impressao/pedidos e /pedidos-proposta/:id/board.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Title, Stack, Group, Paper, Text, Badge, Button, Loader, Center, Progress,
  Modal, Textarea, Tooltip, TextInput, Image, FileButton, NumberInput, Select, SimpleGrid,
} from '@mantine/core'
import {
  IconRefresh, IconLayoutColumns, IconPlayerPlay, IconCheck, IconArrowBackUp,
  IconUpload, IconPhotoOff,
} from '@tabler/icons-react'
import { api } from '@/lib/api'
import { notifications } from '@mantine/notifications'
import AprovacaoEtapaPanel from '@/components/comercial/AprovacaoEtapaPanel'
import FluxoPedidoBanner from '@/components/comercial/FluxoPedidoBanner'
import MateriaisPedidoPanel, { VisualizadorImagens } from '@/components/comercial/MateriaisPedidoPanel'
import SiglaAcabadoField from '@/components/comercial/SiglaAcabadoField'
import MatrizFacaSelect from '@/components/comercial/MatrizFacaSelect'
import ResumoTecnicoCompacto from '@/components/comercial/ResumoTecnicoCompacto'


interface FichaForm {
  cartao: string; gramatura: string; numCores: number | ''
  coresDescricao: string; acabamentos: string; observacoes: string
  numeroMatriz: string; imagemFaca: string | null
  dimensoes: Array<{ tipo: string; larguraMm: number | ''; alturaMm: number | ''; profundidadeMm: number | '' }>
}
const FICHA_VAZIA: FichaForm = {
  cartao: '', gramatura: '', numCores: '', coresDescricao: '', acabamentos: '', observacoes: '',
  numeroMatriz: '', imagemFaca: null, dimensoes: [],
}
const TIPOS_DIM = [
  { value: 'PRODUTO_FINAL', label: 'Produto final' },
  { value: 'PLANIFICADO', label: 'Planificado' },
  { value: 'FOLHA', label: 'Folha' },
]

interface ResumoPedido {
  pedidoId: string
  numero: number
  clienteNome: string | null
  produtoNome: string | null
  caminho: 'CONFERENCIA' | 'PARCIAL' | 'COMPLETA'
  concluidas: number
  totalRelevantes: number
  setorResponsavel: string | null
  tempoParadoMinutos: number | null
  tipoEmbalagem?: string | null
  quantidade?: number | null
  tiragens?: string | null
  cartao?: string | null
  gramatura?: string | null
  medidas?: string | null
  acabamentos?: string | null
  siglaAcabado?: string | null
  dataEntrega?: string | null
  operacao?: string
  orcamentoNumero?: number | null
  etapaCalculo?: string | null
  notasRepresentante?: Array<{ rotulo: string; texto: string }>
}

interface EtapaView {
  etapa: 'MOCKUP' | 'ARTE' | 'PADRAO' | 'FICHA_TECNICA'
  status: 'PENDENTE' | 'EM_ANDAMENTO' | 'CONCLUIDA'
  ordem: number
  relevante: boolean
  observacao: string | null
  dataInicio: string | null
  dataConclusao: string | null
}

const ETAPA_LABEL: Record<string, string> = {
  MOCKUP: 'Mockup', ARTE: 'Arte', PADRAO: 'Padrão', FICHA_TECNICA: 'Ficha Técnica',
}
const STATUS_CFG: Record<string, { color: string; label: string }> = {
  PENDENTE: { color: 'gray', label: 'Pendente' },
  EM_ANDAMENTO: { color: 'blue', label: 'Em andamento' },
  CONCLUIDA: { color: 'teal', label: 'Concluída' },
}
const CAMINHO_LABEL: Record<string, string> = {
  CONFERENCIA: 'Conferência (repetição)', PARCIAL: 'Parcial (alteração)', COMPLETA: 'Completa (produto novo)',
}

function fmtTempo(min: number | null): string {
  if (min == null) return '—'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h`
  return `${Math.floor(h / 24)} d`
}

export default function PreImpressaoPage() {
  useEffect(() => { document.title = 'Pré-Impressão' }, [])
  const [lista, setLista] = useState<ResumoPedido[]>([])
  const [loading, setLoading] = useState(true)
  const [aberto, setAberto] = useState<ResumoPedido | null>(null)
  const [etapas, setEtapas] = useState<EtapaView[]>([])
  const [caminho, setCaminho] = useState<string>('')
  const [concluido, setConcluido] = useState(false)
  const [loadingBoard, setLoadingBoard] = useState(false)
  const [acao, setAcao] = useState(false)
  // Ficha Master em RASCUNHO (preenchida aqui; só vai ao cadastro do produto
  // depois que o cliente aprova a arte).
  const [fm, setFm] = useState<FichaForm>(FICHA_VAZIA)
  const imagemOriginal = useRef<string | null>(null)
  const [fmInfo, setFmInfo] = useState<{ produtoId: string | null; aprovada: boolean; publicadaEm: string | null; provisorio: boolean }>(
    { produtoId: null, aprovada: false, publicadaEm: null, provisorio: false },
  )
  const [salvandoFaca, setSalvandoFaca] = useState(false)
  const [publicando, setPublicando] = useState(false)
  const [imgAmpliada, setImgAmpliada] = useState(false)
  // Pré-cálculo (auxiliar da pré-impressão; não substitui o envio ao orçamento)
  const [preCalc, setPreCalc] = useState<{ status: string; solicitadoEm: string | null; observacao: string | null }>(
    { status: 'NENHUM', solicitadoEm: null, observacao: null },
  )
  const [preCalcObs, setPreCalcObs] = useState('')
  const [preCalcBusy, setPreCalcBusy] = useState(false)
  // Pré-orçamento: oculto por padrão (flag da empresa em Comercial > Fluxo).
  const [preOrcamentoVisivel, setPreOrcamentoVisivel] = useState(false)
  const [siglaPedido, setSiglaPedido] = useState<string | null>(null)
  const [materiaisTick, setMateriaisTick] = useState(0)
  useEffect(() => {
    api.get('/orcamento-grafico/comercial/configuracao')
      .then((r) => setPreOrcamentoVisivel(!!r.data?.preOrcamentoVisivel))
      .catch(() => setPreOrcamentoVisivel(false))
  }, [])

  async function solicitarPreCalculo() {
    if (!aberto) return
    setPreCalcBusy(true)
    try {
      const { data } = await api.post(`/orcamento-grafico/pedidos-proposta/${aberto.pedidoId}/pre-calculo/solicitar`, { observacao: preCalcObs.trim() || undefined })
      setPreCalc(data)
      notifications.show({ message: 'Pré-cálculo solicitado ao Orçamento.', color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao solicitar pré-cálculo', color: 'red' })
    } finally {
      setPreCalcBusy(false)
    }
  }

  async function concluirPreCalculo() {
    if (!aberto) return
    setPreCalcBusy(true)
    try {
      const { data } = await api.post(`/orcamento-grafico/pedidos-proposta/${aberto.pedidoId}/pre-calculo/concluir`, { observacao: preCalcObs.trim() || undefined })
      setPreCalc(data)
      notifications.show({ message: 'Pré-cálculo marcado como concluído.', color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao concluir pré-cálculo', color: 'red' })
    } finally {
      setPreCalcBusy(false)
    }
  }

  function aplicarFicha(d: any) {
    const r = d?.rascunho ?? {}
    imagemOriginal.current = d?.imagemFaca ?? null
    setFm({
      cartao: r.cartao ?? '', gramatura: r.gramatura ?? '', numCores: r.numCores ?? '',
      coresDescricao: r.coresDescricao ?? '', acabamentos: r.acabamentos ?? '',
      observacoes: r.observacoes ?? '', numeroMatriz: d?.numeroMatriz ?? '',
      imagemFaca: d?.imagemFaca ?? null,
      dimensoes: (r.dimensoes ?? []).map((x: any) => ({
        tipo: x.tipo, larguraMm: x.larguraMm ?? '', alturaMm: x.alturaMm ?? '', profundidadeMm: x.profundidadeMm ?? '',
      })),
    })
    setFmInfo({ produtoId: d?.produtoId ?? null, aprovada: !!d?.artePorClienteAprovada, publicadaEm: d?.publicadaEm ?? null, provisorio: !!d?.produtoProvisorio })
    setSiglaPedido(d?.siglaAcabado ?? null)
    setMateriaisTick((t) => t + 1)
  }

  function payloadFicha(f: FichaForm) {
    const n = (v: number | '') => (v === '' ? null : v)
    return {
      rascunho: {
        cartao: f.cartao || null, gramatura: f.gramatura || null, numCores: n(f.numCores),
        coresDescricao: f.coresDescricao || null, acabamentos: f.acabamentos || null,
        observacoes: f.observacoes || null,
        dimensoes: f.dimensoes.map((d) => ({
          tipo: d.tipo, larguraMm: n(d.larguraMm), alturaMm: n(d.alturaMm), profundidadeMm: n(d.profundidadeMm),
        })),
      },
      ...(f.imagemFaca !== imagemOriginal.current ? { imagemFaca: f.imagemFaca } : {}),
      numeroMatriz: f.numeroMatriz.trim() || null,
    }
  }

  async function salvarFaca(dados: FichaForm) {
    if (!aberto) return
    setSalvandoFaca(true)
    try {
      const { data } = await api.put(
        `/orcamento-grafico/pedidos-proposta/${aberto.pedidoId}/ficha-rascunho`, payloadFicha(dados),
      )
      aplicarFicha(data)
      notifications.show({ message: 'Ficha Master (rascunho) salva neste pedido.', color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar a ficha', color: 'red' })
    } finally {
      setSalvandoFaca(false)
    }
  }

  async function publicarFicha() {
    if (!aberto) return
    setPublicando(true)
    try {
      await api.post(`/orcamento-grafico/pedidos-proposta/${aberto.pedidoId}/ficha-rascunho/publicar`)
      const { data } = await api.get(`/orcamento-grafico/pedidos-proposta/${aberto.pedidoId}/ficha-rascunho`)
      aplicarFicha(data)
      notifications.show({ message: 'Ficha publicada na Ficha Master do produto.', color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Não foi possível publicar', message: err?.response?.data?.message || 'Falha', color: 'orange' })
    } finally {
      setPublicando(false)
    }
  }

  function escolherImagem(file: File | null) {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      notifications.show({ message: 'A imagem deve ter no máximo 5MB.', color: 'red' })
      return
    }
    const r = new FileReader()
    r.onload = () => setFm((f) => ({ ...f, imagemFaca: r.result as string }))
    r.readAsDataURL(file)
  }

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/orcamento-grafico/pre-impressao/pedidos')
      setLista(Array.isArray(data) ? data : [])
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao carregar', color: 'red' })
      setLista([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { carregar() }, [carregar])

  // Abre direto o board quando a URL traz ?pedido=<id> (clique no status macro).
  useEffect(() => {
    if (loading || aberto) return
    const alvo = new URLSearchParams(window.location.search).get('pedido')
    if (!alvo) return
    const p = lista.find((x) => x.pedidoId === alvo)
    if (p) abrirBoard(p)
    // se não está na lista (ex.: saiu da pré-impressão), ignora silenciosamente
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, lista])

  const abrirBoard = useCallback(async (p: ResumoPedido) => {
    setAberto(p)
    setLoadingBoard(true)
    try {
      const { data } = await api.get(`/orcamento-grafico/pedidos-proposta/${p.pedidoId}/board`)
      setEtapas(data.etapas ?? [])
      setCaminho(data.caminho ?? '')
      setConcluido(!!data.concluido)
      try {
        const f = await api.get(`/orcamento-grafico/pedidos-proposta/${p.pedidoId}/ficha-rascunho`)
        aplicarFicha(f.data)
      } catch { /* ficha é complementar — não bloqueia o board */ }
      try {
        const pc = await api.get(`/orcamento-grafico/pedidos-proposta/${p.pedidoId}/pre-calculo`)
        setPreCalc(pc.data); setPreCalcObs(pc.data?.observacao ?? '')
      } catch { setPreCalc({ status: 'NENHUM', solicitadoEm: null, observacao: null }) }
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao abrir board', color: 'red' })
    } finally {
      setLoadingBoard(false)
    }
  }, [])

  // Recarrega só os estágios (sem spinner): usado quando o workflow de aprovação muda o estágio.
  async function recarregarEtapas() {
    if (!aberto) return
    try {
      const { data } = await api.get(`/orcamento-grafico/pedidos-proposta/${aberto.pedidoId}/board`)
      setEtapas(data.etapas ?? [])
      setConcluido(!!data.concluido)
      carregar()
    } catch { /* ignora */ }
  }

  async function mudar(etapa: string, status: string, observacao?: string) {
    if (!aberto) return
    setAcao(true)
    try {
      await api.patch(`/orcamento-grafico/pedidos-proposta/${aberto.pedidoId}/board/${etapa}`, { status, observacao })
      await abrirBoard(aberto)
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao atualizar etapa', color: 'red' })
    } finally {
      setAcao(false)
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <div>
          <Title order={3}>Pré-Impressão</Title>
          <Text size="sm" c="dimmed">Pedidos em pré-impressão: Mockup → Arte → Padrão → Ficha Técnica. {lista.length} pedido(s).</Text>
        </div>
        <Button variant="light" leftSection={<IconRefresh size={16} />} onClick={carregar}>Atualizar</Button>
      </Group>

      {loading ? (
        <Center py="xl"><Loader /></Center>
      ) : lista.length === 0 ? (
        <Paper p="xl" withBorder><Text c="dimmed" ta="center">Nenhum pedido em pré-impressão.</Text></Paper>
      ) : (
        <Stack gap="sm">
          {lista.map((p) => {
            const pct = p.totalRelevantes > 0 ? Math.round((p.concluidas / p.totalRelevantes) * 100) : 0
            return (
              <Paper key={p.pedidoId} p="md" withBorder style={{ cursor: 'pointer' }} onClick={() => abrirBoard(p)}>
                <Group justify="space-between" align="flex-start" wrap="nowrap" gap="md">
                  {/* Produto em destaque; cliente e pedido embaixo */}
                  <Stack gap={2} style={{ minWidth: 0, flex: 1 }}>
                    <Text fw={700} size="md" lineClamp={1} title={p.produtoNome || ''}>
                      {p.produtoNome || 'Produto não informado'}
                    </Text>
                    <Text size="sm" c="dimmed" lineClamp={1}>
                      Pedido {p.numero} · {p.clienteNome || 'Sem cliente'}
                    </Text>
                  </Stack>
                  <Group gap="md" wrap="nowrap" align="center">
                    <Badge variant="light" color="grape">{CAMINHO_LABEL[p.caminho] || p.caminho}</Badge>
                    <div style={{ width: 140 }}>
                      <Text size="xs" c="dimmed" ta="right">{p.concluidas}/{p.totalRelevantes} etapas · {fmtTempo(p.tempoParadoMinutos)}</Text>
                      <Progress value={pct} color={pct === 100 ? 'teal' : 'blue'} />
                    </div>
                    <Button size="compact-sm" variant="light" leftSection={<IconLayoutColumns size={14} />}
                      onClick={(e) => { e.stopPropagation(); abrirBoard(p) }}>
                      Abrir
                    </Button>
                  </Group>
                </Group>
                {/* Dados técnicos numa linha só, em texto (sem excesso de etiquetas) */}
                <Text size="xs" c="dimmed" mt={6} lineClamp={2}>
                  {[
                    p.tipoEmbalagem && p.tipoEmbalagem !== p.produtoNome ? p.tipoEmbalagem : null,
                    p.tiragens || p.quantidade != null ? `Tiragem ${p.tiragens || p.quantidade?.toLocaleString('pt-BR')}` : null,
                    p.cartao ? `${p.cartao}${p.gramatura ? ` ${p.gramatura}` : ''}` : null,
                    p.medidas ? `${p.medidas} mm` : null,
                    p.acabamentos ? `Acab.: ${p.acabamentos}` : null,
                    p.siglaAcabado ? `Sigla ${p.siglaAcabado}` : null,
                    p.orcamentoNumero != null ? `Orçamento ${p.orcamentoNumero}` : null,
                  ].filter(Boolean).join('  ·  ')}
                </Text>
                {p.dataEntrega && (
                  <Badge mt={6} size="sm" variant="light" color="orange">
                    Entrega {new Date(`${p.dataEntrega.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR')}
                  </Badge>
                )}
                {/* O que o representante pediu: em destaque para a pré-impressão ler logo ao abrir a tela */}
                {(p.notasRepresentante?.length ?? 0) > 0 && (
                  <Paper mt="sm" p="xs" radius="sm" bg="var(--mantine-color-yellow-light)">
                    <Text size="xs" fw={700} c="var(--mantine-color-yellow-light-color)" mb={2}>Pedido do representante</Text>
                    {p.notasRepresentante!.map((n) => (
                      <Text key={n.rotulo} size="sm" style={{ whiteSpace: 'pre-wrap' }} lineClamp={4}>
                        {p.notasRepresentante!.length > 1 && <Text span fw={600}>{n.rotulo}: </Text>}
                        {n.texto}
                      </Text>
                    ))}
                  </Paper>
                )}
              </Paper>
            )
          })}
        </Stack>
      )}

      {/* Board do pedido */}
      <Modal
        opened={!!aberto}
        onClose={() => setAberto(null)}
        size="min(1400px, 96vw)"
        yOffset="2vh"
        padding="lg"
        radius="md"
        withCloseButton={false}
      >
        {loadingBoard || !aberto ? (
          <Center py="xl"><Loader /></Center>
        ) : (
          <Stack gap="md">
            {/* Cabeçalho */}
            <Paper p="md" radius="md" withBorder style={{ background: 'var(--mantine-color-default-hover)' }}>
              <Group justify="space-between" align="flex-start" wrap="nowrap">
                <Stack gap={4} style={{ minWidth: 0 }}>
                  <Group gap="xs">
                    <Text size="xs" c="dimmed" tt="uppercase" fw={600}>Pré-Impressão</Text>
                    <Badge variant="light" color="grape">{CAMINHO_LABEL[caminho] || caminho}</Badge>
                    {concluido && <Badge color="teal" leftSection={<IconCheck size={12} />}>Concluída</Badge>}
                  </Group>
                  <Title order={3}>Pedido {aberto.numero}</Title>
                  <Text size="sm" c="dimmed" truncate="end">
                    {aberto.clienteNome || 'Sem cliente'}{aberto.produtoNome ? ` · ${aberto.produtoNome}` : ''}
                  </Text>
                </Stack>
                <Group gap="lg" wrap="nowrap" align="center">
                  <div style={{ width: 220 }}>
                    <Group justify="space-between" mb={4}>
                      <Text size="xs" c="dimmed">Etapas concluídas</Text>
                      <Text size="xs" fw={700}>{etapas.filter((e) => e.relevante && e.status === 'CONCLUIDA').length}/{etapas.filter((e) => e.relevante).length}</Text>
                    </Group>
                    <Progress
                      size="lg"
                      radius="xl"
                      color={concluido ? 'teal' : 'blue'}
                      value={(() => { const r = etapas.filter((e) => e.relevante); return r.length ? (r.filter((e) => e.status === 'CONCLUIDA').length / r.length) * 100 : 0 })()}
                    />
                  </div>
                  <Button variant="default" onClick={() => setAberto(null)}>Fechar</Button>
                </Group>
              </Group>
            </Paper>

            {(aberto.notasRepresentante?.length ?? 0) > 0 && (
              <Paper p="sm" radius="md" bg="var(--mantine-color-yellow-light)">
                <Text size="sm" fw={700} c="var(--mantine-color-yellow-light-color)" mb={4}>Pedido do representante</Text>
                {aberto.notasRepresentante!.map((n) => (
                  <Text key={n.rotulo} size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                    {aberto.notasRepresentante!.length > 1 && <Text span fw={600}>{n.rotulo}: </Text>}
                    {n.texto}
                  </Text>
                ))}
              </Paper>
            )}

            <FluxoPedidoBanner pedidoId={aberto.pedidoId} />

            <ResumoTecnicoCompacto pedidoId={aberto.pedidoId} />

            {/* Linha do tempo das etapas */}
            <Paper p="md" radius="md" withBorder>
              <Group justify="space-between" mb="sm">
                <Text fw={700}>Etapas</Text>
                <Text size="xs" c="dimmed">A Pré-Impressão inicia; a conclusão é feita pelo Pedido/Proposta.</Text>
              </Group>
              <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
                {etapas.map((e, i) => {
                  const cfg = STATUS_CFG[e.status]
                  const corBorda = e.status === 'CONCLUIDA' ? 'teal' : e.status === 'EM_ANDAMENTO' ? 'blue' : 'gray'
                  return (
                    <Paper key={e.etapa} p="sm" radius="md" withBorder
                      style={{ opacity: e.relevante ? 1 : 0.55, borderTop: `4px solid var(--mantine-color-${corBorda}-6)` }}>
                      <Stack gap={8}>
                        <Group justify="space-between" wrap="nowrap">
                          <Group gap={8} wrap="nowrap">
                            <Center
                              w={26} h={26}
                              style={{ borderRadius: '50%', background: `var(--mantine-color-${corBorda}-light)`, color: `var(--mantine-color-${corBorda}-light-color)`, fontWeight: 700, fontSize: 12 }}
                            >
                              {e.status === 'CONCLUIDA' ? <IconCheck size={14} /> : i + 1}
                            </Center>
                            <Text fw={700} size="sm">{ETAPA_LABEL[e.etapa]}</Text>
                          </Group>
                          {!e.relevante && <Tooltip label="Não exigida neste tipo de pedido"><Badge size="xs" variant="outline" color="gray">opcional</Badge></Tooltip>}
                        </Group>
                        <Group gap={6}>
                          <Badge color={cfg.color} variant="light">{cfg.label}</Badge>
                          {e.dataInicio && <Text size="xs" c="dimmed">início {new Date(e.dataInicio).toLocaleDateString('pt-BR')}</Text>}
                          {e.dataConclusao && <Text size="xs" c="dimmed">· concluída {new Date(e.dataConclusao).toLocaleDateString('pt-BR')}</Text>}
                        </Group>
                        {e.observacao && <Text size="xs" c="dimmed" fs="italic">“{e.observacao}”</Text>}
                        <Group gap={6}>
                          {e.status === 'PENDENTE' && (
                            <Button size="xs" variant="filled" color="blue" leftSection={<IconPlayerPlay size={14} />}
                              loading={acao} onClick={() => mudar(e.etapa, 'EM_ANDAMENTO')}>Iniciar etapa</Button>
                          )}
                          {e.status === 'EM_ANDAMENTO' && <Text size="xs" c="blue">Em trabalho · aguardando conclusão no Pedido/Proposta</Text>}
                          {e.status === 'CONCLUIDA' && (
                            <Button size="xs" variant="subtle" color="orange" leftSection={<IconArrowBackUp size={14} />}
                              loading={acao} onClick={() => mudar(e.etapa, 'EM_ANDAMENTO')}>Reabrir</Button>
                          )}
                        </Group>
                        {(e.etapa === 'MOCKUP' || e.etapa === 'ARTE') && (
                          <AprovacaoEtapaPanel pedidoId={aberto.pedidoId} etapa={e.etapa} onChanged={recarregarEtapas} />
                        )}
                      </Stack>
                    </Paper>
                  )
                })}
              </SimpleGrid>
            </Paper>

            {/* Conteúdo em duas colunas: materiais à esquerda, produto/ficha à direita */}
            <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md" style={{ alignItems: 'start' }}>
              <Stack gap="md">
                <Paper p="md" radius="md" withBorder>
                  <Text fw={700} mb="sm">Imagens e envios do pedido</Text>
                  <MateriaisPedidoPanel pedidoId={aberto.pedidoId} atualizarEm={materiaisTick} destaque />
                </Paper>
                <Paper p="md" radius="md" withBorder>
                  <SiglaAcabadoField pedidoId={aberto.pedidoId} setor="PRE_IMPRESSAO" valor={siglaPedido} onChanged={setSiglaPedido} />
                </Paper>
                {(preOrcamentoVisivel || preCalc.status === 'SOLICITADO') && (
                <Paper p="sm" withBorder>
                  <Group justify="space-between" mb={2}>
                    <Text fw={600} size="sm">Pré-cálculo</Text>
                    {preCalc.status === 'SOLICITADO' ? (
                      <Badge color="orange" variant="light">Solicitado</Badge>
                    ) : preCalc.status === 'CONCLUIDO' ? (
                      <Badge color="teal" variant="light">Concluído</Badge>
                    ) : (
                      <Badge color="gray" variant="light">Não solicitado</Badge>
                    )}
                  </Group>
                  <Text size="xs" c="dimmed" mb="sm">
                    Estimativa opcional durante a pré-impressão. NÃO substitui o cálculo oficial — o pedido sempre vai ao Orçamento depois.
                  </Text>
                  <Textarea placeholder="Observação (opcional): o que estimar" autosize minRows={2}
                    value={preCalcObs} onChange={(e) => setPreCalcObs(e.currentTarget.value)} />
                  <Group justify="flex-end" mt="xs" gap="xs">
                    <Button size="xs" variant="light" loading={preCalcBusy} onClick={solicitarPreCalculo}>
                      {preCalc.status === 'NENHUM' ? 'Solicitar pré-cálculo' : 'Reenviar solicitação'}
                    </Button>
                    {preCalc.status === 'SOLICITADO' && (
                      <Button size="xs" color="teal" variant="light" loading={preCalcBusy} onClick={concluirPreCalculo}>
                        Marcar concluído
                      </Button>
                    )}
                  </Group>
                </Paper>
                )}
    
                  </Stack>
              <Stack gap="md">
                <Paper p="sm" withBorder>
                  <Group justify="space-between" mb={2}>
                    <Text fw={600} size="sm">Ficha Master do produto (rascunho)</Text>
                    {fmInfo.publicadaEm ? (
                      <Badge color="teal" variant="light">Produto definitivo</Badge>
                    ) : fmInfo.provisorio ? (
                      <Badge color="orange" variant="light">Produto provisório (aguarda aprovação)</Badge>
                    ) : (
                      <Badge color="yellow" variant="light">Rascunho</Badge>
                    )}
                  </Group>
                  <Text size="xs" c="dimmed" mb="sm">
                    Preencha a ficha técnica aqui. Ao salvar, o produto é criado como PROVISÓRIO e fica registrado (histórico preservado), mas inativo e fora do uso normal. Quando o cliente aprovar a arte, ele vira DEFINITIVO e entra no cadastro.
                  </Text>
    
                  <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
                    <TextInput label="Cartão" value={fm.cartao} onChange={(e) => setFm({ ...fm, cartao: e.currentTarget.value })} />
                    <TextInput label="Gramatura" value={fm.gramatura} onChange={(e) => setFm({ ...fm, gramatura: e.currentTarget.value })} />
                    <NumberInput label="Nº de cores" min={0} max={20} value={fm.numCores}
                      onChange={(v) => setFm({ ...fm, numCores: typeof v === 'number' ? v : '' })} />
                  </SimpleGrid>
                  <TextInput mt="xs" label="Cores (descrição)" value={fm.coresDescricao}
                    onChange={(e) => setFm({ ...fm, coresDescricao: e.currentTarget.value })} />
                  <Textarea mt="xs" label="Acabamentos" autosize minRows={2} value={fm.acabamentos}
                    onChange={(e) => setFm({ ...fm, acabamentos: e.currentTarget.value })} />
    
                  <Text size="sm" fw={500} mt="sm" mb={4}>Faca / matriz</Text>
                  {fm.imagemFaca ? (
                    <Tooltip label="Clique para ampliar" withArrow>
                      <Image src={fm.imagemFaca} alt="Faca" h={240} w="100%" fit="contain" radius="md" p={6}
                        style={{ cursor: 'zoom-in', border: '1px solid var(--mantine-color-default-border)', background: 'var(--mantine-color-default)' }}
                        onClick={() => setImgAmpliada(true)} />
                    </Tooltip>
                  ) : (
                    <Center h={140} style={{ border: '1px dashed var(--mantine-color-default-border)', borderRadius: 8 }}>
                      <Stack gap={4} align="center">
                        <IconPhotoOff size={28} opacity={0.5} />
                        <Text size="xs" c="dimmed">Sem imagem da faca</Text>
                      </Stack>
                    </Center>
                  )}
                  <Group align="flex-end" gap="md" wrap="nowrap" mt="xs">
                    <Group gap={6}>
                      <FileButton accept="image/*" onChange={escolherImagem}>
                        {(props) => (
                          <Button {...props} size="xs" variant="light" leftSection={<IconUpload size={14} />}>
                            {fm.imagemFaca ? 'Trocar imagem' : 'Anexar imagem'}
                          </Button>
                        )}
                      </FileButton>
                      {fm.imagemFaca && (
                        <Button size="xs" variant="subtle" color="red" onClick={() => setFm({ ...fm, imagemFaca: null })}>Remover</Button>
                      )}
                    </Group>
                    <MatrizFacaSelect style={{ flex: 1 }}
                      value={fm.numeroMatriz} onChange={(v) => setFm({ ...fm, numeroMatriz: v ?? '' })} />
                  </Group>
    
                  <Text size="sm" fw={500} mt="sm" mb={4}>Dimensões (mm)</Text>
                  <Stack gap={6}>
                    {fm.dimensoes.map((d, i) => (
                      <Group key={i} gap="xs" wrap="nowrap" align="flex-end">
                        <Select w={150} size="xs" data={TIPOS_DIM} value={d.tipo} allowDeselect={false}
                          onChange={(v) => setFm({ ...fm, dimensoes: fm.dimensoes.map((x, j) => j === i ? { ...x, tipo: v || 'PRODUTO_FINAL' } : x) })} />
                        <NumberInput w={90} size="xs" placeholder="Larg." min={0} value={d.larguraMm}
                          onChange={(v) => setFm({ ...fm, dimensoes: fm.dimensoes.map((x, j) => j === i ? { ...x, larguraMm: typeof v === 'number' ? v : '' } : x) })} />
                        <NumberInput w={90} size="xs" placeholder="Alt." min={0} value={d.alturaMm}
                          onChange={(v) => setFm({ ...fm, dimensoes: fm.dimensoes.map((x, j) => j === i ? { ...x, alturaMm: typeof v === 'number' ? v : '' } : x) })} />
                        <NumberInput w={90} size="xs" placeholder="Prof." min={0} value={d.profundidadeMm}
                          onChange={(v) => setFm({ ...fm, dimensoes: fm.dimensoes.map((x, j) => j === i ? { ...x, profundidadeMm: typeof v === 'number' ? v : '' } : x) })} />
                        <Button size="compact-xs" variant="subtle" color="red"
                          onClick={() => setFm({ ...fm, dimensoes: fm.dimensoes.filter((_, j) => j !== i) })}>Remover</Button>
                      </Group>
                    ))}
                    {fm.dimensoes.length < 10 && (
                      <div>
                        <Button size="compact-xs" variant="light"
                          onClick={() => setFm({ ...fm, dimensoes: [...fm.dimensoes, { tipo: 'PRODUTO_FINAL', larguraMm: '', alturaMm: '', profundidadeMm: '' }] })}>
                          + Adicionar dimensão
                        </Button>
                      </div>
                    )}
                  </Stack>
    
                  <Textarea mt="sm" label="Observações técnicas" autosize minRows={2} value={fm.observacoes}
                    onChange={(e) => setFm({ ...fm, observacoes: e.currentTarget.value })} />
    
                  <Group justify="space-between" mt="md">
                    <Text size="xs" c="dimmed">
                      {fmInfo.aprovada ? 'Arte aprovada pelo cliente.' : 'Aguardando aprovação da arte pelo cliente.'}
                    </Text>
                    <Group gap="xs">
                      {fmInfo.aprovada && !fmInfo.publicadaEm && fmInfo.produtoId && (
                        <Button size="xs" color="teal" variant="light" loading={publicando} onClick={publicarFicha}>
                          Tornar produto definitivo
                        </Button>
                      )}
                      <Button size="xs" loading={salvandoFaca} onClick={() => salvarFaca(fm)}>Salvar rascunho</Button>
                    </Group>
                  </Group>
                </Paper>
                  </Stack>
            </SimpleGrid>
          </Stack>
        )}
      </Modal>

      <VisualizadorImagens
        imagens={fm.imagemFaca ? [{ src: fm.imagemFaca, nome: fm.numeroMatriz ? `Faca ${fm.numeroMatriz}` : 'Faca / matriz', grupo: 'Faca' }] : []}
        indice={imgAmpliada && fm.imagemFaca ? 0 : null}
        onFechar={() => setImgAmpliada(false)}
        onTrocar={() => {}}
      />
    </Stack>
  )
}
