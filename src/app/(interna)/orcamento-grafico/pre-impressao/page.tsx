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
  Modal, Textarea, Tooltip, TextInput, Image, FileButton, NumberInput, Select, SimpleGrid, SegmentedControl,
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
import PreImpressaoVerificacaoPanel from '@/components/comercial/PreImpressaoVerificacaoPanel'
import FichaMasterPedidoPanel from '@/components/comercial/FichaMasterPedidoPanel'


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
  preImpressaoVerificada?: boolean
  preImpressaoVerificadaEm?: string | null
  iniciado?: boolean
  statusMacro?: string | null
}

/** Abas da lista: as duas primeiras dividem a fila de trabalho; Conferidos e Todos consultam o servidor. */
type AbaPre = 'A_EXECUTAR' | 'EM_ANDAMENTO' | 'CONFERIDOS' | 'TODOS'
const ABAS_PRE: { value: AbaPre; label: string }[] = [
  { value: 'A_EXECUTAR', label: 'A executar' },
  { value: 'EM_ANDAMENTO', label: 'Em andamento' },
  { value: 'CONFERIDOS', label: 'Conferidos' },
  { value: 'TODOS', label: 'Todos' },
]
function visaoDaAba(aba: AbaPre): 'ATIVOS' | 'CONFERIDOS' | 'TODOS' {
  return aba === 'CONFERIDOS' ? 'CONFERIDOS' : aba === 'TODOS' ? 'TODOS' : 'ATIVOS'
}
/** Fila de trabalho: sem o ok e sem nenhuma etapa começada = a executar; o resto da fila = em andamento. */
function filtrarPorAba(lista: ResumoPedido[], aba: AbaPre): ResumoPedido[] {
  if (aba === 'A_EXECUTAR') return lista.filter((p) => !p.preImpressaoVerificada && !p.iniciado)
  if (aba === 'EM_ANDAMENTO') return lista.filter((p) => p.preImpressaoVerificada || p.iniciado)
  return lista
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
  const [aba, setAba] = useState<AbaPre>('A_EXECUTAR')
  const listaVisivel = filtrarPorAba(lista, aba)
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
      const { data } = await api.get('/orcamento-grafico/pre-impressao/pedidos', { params: { visao: visaoDaAba(aba) } })
      setLista(Array.isArray(data) ? data : [])
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao carregar', color: 'red' })
      setLista([])
    } finally {
      setLoading(false)
    }
  }, [aba])

  useEffect(() => { carregar() }, [carregar])

  // Abre direto o board quando a URL traz ?pedido=<id> (clique no status macro).
  useEffect(() => {
    if (loading || aberto) return
    const alvo = new URLSearchParams(window.location.search).get('pedido')
    if (!alvo) return
    const p = lista.find((x) => x.pedidoId === alvo)
    if (p) abrirBoard(p)
    else if (aba !== 'TODOS') setAba('TODOS') // pode estar em outra aba (ex.: já conferido)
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
          <Text size="sm" c="dimmed">Pedidos em pré-impressão: Mockup → Arte → Padrão → Ficha Técnica. {listaVisivel.length} pedido(s).</Text>
        </div>
        <Button variant="light" leftSection={<IconRefresh size={16} />} onClick={carregar}>Atualizar</Button>
      </Group>
      <SegmentedControl value={aba} onChange={(v) => setAba(v as AbaPre)} data={ABAS_PRE} style={{ alignSelf: 'flex-start' }} />
      {aba === 'CONFERIDOS' && (
        <Text size="xs" c="dimmed">Pedidos em que a Pré-impressão já deu o ok (os 200 mais recentes).</Text>
      )}
      {loading ? (
        <Center py="xl"><Loader /></Center>
      ) : listaVisivel.length === 0 ? (
        <Paper p="xl" withBorder><Text c="dimmed" ta="center">
          {aba === 'A_EXECUTAR' ? 'Nenhum pedido aguardando início.' : aba === 'EM_ANDAMENTO' ? 'Nenhum pedido em andamento.' : aba === 'CONFERIDOS' ? 'Nenhum pedido conferido.' : 'Nenhum pedido.'}
        </Text></Paper>
      ) : (
        <Stack gap="sm">
          {listaVisivel.map((p) => {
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
                    {p.preImpressaoVerificada
                      ? <Badge variant="light" color="green">
                          Verificada{p.preImpressaoVerificadaEm ? ` em ${new Date(p.preImpressaoVerificadaEm).toLocaleDateString('pt-BR')}` : ''}
                        </Badge>
                      : <Badge variant="light" color="yellow">Verificar faca e arte</Badge>}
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

            <PreImpressaoVerificacaoPanel pedidoId={aberto.pedidoId} editavel onChanged={() => { void carregar() }} />

            {/* Linha do tempo das etapas */}
            <Paper p="md" radius="md" withBorder>
              <Group justify="space-between" mb="sm">
                <Text fw={700}>Etapas</Text>
                <Text size="xs" c="dimmed">A Pré-Impressão inicia; a conclusão é feita pelo Pedido/Proposta.</Text>
              </Group>
              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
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
                <Paper p="md" radius="md" withBorder>
                  <Text fw={700} mb="sm">Ficha Master</Text>
                  <FichaMasterPedidoPanel pedidoId={aberto.pedidoId} setor="PRE_IMPRESSAO" mostrarPublicacao />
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
