'use client'
/**
 * Visão Geral da Programação — SOMENTE CONSULTA.
 *
 * Mesmas consultas do antigo app "Controle de Produção" (planilha da programação), agora
 * alimentadas pelos dados reais do Vizor: OPs importadas, filas da Programação e apontamentos.
 * Não tem nenhuma ação (concluir, mover, puxar, importar planilha): atualiza sozinha a cada minuto.
 */
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Badge, Box, Button, Card, Group, HoverCard, Loader, Paper, Progress, ScrollArea, Select, SimpleGrid, Stack, Table, Tabs, Text, TextInput, Title, Tooltip,
} from '@mantine/core'
import { Alert, Modal, SegmentedControl, Switch, Textarea } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPrinter, IconRefresh, IconSearch } from '@tabler/icons-react'
import { api } from '@/lib/api'

// ─── Tipos (espelham GET /pcp/visao-geral-programacao) ───────────────────────
interface OpVG {
  id: string; os: string; cliente: string | null; produto: string | null
  quantidade: number; produzido: number; entrega: string | null; status: string; aberta: boolean
  tipoOp: string | null; maquina: string | null; cartao: string | null; matriz: string | null; montagem: string | null
  formato: string | null; cores: string | null; pantones: string; programada: boolean; aguardandoCartao: boolean
  previsao: string | null; concluidaEm: string | null
}
interface AnteriorVG { maquina: string; status: string; produzido: number; planejado: number; progresso: number; fimPrevisto: string | null }
interface FilaVG {
  etapaId: string; opId: string; os: string; cliente: string | null; produto: string | null; descricao: string; status: string
  entrega: string | null; base: 'UNIDADE' | 'TIRAGEM'; planejado: number; produzido: number; progresso: number
  setupMin: number; operacaoMin: number; horasRestantes: number; inicioPrevisto: string | null; fimPrevisto: string | null
  velocidadeOs: number | null; velocidadeUsada: number | null; origemTempo: 'OS' | 'MAQUINA' | 'PDF'
  aguardando?: string | null; ultrapassada?: boolean
  segmentos: Array<{ dia: string; horas: number }>; etapaAnterior: AnteriorVG[]
  terceiro?: 'NO_TERCEIRO' | 'AGUARDANDO_TERCEIRO' | null
  cascata?: CascataVG[]
}
interface CascataVG {
  etapaId: string; descricao: string; maquina: string | null; status: string; atual: boolean
  terceiro: 'NO_TERCEIRO' | 'AGUARDANDO_TERCEIRO' | null; inicio: string | null; fim: string | null
}
interface MaquinaVG {
  id: string; codigo: string; nome: string; grupo: string; grupoCodigo: string | null; grupoPosicao: number; posicao: number
  unidade: string; velocidade: number | null; tempoPorVelocidade: boolean; horasDia: number | null; capacidade: Array<{ dia: string; horas: number }>; fila: FilaVG[]
}
interface AguardandoVG { opId: string; os: string; cliente: string | null; produto: string | null; entrega: string | null; cartao: string | null; parcial: boolean }
interface DadosVG {
  geradoEm: string; desde: string; dias: string[]; ops: OpVG[]; maquinas: MaquinaVG[]; aguardandoCartao: AguardandoVG[]
  podeEditar?: boolean; simulado?: boolean
}

// ─── Simulação / edição ─────────────────────────────────────────────────────
type Modo = 'consulta' | 'simular' | 'editar'
interface SimCentro { velocidade?: number | null; horasDia?: number; tempoPorVelocidade?: boolean }
interface SimEtapa { velocidade?: number | null; setupMin?: number; tiragem?: number }
interface Simulacao { centros: Record<string, SimCentro>; etapas: Record<string, SimEtapa> }
const SIM_VAZIA: Simulacao = { centros: {}, etapas: {} }
interface CenarioVG {
  id: string; nome: string; descricao: string | null; simulacao: Partial<Simulacao>; alteracoes: number
  criadoPor: string | null; criadoEm: string; atualizadoEm: string; aplicadoEm: string | null; aplicadoPor: string | null
}
const simVazia = (s: Simulacao) => !Object.keys(s.centros).length && !Object.keys(s.etapas).length

/** Ações de edição passadas às abas (null = só consulta). */
interface Edicao {
  modo: Modo
  alterarMaquina: (id: string, v: SimCentro) => void
  alterarEtapa: (id: string, v: SimEtapa) => void
}

/** Campo numérico que só confirma ao sair do campo ou com Enter (não recalcula a cada tecla). */
function CampoNumero({ valor, placeholder, onConfirmar, largura = 90, decimais = 0, desabilitado }: {
  valor: number | null | undefined; placeholder?: string; onConfirmar: (v: number | null) => void; largura?: number; decimais?: number; desabilitado?: boolean
}) {
  const [txt, setTxt] = useState(valor != null ? String(valor) : '')
  useEffect(() => { setTxt(valor != null ? String(valor) : '') }, [valor])
  const confirmar = () => {
    const t = txt.trim().replace(/\./g, '').replace(',', '.')
    const n = t === '' ? null : Number(t)
    if (n != null && (!Number.isFinite(n) || n < 0)) { setTxt(valor != null ? String(valor) : ''); return }
    const r = n == null ? null : Math.round(n * 10 ** decimais) / 10 ** decimais
    if (r !== (valor ?? null)) onConfirmar(r)
  }
  return (
    <TextInput size="xs" w={largura} value={txt} placeholder={placeholder} disabled={desabilitado}
      onChange={(e) => setTxt(e.currentTarget.value)} onBlur={confirmar} onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur() }} />
  )
}

// ─── Datas: dias inteiros (entrega = data civil; previsões = instante local) ─
const DIA_MS = 86400000
const diaEntrega = (iso: string | null) => (iso ? Math.floor(Date.parse(iso) / DIA_MS) : null)
const diaLocal = (iso: string | null) => {
  if (!iso) return null
  const d = new Date(iso)
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DIA_MS)
}
const hojeDia = () => diaLocal(new Date().toISOString())!
const fmtDia = (n: number | null) => (n == null ? '' : new Date(n * DIA_MS).toLocaleDateString('pt-BR', { timeZone: 'UTC' }))
const fmtDm = (n: number) => fmtDia(n).slice(0, 5)
const fmtDataHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''
const nf = (n: number | null | undefined) => (n == null ? '' : Math.round(n).toLocaleString('pt-BR'))
const f1 = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const mesAtual = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

type Visao = 'aberto' | 'atras' | 'prox' | 'sem' | 'risco' | 'antigas' | 'finmes' | 'fin' | 'todas'
const VISOES: Array<[Visao, string]> = [
  ['aberto', 'Em aberto'], ['atras', 'Atrasadas'], ['prox', 'Próx. 7 dias'], ['antigas', 'Antigas sem baixa (>60d)'],
  ['finmes', 'Finalizadas no mês'], ['fin', 'Finalizadas (todas)'], ['sem', 'Sem programação'], ['risco', 'Previsão após a entrega'], ['todas', 'Todas'],
]

interface OpCalc extends OpVG { dd: number; ent: number | null; pv: number | null }

export default function VisaoGeralProgramacaoPage() {
  const [dados, setDados] = useState<DadosVG | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [desde, setDesde] = useState<string>(() => {
    if (typeof window === 'undefined') return mesAtual()
    return localStorage.getItem('vg_prog_desde') || mesAtual()
  })
  const [aba, setAba] = useState<string>('painel')
  const [osConsulta, setOsConsulta] = useState<string | null>(null)
  const [modo, setModo] = useState<Modo>('consulta')
  const [sim, setSim] = useState<Simulacao>(SIM_VAZIA)
  const [aplicando, setAplicando] = useState(false)

  const simulando = modo === 'simular' && !simVazia(sim)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const { data } = simulando
        ? await api.post<DadosVG>('/pcp/visao-geral-programacao/simular', { desde, simulacao: sim })
        : await api.get<DadosVG>('/pcp/visao-geral-programacao', { params: { desde } })
      setDados(data)
      setErro(null)
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível carregar a visão geral')
    } finally {
      setCarregando(false)
    }
  }, [desde, simulando, sim])

  useEffect(() => {
    carregar()
    const t = setInterval(carregar, 60000)
    return () => clearInterval(t)
  }, [carregar])

  const erroAcao = (e: any) => notifications.show({ title: 'Não foi possível salvar', message: e?.response?.data?.message || 'Erro ao salvar', color: 'red' })

  // Simular: guarda a alteração só na tela. Editar: grava de verdade (vale para Gantt e Programação).
  const alterarMaquina = useCallback(async (id: string, v: SimCentro) => {
    if (modo === 'simular') { setSim((s) => ({ ...s, centros: { ...s.centros, [id]: { ...s.centros[id], ...v } } })); return }
    if (modo !== 'editar') return
    try {
      await api.patch(`/pcp/visao-geral-programacao/maquina/${id}`, v)
      notifications.show({ message: 'Máquina atualizada. A programação foi recalculada.', color: 'green' })
      carregar()
    } catch (e) { erroAcao(e) }
  }, [modo, carregar])

  const alterarEtapa = useCallback(async (id: string, v: SimEtapa) => {
    if (modo === 'simular') { setSim((s) => ({ ...s, etapas: { ...s.etapas, [id]: { ...s.etapas[id], ...v } } })); return }
    if (modo !== 'editar') return
    try {
      await api.patch(`/pcp/visao-geral-programacao/etapa/${id}`, v)
      notifications.show({ message: 'OS atualizada. A programação foi recalculada.', color: 'green' })
      carregar()
    } catch (e) { erroAcao(e) }
  }, [modo, carregar])

  async function aplicarSimulacao() {
    const temTiragem = Object.values(sim.etapas).some((e) => e.tiragem != null)
    if (!confirm(`Gravar de verdade as alterações simuladas?\n\nVelocidades, setup e horas/dia passam a valer no Gantt e na Programação.${temTiragem ? '\nA tiragem simulada NÃO é gravada (ela vem da OP).' : ''}`)) return
    setAplicando(true)
    try {
      for (const [id, v] of Object.entries(sim.centros)) await api.patch(`/pcp/visao-geral-programacao/maquina/${id}`, v)
      for (const [id, v] of Object.entries(sim.etapas)) {
        const { tiragem: _t, ...resto } = v
        if (Object.keys(resto).length) await api.patch(`/pcp/visao-geral-programacao/etapa/${id}`, resto)
      }
      if (cenarioAtual) await api.post(`/pcp/visao-geral-programacao/cenarios/${cenarioAtual.id}/aplicado`, {}).catch(() => undefined)
      notifications.show({ message: 'Simulação aplicada na programação.', color: 'green' })
      setSim(SIM_VAZIA)
      setCenarioAtual(null)
      setModo('consulta')
    } catch (e) { erroAcao(e) } finally { setAplicando(false) }
  }

  const edicao: Edicao = { modo, alterarMaquina, alterarEtapa }
  const qtdSim = Object.keys(sim.centros).length + Object.keys(sim.etapas).length

  // ── Cenários salvos ──────────────────────────────────────────────────────────
  const [cenarios, setCenarios] = useState<CenarioVG[]>([])
  const [cenarioAtual, setCenarioAtual] = useState<CenarioVG | null>(null)
  const [salvarAberto, setSalvarAberto] = useState(false)
  const [nomeCenario, setNomeCenario] = useState('')
  const [descCenario, setDescCenario] = useState('')
  const [comoNovo, setComoNovo] = useState(true)
  const [salvandoCenario, setSalvandoCenario] = useState(false)

  const carregarCenarios = useCallback(async () => {
    try { setCenarios((await api.get<CenarioVG[]>('/pcp/visao-geral-programacao/cenarios')).data) } catch { /* sem cenários */ }
  }, [])
  useEffect(() => { if (modo === 'simular') carregarCenarios() }, [modo, carregarCenarios])

  function abrirCenario(id: string | null) {
    const c = cenarios.find((x) => x.id === id) ?? null
    if (qtdSim && !confirm('Abrir outro cenário descarta as alterações que não foram salvas. Continuar?')) return
    setCenarioAtual(c)
    setSim(c ? { centros: c.simulacao.centros ?? {}, etapas: c.simulacao.etapas ?? {} } : SIM_VAZIA)
  }

  function iniciarSalvar() {
    setNomeCenario(cenarioAtual?.nome ?? '')
    setDescCenario(cenarioAtual?.descricao ?? '')
    setComoNovo(!cenarioAtual)
    setSalvarAberto(true)
  }

  async function salvarCenario() {
    if (!nomeCenario.trim()) return
    setSalvandoCenario(true)
    try {
      const body = { nome: nomeCenario.trim(), descricao: descCenario.trim() || null, simulacao: sim }
      if (cenarioAtual && !comoNovo) {
        await api.put(`/pcp/visao-geral-programacao/cenarios/${cenarioAtual.id}`, body)
        setCenarioAtual({ ...cenarioAtual, nome: body.nome, descricao: body.descricao, simulacao: sim })
      } else {
        const { data } = await api.post<{ id: string }>('/pcp/visao-geral-programacao/cenarios', body)
        setCenarioAtual({ id: data.id, nome: body.nome, descricao: body.descricao, simulacao: sim, alteracoes: qtdSim, criadoPor: null, criadoEm: new Date().toISOString(), atualizadoEm: new Date().toISOString(), aplicadoEm: null, aplicadoPor: null })
      }
      notifications.show({ message: `Cenário "${body.nome}" salvo. Nada foi aplicado na produção.`, color: 'green' })
      setSalvarAberto(false)
      carregarCenarios()
    } catch (e) { erroAcao(e) } finally { setSalvandoCenario(false) }
  }

  async function excluirCenario() {
    if (!cenarioAtual || !confirm(`Excluir o cenário "${cenarioAtual.nome}"?`)) return
    try {
      await api.delete(`/pcp/visao-geral-programacao/cenarios/${cenarioAtual.id}`)
      setCenarioAtual(null)
      setSim(SIM_VAZIA)
      carregarCenarios()
    } catch (e) { erroAcao(e) }
  }

  useEffect(() => { try { localStorage.setItem('vg_prog_desde', desde) } catch { /* ignora */ } }, [desde])

  const abrirOp = (os: string) => { setOsConsulta(os); setAba('consulta') }

  return (
    <Stack gap="md" p="md">
      <Group justify="space-between" align="flex-start">
        <div>
          <Title order={3}>Visão Geral da Programação</Title>
          <Text size="xs" c="dimmed">
            {dados?.simulado ? 'SIMULAÇÃO (não salva)' : 'Dados da Programação e dos Apontamentos'}
            {dados && ` · ${dados.ops.length} OS · atualizado às ${new Date(dados.geradoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
            {' · atualiza sozinha a cada minuto'}
          </Text>
        </div>
        <Group gap="sm">
          <SegmentedControl
            size="xs"
            value={modo}
            onChange={(v) => setModo(v as Modo)}
            data={[
              { value: 'consulta', label: 'Consulta' },
              { value: 'simular', label: 'Simular' },
              ...(dados?.podeEditar ? [{ value: 'editar', label: 'Editar' }] : []),
            ]}
          />
          <Tooltip label="Atualizar agora">
            <Button variant="default" size="xs" leftSection={carregando ? <Loader size={12} /> : <IconRefresh size={14} />} onClick={carregar}>
              Atualizar
            </Button>
          </Tooltip>
        </Group>
      </Group>

      {modo === 'simular' && (
        <Alert color="yellow" variant="light" p="xs">
          <Group justify="space-between" gap="sm">
            <Text size="sm">
              <b>Simulação:</b> altere velocidade, setup, tiragem e horas/dia na aba Programação das máquinas. Nada é salvo: o resultado vale só nesta tela
              (previsões, painel e carga). {qtdSim ? `${qtdSim} alteração(ões) simulada(s).` : 'Nenhuma alteração ainda.'}
            </Text>
            <Group gap="xs">
              <Select
                size="xs" w={240} clearable searchable placeholder="Abrir cenário salvo…"
                value={cenarioAtual?.id ?? null}
                onChange={abrirCenario}
                data={cenarios.map((c) => ({
                  value: c.id,
                  label: `${c.nome} · ${c.alteracoes} alt.${c.criadoPor ? ` · ${c.criadoPor}` : ''}${c.aplicadoEm ? ' · aplicado' : ''}`,
                }))}
                nothingFoundMessage="Nenhum cenário salvo"
              />
              <Button size="xs" variant="light" disabled={!qtdSim} onClick={iniciarSalvar}>Salvar cenário</Button>
              {cenarioAtual && <Button size="xs" variant="subtle" color="red" onClick={excluirCenario}>Excluir</Button>}
              <Button size="xs" variant="default" disabled={!qtdSim} onClick={() => { setSim(SIM_VAZIA); setCenarioAtual(null) }}>Descartar simulação</Button>
              {dados?.podeEditar && <Button size="xs" color="orange" disabled={!qtdSim} loading={aplicando} onClick={aplicarSimulacao}>Aplicar de verdade</Button>}
            </Group>
          </Group>
        </Alert>
      )}
      {modo === 'simular' && cenarioAtual && (
        <Text size="xs" c="dimmed">
          Cenário aberto: <b>{cenarioAtual.nome}</b>{cenarioAtual.descricao ? ` — ${cenarioAtual.descricao}` : ''}
          {cenarioAtual.aplicadoEm ? ` · aplicado em ${new Date(cenarioAtual.aplicadoEm).toLocaleString('pt-BR')}${cenarioAtual.aplicadoPor ? ` por ${cenarioAtual.aplicadoPor}` : ''}` : ''}
        </Text>
      )}
      <Modal opened={salvarAberto} onClose={() => setSalvarAberto(false)} title="Salvar cenário de simulação" centered>
        <Stack gap="sm">
          <Text size="xs" c="dimmed">O cenário guarda só as alterações simuladas ({qtdSim}). Não muda o Gantt nem a Programação até alguém clicar em Aplicar de verdade.</Text>
          <TextInput label="Nome" placeholder="Ex.: CD-5 a 6.000 folhas/h + 16h/dia" value={nomeCenario} onChange={(e) => setNomeCenario(e.currentTarget.value)} maxLength={120} data-autofocus />
          <Textarea label="Observação (opcional)" autosize minRows={2} value={descCenario} onChange={(e) => setDescCenario(e.currentTarget.value)} />
          {cenarioAtual && (
            <Switch label={`Salvar como novo cenário (desligado: atualiza "${cenarioAtual.nome}")`} checked={comoNovo} onChange={(e) => setComoNovo(e.currentTarget.checked)} />
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setSalvarAberto(false)}>Cancelar</Button>
            <Button onClick={salvarCenario} loading={salvandoCenario} disabled={!nomeCenario.trim()}>Salvar</Button>
          </Group>
        </Stack>
      </Modal>
      {modo === 'editar' && (
        <Alert color="orange" variant="light" p="xs">
          <Text size="sm"><b>Editar:</b> as alterações em velocidade, setup e horas/dia são gravadas na hora e valem também no Gantt e na Programação.</Text>
        </Alert>
      )}

      {erro && <Text c="red" size="sm">{erro}</Text>}
      {!dados ? (
        <Group justify="center" py="xl"><Loader /></Group>
      ) : (
        <Tabs value={aba} onChange={(v) => setAba(v || 'painel')} keepMounted={false}>
          <Tabs.List>
            <Tabs.Tab value="painel">Painel</Tabs.Tab>
            <Tabs.Tab value="maquinas">Programação das máquinas</Tabs.Tab>
            <Tabs.Tab value="consulta">Consulta de OP</Tabs.Tab>
            <Tabs.Tab value="carga">Carga das máquinas</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="painel" pt="md"><Painel dados={dados} desde={desde} setDesde={setDesde} abrirOp={abrirOp} /></Tabs.Panel>
          <Tabs.Panel value="maquinas" pt="md"><ProgramacaoMaquinas dados={dados} abrirOp={abrirOp} edicao={edicao} /></Tabs.Panel>
          <Tabs.Panel value="consulta" pt="md"><ConsultaOp dados={dados} os={osConsulta} setOs={setOsConsulta} /></Tabs.Panel>
          <Tabs.Panel value="carga" pt="md"><CargaMaquinas dados={dados} /></Tabs.Panel>
        </Tabs>
      )}
    </Stack>
  )
}

// ═══ 1. PAINEL ════════════════════════════════════════════════════════════
function Painel({ dados, desde, setDesde, abrirOp }: { dados: DadosVG; desde: string; setDesde: (v: string) => void; abrirOp: (os: string) => void }) {
  const [visao, setVisao] = useState<Visao>('aberto')
  const [busca, setBusca] = useState('')
  const [cliente, setCliente] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [maquina, setMaquina] = useState<string | null>(null)
  const [ordem, setOrdem] = useState<{ col: string; dir: 1 | -1 }>({ col: 'ent', dir: 1 })
  const [abertos, setAbertos] = useState<Set<string>>(new Set())
  const [limite, setLimite] = useState(300)

  const hoje = hojeDia()
  const desdeDia = useMemo(() => { const [a, m] = desde.split('-').map(Number); return Math.floor(Date.UTC(a, m - 1, 1) / DIA_MS) }, [desde])
  const mes = new Date(hoje * DIA_MS).toISOString().slice(0, 7)

  // Mesma base da planilha: entregas a partir do mês escolhido + tudo o que está programado.
  const base: OpCalc[] = useMemo(() => dados.ops
    .map((o) => { const ent = diaEntrega(o.entrega); return { ...o, ent, dd: ent == null ? NaN : ent - hoje, pv: diaLocal(o.previsao) } })
    .filter((o) => (o.ent != null && o.ent >= desdeDia) || (o.aberta && o.programada)), [dados.ops, desdeDia, hoje])

  const V: Record<Visao, (o: OpCalc) => boolean> = {
    aberto: (o) => o.aberta && !(o.dd < -60),
    atras: (o) => o.aberta && o.dd < 0 && o.dd >= -60,
    prox: (o) => o.aberta && o.dd >= 0 && o.dd <= 7,
    antigas: (o) => o.aberta && o.dd < -60,
    finmes: (o) => !o.aberta && o.ent != null && new Date(o.ent * DIA_MS).toISOString().slice(0, 7) === mes,
    fin: (o) => !o.aberta,
    sem: (o) => o.aberta && !o.programada && !(o.dd < -60),
    risco: (o) => o.aberta && o.pv != null && o.ent != null && o.pv > o.ent,
    todas: () => true,
  }

  const abertas = base.filter(V.aberto)
  const atrasadas = base.filter(V.atras)
  const kpis: Array<[Visao, string, number, string?]> = [
    ['aberto', 'OS em aberto', abertas.length],
    ['atras', 'Atrasadas', atrasadas.length, atrasadas.length ? 'red' : undefined],
    ['prox', 'Entrega em 7 dias', base.filter(V.prox).length, 'orange'],
    ['finmes', 'Finalizadas c/ entrega no mês', base.filter(V.finmes).length],
    ['antigas', 'Antigas sem baixa', base.filter(V.antigas).length],
    ['sem', 'Sem programação', base.filter(V.sem).length, 'orange'],
    ['risco', 'Previsão após a entrega', base.filter(V.risco).length, 'red'],
  ]

  // Carga por semana de entrega (OS em aberto)
  const semanas = [
    { rotulo: 'Atrasadas', lista: atrasadas, atraso: true },
    ...Array.from({ length: 8 }, (_, w) => ({
      rotulo: `${fmtDm(hoje + 7 * w)} – ${fmtDm(hoje + 7 * w + 6)}`,
      lista: abertas.filter((o) => o.dd >= 7 * w && o.dd < 7 * w + 7), atraso: false,
    })),
    { rotulo: 'Depois', lista: abertas.filter((o) => o.dd >= 56), atraso: false },
  ]
  const maxSemana = Math.max(1, ...semanas.map((s) => s.lista.length))

  const opcoes = (k: keyof OpVG) => [...new Set(base.map((o) => o[k]).filter(Boolean) as string[])].sort()
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const q = norm(busca.trim())
  const lista = base
    .filter((o) => V[visao](o) && (!cliente || o.cliente === cliente) && (!status || o.tipoOp === status) && (!maquina || o.maquina === maquina)
      && (!q || norm([o.os, o.cliente, o.produto, o.matriz, o.cartao].join(' ')).includes(q)))
    .sort((a, b) => {
      const k = ordem.col
      const x: any = k === 'dd' ? a.ent : (a as any)[k]
      const y: any = k === 'dd' ? b.ent : (b as any)[k]
      if (x == null || x === '') return 1
      if (y == null || y === '') return -1
      return (x > y ? 1 : x < y ? -1 : 0) * ordem.dir
    })

  const COLS: Array<[string, string]> = [
    ['os', 'OS'], ['cliente', 'Cliente'], ['produto', 'Produto'], ['quantidade', 'Qtd'], ['ent', 'Entrega'], ['dd', 'Prazo'],
    ['pv', 'Prev. produção'], ['tipoOp', 'Status'], ['maquina', 'Máquina'], ['cartao', 'Cartão'],
  ]
  const ordenar = (c: string) => setOrdem((o) => ({ col: c, dir: o.col === c ? (o.dir === 1 ? -1 : 1) : 1 }))
  const alternar = (id: string) => setAbertos((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 2, sm: 4, lg: 7 }} spacing="sm">
        {kpis.map(([v, rotulo, valor, cor]) => (
          <Paper key={v} withBorder p="sm" radius="md" style={{ cursor: 'pointer', borderColor: visao === v ? 'var(--mantine-color-blue-6)' : undefined }} onClick={() => { setVisao(v); setLimite(300) }}>
            <Text size="xs" c="dimmed">{rotulo}</Text>
            <Text fw={700} size="xl" c={valor ? cor : undefined}>{valor}</Text>
          </Paper>
        ))}
      </SimpleGrid>

      <Card withBorder radius="md" p="sm">
        <Text fw={600} size="sm" mb={6}>Carga por semana de entrega <Text span size="xs" c="dimmed">(OS em aberto)</Text></Text>
        <Stack gap={4}>
          {semanas.map((s) => (
            <Group key={s.rotulo} gap="sm" wrap="nowrap">
              <Text size="xs" w={110}>{s.rotulo}</Text>
              <Box style={{ flex: 1 }}>
                <Box h={10} style={{ width: `${(s.lista.length / maxSemana) * 100}%`, background: s.atraso ? 'var(--mantine-color-red-5)' : 'var(--mantine-color-pink-6)', borderRadius: 3, minWidth: s.lista.length ? 4 : 0 }} />
              </Box>
              <Text size="xs" w={140} ta="right">{s.lista.length} OS · {nf(s.lista.reduce((t, o) => t + o.quantidade, 0) / 1000)} mil</Text>
            </Group>
          ))}
        </Stack>
      </Card>

      <Group gap={6}>
        {VISOES.map(([v, rotulo]) => (
          <Button key={v} size="xs" variant={visao === v ? 'filled' : 'default'} onClick={() => { setVisao(v); setLimite(300) }}>{rotulo}</Button>
        ))}
      </Group>

      <Group gap="sm" align="flex-end">
        <TextInput placeholder="Buscar OS, cliente, produto, matriz…" leftSection={<IconSearch size={14} />} value={busca} onChange={(e) => setBusca(e.currentTarget.value)} style={{ flex: 1, minWidth: 220 }} />
        <Select placeholder="Cliente: todos" data={opcoes('cliente')} value={cliente} onChange={setCliente} searchable clearable w={220} />
        <Select placeholder="Status: todos" data={opcoes('tipoOp')} value={status} onChange={setStatus} clearable w={160} />
        <Select placeholder="Máquina: todas" data={opcoes('maquina')} value={maquina} onChange={setMaquina} clearable w={200} />
        <TextInput type="month" label="Entregas a partir de" value={desde} onChange={(e) => e.currentTarget.value && setDesde(e.currentTarget.value)} w={170} />
        <Button variant="default" onClick={() => { setBusca(''); setCliente(null); setStatus(null); setMaquina(null) }}>Limpar</Button>
      </Group>

      <Text size="xs" c="dimmed">{lista.length} OS nesta lista · clique na linha para ver os detalhes</Text>

      <ScrollArea>
        <Table striped highlightOnHover miw={1100} fz="sm">
          <Table.Thead>
            <Table.Tr>
              {COLS.map(([c, t]) => (
                <Table.Th key={c} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }} onClick={() => ordenar(c)}>
                  {t}{ordem.col === c ? (ordem.dir === 1 ? ' ▲' : ' ▼') : ''}
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {lista.slice(0, limite).map((o) => {
              const atrasada = o.aberta && o.dd < 0 && o.dd >= -60
              const breve = o.aberta && o.dd >= 0 && o.dd <= 7
              const prazo = isNaN(o.dd) || !o.aberta ? '' : o.dd < 0 ? `${-o.dd} d atrasada` : o.dd === 0 ? 'hoje' : `em ${o.dd} d`
              const pct = o.quantidade > 0 ? Math.min(100, (o.produzido / o.quantidade) * 100) : 0
              const prev = !o.aberta ? null
                : !o.programada ? <Text span size="xs" c="dimmed">sem programação</Text>
                : o.pv == null ? <Text span size="xs" c="dimmed">{o.aguardandoCartao ? 'aguardando cartão' : 'sem previsão'}</Text>
                : <>{fmtDia(o.pv)}{o.ent != null && o.pv > o.ent && <Text span size="xs" c="red"> +{o.pv - o.ent} d</Text>}</>
              return (
                <Fragment key={o.id}>
                  <Table.Tr onClick={() => alternar(o.id)} style={{ cursor: 'pointer', background: atrasada ? 'var(--mantine-color-red-light)' : breve ? 'var(--mantine-color-yellow-light)' : undefined }}>
                    <Table.Td><Text span fw={600} c="blue" style={{ cursor: 'pointer' }} onClick={(ev) => { ev.stopPropagation(); abrirOp(o.os) }}>{o.os}</Text></Table.Td>
                    <Table.Td>{o.cliente}</Table.Td>
                    <Table.Td>{o.produto}</Table.Td>
                    <Table.Td ta="right">
                      {nf(o.quantidade)}
                      {o.produzido > 0 && <Progress value={pct} size={4} mt={2} color="green" />}
                    </Table.Td>
                    <Table.Td style={{ whiteSpace: 'nowrap' }}>{fmtDia(o.ent)}</Table.Td>
                    <Table.Td style={{ whiteSpace: 'nowrap' }} c={atrasada ? 'red' : undefined}>{prazo}</Table.Td>
                    <Table.Td style={{ whiteSpace: 'nowrap' }}>{prev}</Table.Td>
                    <Table.Td>
                      {o.tipoOp && <Badge size="xs" variant="light">{o.tipoOp}</Badge>}
                      {!o.aberta && <Badge size="xs" color="green" ml={4}>concluída</Badge>}
                    </Table.Td>
                    <Table.Td>{o.maquina}</Table.Td>
                    <Table.Td>{o.cartao}</Table.Td>
                  </Table.Tr>
                  {abertos.has(o.id) && (
                    <Table.Tr>
                      <Table.Td colSpan={10}>
                        <Group gap="lg">
                          {([['Produzido', nf(o.produzido)], ['Matriz', o.matriz], ['Montagem', o.montagem], ['Formato', o.formato], ['Cores', o.cores], ['Pantones', o.pantones],
                            ['Concluída em', o.concluidaEm ? new Date(o.concluidaEm).toLocaleDateString('pt-BR') : null]] as Array<[string, string | null]>)
                            .filter(([, v]) => v).map(([k, v]) => <Text key={k} size="xs">{k}: <b>{v}</b></Text>)}
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Fragment>
              )
            })}
            {!lista.length && <Table.Tr><Table.Td colSpan={10}><Text c="dimmed" size="sm">Nenhuma OS nesta visão.</Text></Table.Td></Table.Tr>}
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Group justify="center" gap="sm">
        <Text size="xs" c="dimmed">{Math.min(limite, lista.length)} de {lista.length} OS</Text>
        {lista.length > limite && <Button size="xs" variant="default" onClick={() => setLimite((l) => l + 500)}>Mostrar mais</Button>}
      </Group>
    </Stack>
  )
}

// ═══ 2. PROGRAMAÇÃO DAS MÁQUINAS ══════════════════════════════════════════
const AGUARDANDO = '__aguardando__'

function gruposOrdenados(maquinas: MaquinaVG[]) {
  const mapa = new Map<string, number>()
  for (const m of maquinas) if (!mapa.has(m.grupo) || mapa.get(m.grupo)! > m.grupoPosicao) mapa.set(m.grupo, m.grupoPosicao)
  return [...mapa.entries()].sort((a, b) => a[1] - b[1]).map(([g]) => g)
}

function ProgramacaoMaquinas({ dados, abrirOp, edicao }: { dados: DadosVG; abrirOp: (os: string) => void; edicao: Edicao }) {
  const grupos = useMemo(() => gruposOrdenados(dados.maquinas), [dados.maquinas])
  // A fila de espera "Aguardando cartão" fica no grupo da Cortadeira (ou no primeiro grupo).
  const grupoAguardando = dados.maquinas.find((m) => m.grupoCodigo === 'CORTADEIRA')?.grupo ?? grupos[0]
  const [grupo, setGrupo] = useState<string>(grupos[0] ?? '')
  const [maqId, setMaqId] = useState<string | null>(null)

  const maquinasGrupo = dados.maquinas.filter((m) => m.grupo === grupo).sort((a, b) => a.posicao - b.posicao)
  const atual = maqId === AGUARDANDO ? null : maquinasGrupo.find((m) => m.id === maqId) ?? maquinasGrupo[0] ?? null
  const mostrandoAguardando = maqId === AGUARDANDO && grupo === grupoAguardando

  return (
    <Stack gap="sm">
      <Group gap={6}>
        {grupos.map((g) => (
          <Button key={g} size="xs" variant={g === grupo ? 'filled' : 'default'} onClick={() => { setGrupo(g); setMaqId(null) }}>{g}</Button>
        ))}
      </Group>
      <Group gap={6}>
        {maquinasGrupo.map((m) => {
          const fim = m.fila.reduce<string | null>((f, x) => (x.fimPrevisto && (!f || x.fimPrevisto > f) ? x.fimPrevisto : f), null)
          const ativo = !mostrandoAguardando && atual?.id === m.id
          return (
            <Button key={m.id} size="xs" variant={ativo ? 'filled' : 'light'} color={ativo ? 'pink' : 'gray'} onClick={() => setMaqId(m.id)}>
              {m.nome}<Text span size="10px" ml={4} opacity={0.8}>· {m.fila.length} OS{fim ? ` · fim ${new Date(fim).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : ''}</Text>
            </Button>
          )
        })}
        {grupo === grupoAguardando && (
          <Button size="xs" variant={mostrandoAguardando ? 'filled' : 'light'} color="yellow" onClick={() => setMaqId(AGUARDANDO)}>
            ⏳ Fila de espera: Aguardando cartão<Text span size="10px" ml={4}>· {dados.aguardandoCartao.length} OS</Text>
          </Button>
        )}
      </Group>

      {mostrandoAguardando ? (
        <Card withBorder p="sm">
          <Text fw={600}>Aguardando cartão <Badge size="xs" variant="light" ml={4}>fila de espera</Badge></Text>
          <Text size="xs" c="dimmed" mb="sm">Não é uma máquina: OS com cartão/bobina encomendado, aguardando o material. Não entra em horas nem na carga das máquinas.</Text>
          <ScrollArea>
            <Table striped fz="sm" miw={700}>
              <Table.Thead><Table.Tr><Table.Th>#</Table.Th><Table.Th>OS</Table.Th><Table.Th>Cliente / Produto</Table.Th><Table.Th>Entrega</Table.Th><Table.Th>Cartão</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {dados.aguardandoCartao.map((a, i) => (
                  <Table.Tr key={a.opId}>
                    <Table.Td>{i + 1}</Table.Td>
                    <Table.Td><Text span fw={600} c="blue" style={{ cursor: 'pointer' }} onClick={() => abrirOp(a.os)}>{a.os}</Text>{a.parcial && <Badge size="xs" ml={4} variant="light">parcial</Badge>}</Table.Td>
                    <Table.Td>{a.cliente}<Text size="xs" c="dimmed">{a.produto}</Text></Table.Td>
                    <Table.Td>{fmtDia(diaEntrega(a.entrega))}</Table.Td>
                    <Table.Td>{a.cartao}</Table.Td>
                  </Table.Tr>
                ))}
                {!dados.aguardandoCartao.length && <Table.Tr><Table.Td colSpan={5}><Text size="sm" c="dimmed">Nenhuma OS aguardando cartão.</Text></Table.Td></Table.Tr>}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        </Card>
      ) : atual ? (
        <FilaMaquina m={atual} abrirOp={abrirOp} edicao={edicao} />
      ) : (
        <Text c="dimmed" size="sm">Nenhuma máquina neste grupo.</Text>
      )}
      <Text size="xs" c="dimmed">
        Filas na ordem da Programação. Previsão sempre de agora em diante, pelo mesmo motor do Gantt (turno, exceções de calendário e fila da máquina).
        Horas = tiragem que falta ÷ velocidade + setup. Velocidade da OS &gt; velocidade padrão da máquina (com "Calcular pela velocidade" ligado) &gt; tempo do PDF.
        Feito = produção apontada. Quando a etapa é finalizada, a OS sai da fila e o registro continua em Consulta de OP.
      </Text>
    </Stack>
  )
}

function FilaMaquina({ m, abrirOp, edicao }: { m: MaquinaVG; abrirOp: (os: string) => void; edicao: Edicao }) {
  const total = m.fila.reduce((t, x) => t + x.horasRestantes, 0)
  const fim = m.fila.reduce<string | null>((f, x) => (x.fimPrevisto && (!f || x.fimPrevisto > f) ? x.fimPrevisto : f), null)
  const editavel = edicao.modo !== 'consulta'
  const simular = edicao.modo === 'simular'
  return (
    <Card withBorder p="sm" style={editavel ? { borderColor: simular ? 'var(--mantine-color-yellow-6)' : 'var(--mantine-color-orange-6)' } : undefined}>
      <Group gap="md" mb={6} align="flex-end">
        <Text fw={600}>{m.nome}</Text>
        {m.unidade === 'unid.' && <Badge size="xs" variant="light">unidades</Badge>}
        {editavel ? (
          <>
            <div>
              <Text size="10px" c="dimmed">Horas/dia</Text>
              <CampoNumero valor={m.horasDia} largura={70} decimais={1} placeholder="10"
                onConfirmar={(v) => v != null && v >= 1 && v <= 24 && edicao.alterarMaquina(m.id, { horasDia: v })} />
            </div>
            <div>
              <Text size="10px" c="dimmed">Velocidade padrão ({m.unidade}/h)</Text>
              <CampoNumero valor={m.velocidade} largura={110} placeholder="sem velocidade"
                onConfirmar={(v) => edicao.alterarMaquina(m.id, v ? { velocidade: v, tempoPorVelocidade: true } : { velocidade: null, tempoPorVelocidade: false })} />
            </div>
            <Tooltip label="Ligado: o tempo das OS sai de tiragem ÷ velocidade. Desligado: usa o tempo que veio do PDF (salvo OS com velocidade própria).">
              <Switch size="xs" label="Calcular pela velocidade" checked={m.tempoPorVelocidade}
                onChange={(e) => edicao.alterarMaquina(m.id, { tempoPorVelocidade: e.currentTarget.checked })} />
            </Tooltip>
          </>
        ) : (
          <>
            {m.horasDia != null && <Text size="xs" c="dimmed">Horas/dia: {f1(m.horasDia)}</Text>}
            {m.velocidade != null && <Text size="xs" c="dimmed">Velocidade padrão: {nf(m.velocidade)} {m.unidade}/h{m.tempoPorVelocidade ? '' : ' (não usada)'}</Text>}
          </>
        )}
        <Text size="xs" c="dimmed">Total: {f1(total)} h{fim ? ` · fila termina em ` : ''}{fim && <b>{fmtDataHora(fim)}</b>}</Text>
      </Group>
      <ScrollArea>
        <Table striped fz="sm" miw={1300}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>#</Table.Th><Table.Th>OS</Table.Th><Table.Th>Cliente / Produto</Table.Th><Table.Th>Entrega</Table.Th>
              <Table.Th>Tiragem ({m.unidade})</Table.Th><Table.Th>Veloc. ({m.unidade}/h)</Table.Th><Table.Th>Setup (h)</Table.Th><Table.Th>{m.unidade === 'unid.' ? 'Unid.' : 'Folhas'} feitas</Table.Th>
              <Table.Th>Horas rest.</Table.Th><Table.Th>Início / Término previsto</Table.Th><Table.Th>Situação</Table.Th><Table.Th>Etapa anterior</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {m.fila.map((x, i) => {
              const ent = diaEntrega(x.entrega)
              const fimDia = diaLocal(x.fimPrevisto)
              const situacao = !x.fimPrevisto ? <Text span size="xs" c="dimmed">sem previsão</Text>
                : ent == null ? null
                : fimDia! > ent ? <Text span size="xs" c="red">atrasa {fimDia! - ent} d</Text>
                : <Text span size="xs" c="green">no prazo ({ent - fimDia!} d de folga)</Text>
              const pendAnt = x.etapaAnterior.filter((a) => a.status !== 'CONCLUIDA' && a.fimPrevisto)
              const fimAnt = pendAnt.reduce<string | null>((f, a) => (!f || a.fimPrevisto! > f ? a.fimPrevisto : f), null)
              return (
                <Table.Tr key={x.etapaId}>
                  <Table.Td>{i + 1}</Table.Td>
                  <Table.Td>
                    <HoverCard width={420} shadow="md" withArrow openDelay={250} position="right-start" disabled={!x.cascata?.length}>
                      <HoverCard.Target>
                        <Text span fw={600} c="blue" style={{ cursor: 'pointer' }} onClick={() => abrirOp(x.os)}>{x.os}</Text>
                      </HoverCard.Target>
                      <HoverCard.Dropdown>
                        <ListaCascata os={x.os} cascata={x.cascata ?? []} />
                      </HoverCard.Dropdown>
                    </HoverCard>
                    {x.status === 'EM_ANDAMENTO' && <Badge size="xs" color="orange" ml={4}>produzindo</Badge>}
                    {x.status === 'PAUSADA' && <Badge size="xs" color="yellow" ml={4}>pausada</Badge>}
                  </Table.Td>
                  <Table.Td>{x.cliente}<Text size="xs" c="dimmed">{x.produto}</Text></Table.Td>
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>{fmtDia(ent)}</Table.Td>
                  <Table.Td ta="right">
                    {simular
                      ? <CampoNumero valor={x.planejado} largura={90} onConfirmar={(v) => v && edicao.alterarEtapa(x.etapaId, { tiragem: v })} />
                      : nf(x.planejado)}
                  </Table.Td>
                  <Table.Td ta="right">
                    {editavel && x.status !== 'CONCLUIDA'
                      ? <CampoNumero valor={x.velocidadeOs} largura={80} placeholder={x.velocidadeUsada != null ? nf(x.velocidadeUsada) : m.velocidade != null ? nf(m.velocidade) : 'sem veloc.'}
                          onConfirmar={(v) => edicao.alterarEtapa(x.etapaId, { velocidade: v })} />
                      : x.velocidadeUsada != null
                        ? <Tooltip label={x.origemTempo === 'OS' ? 'Velocidade desta OS' : 'Velocidade padrão da máquina'}><Text span size="sm" fw={x.origemTempo === 'OS' ? 700 : undefined}>{nf(x.velocidadeUsada)}</Text></Tooltip>
                        : <Tooltip multiline w={260} label="Sem velocidade cadastrada para esta máquina/OS: o tempo previsto é o que veio no PDF da OP. Informe a velocidade para calcular pela tiragem."><Text span size="xs" c="dimmed">sem veloc.</Text></Tooltip>}
                  </Table.Td>
                  <Table.Td ta="right">
                    {editavel && x.status !== 'CONCLUIDA'
                      ? <CampoNumero valor={Math.round((x.setupMin / 60) * 100) / 100} largura={60} decimais={2}
                          onConfirmar={(v) => edicao.alterarEtapa(x.etapaId, { setupMin: Math.round((v ?? 0) * 60) })} />
                      : x.setupMin ? f1(x.setupMin / 60) : ''}
                  </Table.Td>
                  <Table.Td>
                    {nf(x.produzido)}
                    <Text size="xs" c="dimmed">{Math.round(x.progresso)}% · faltam {nf(Math.max(0, x.planejado - x.produzido))}</Text>
                  </Table.Td>
                  <Table.Td ta="right">{x.fimPrevisto ? f1(x.horasRestantes) : ''}</Table.Td>
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>{x.inicioPrevisto && <>{fmtDataHora(x.inicioPrevisto)}<br /><b>{fmtDataHora(x.fimPrevisto)}</b></>}</Table.Td>
                  <Table.Td>
                    {situacao}
                    {x.aguardando && (
                      <Tooltip label={`Começa quando a etapa anterior desta OS termina na ${x.aguardando}. Para adiantar, reordene a fila daquela máquina.`}>
                        <Text size="xs" c="orange">⏳ aguarda {x.aguardando}</Text>
                      </Tooltip>
                    )}
                    {x.ultrapassada && (
                      <Tooltip label="Era a próxima da fila, mas ainda espera a etapa anterior. A máquina adiantou a seguinte para não ficar parada.">
                        <Text size="xs" c="dimmed">↷ máquina adiantou a seguinte</Text>
                      </Tooltip>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4}>
                      {x.etapaAnterior.length === 0 && <Text span size="xs" c="dimmed">primeira etapa</Text>}
                      {x.etapaAnterior.map((a, k) => (
                        <Badge key={k} size="xs" variant="light" color={a.status === 'CONCLUIDA' ? 'green' : 'gray'} style={{ textTransform: 'none' }}>
                          {a.maquina.slice(0, 22)}: {nf(a.produzido)}/{nf(a.planejado)} ({Math.round(a.progresso)}%)
                          {a.status === 'CONCLUIDA' ? ' ✓' : a.fimPrevisto ? ` · fim ${new Date(a.fimPrevisto).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : ''}
                        </Badge>
                      ))}
                    </Group>
                    {fimAnt && x.inicioPrevisto && x.inicioPrevisto < fimAnt && (
                      <Text size="xs" c="red">começa antes do fim da etapa anterior ({fmtDataHora(fimAnt)})</Text>
                    )}
                  </Table.Td>
                </Table.Tr>
              )
            })}
            {!m.fila.length && <Table.Tr><Table.Td colSpan={12}><Text size="sm" c="dimmed">Fila vazia.</Text></Table.Td></Table.Tr>}
          </Table.Tbody>
        </Table>
      </ScrollArea>
    </Card>
  )
}

// ═══ 3. CONSULTA DE OP ════════════════════════════════════════════════════
interface ConsultaVG {
  op: { id: string; os: string; status: string; cliente: string | null; produto: string | null; quantidade: number; tiragem: number; entrega: string | null; produzido: number; aguardandoCartao: boolean }
  etapas: Array<{ id: string; sequencia: number; descricao: string; status: string; grupo: string | null; maquina: string | null; posicaoFila: string | null
    base: 'UNIDADE' | 'TIRAGEM'; planejado: number; produzido: number; perda: number; progresso: number; parcial?: boolean; terceiro?: 'NO_TERCEIRO' | 'AGUARDANDO_TERCEIRO' | null; inicio: string | null; fim: string | null; inicioReal: boolean; fimReal: boolean }>
  historico: Array<{ data: string; texto: string; usuario: string | null }>
}
const ROTULO_STATUS_OP: Record<string, string> = {
  RASCUNHO: 'rascunho', PLANEJADA: 'planejada', PROGRAMADA: 'programada', LIBERADA: 'liberada', EM_PRODUCAO: 'em produção', CONCLUIDA: 'concluída', CANCELADA: 'cancelada',
}
const ROTULO_STATUS_ETAPA: Record<string, string> = { PENDENTE: 'pendente', EM_ANDAMENTO: 'em andamento', PAUSADA: 'pausada', CONCLUIDA: 'concluída' }

function ConsultaOp({ dados, os, setOs }: { dados: DadosVG; os: string | null; setOs: (v: string | null) => void }) {
  const [texto, setTexto] = useState(os ?? '')
  const [res, setRes] = useState<ConsultaVG | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)

  const consultar = useCallback(async (alvo: string) => {
    if (!alvo.trim()) return
    setCarregando(true)
    try {
      const { data } = await api.get<ConsultaVG>(`/pcp/visao-geral-programacao/op/${encodeURIComponent(alvo.trim())}`)
      setRes(data); setErro(null)
    } catch (e: any) {
      setRes(null); setErro(e?.response?.data?.message || 'OS não encontrada')
    } finally { setCarregando(false) }
  }, [])

  // Reconsulta quando a OS muda (clique em outra aba) e a cada atualização geral dos dados.
  useEffect(() => { if (os) { setTexto(os); consultar(os) } }, [os, dados.geradoEm, consultar])

  const sugestoes = useMemo(() => dados.ops.filter((o) => o.aberta).slice(0, 600), [dados.ops])

  return (
    <Stack gap="md">
      <Group gap="sm">
        <TextInput placeholder="Nº da OS para consultar" value={texto} onChange={(e) => setTexto(e.currentTarget.value)} list="vg-ops"
          onKeyDown={(e) => { if (e.key === 'Enter') setOs(texto.trim() || null) }} w={260} />
        <datalist id="vg-ops">{sugestoes.map((o) => <option key={o.id} value={o.os}>{`${o.cliente ?? ''} — ${o.produto ?? ''}`}</option>)}</datalist>
        <Button onClick={() => setOs(texto.trim() || null)} loading={carregando}>Consultar</Button>
      </Group>
      {erro && <Text c="red" size="sm">{erro}</Text>}
      {res && (
        <>
          <Card withBorder p="sm">
            <Group gap="sm">
              <Text fw={700}>OP {res.op.os}</Text>
              <Badge color={res.op.status === 'CONCLUIDA' ? 'green' : res.op.status === 'CANCELADA' ? 'red' : 'blue'} variant="light">{ROTULO_STATUS_OP[res.op.status] ?? res.op.status}</Badge>
              {res.op.aguardandoCartao && <Badge color="yellow" variant="light">aguardando cartão</Badge>}
            </Group>
            <Text size="sm" mt={4}><b>{res.op.cliente}</b> — {res.op.produto}</Text>
            <Text size="xs" c="dimmed">
              Qtd {nf(res.op.quantidade)} · Tiragem {nf(res.op.tiragem)} · Entrega {fmtDia(diaEntrega(res.op.entrega))}{res.op.produzido > 0 ? ` · Produzido ${nf(res.op.produzido)}` : ''}
            </Text>
          </Card>
          <ScrollArea>
            <Table striped fz="sm" miw={1050}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Etapa</Table.Th><Table.Th>Máquina</Table.Th><Table.Th>Posição na fila</Table.Th><Table.Th>Feito / planejado</Table.Th>
                  <Table.Th>Início</Table.Th><Table.Th>Término</Table.Th><Table.Th>Situação</Table.Th><Table.Th>Entregue à próxima etapa</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {res.etapas.map((e, i) => {
                  const u = e.base === 'UNIDADE' ? 'unid.' : 'folhas'
                  const prox = res.etapas[i + 1]?.grupo?.toLowerCase() ?? 'expedição'
                  return (
                    <Table.Tr key={e.id}>
                      <Table.Td>{e.grupo}<Text size="xs" c="dimmed">{e.descricao}</Text></Table.Td>
                      <Table.Td>{e.maquina}</Table.Td>
                      <Table.Td>{e.status === 'CONCLUIDA' ? '✓' : e.posicaoFila ?? <Text span size="xs" c="dimmed">fora da fila</Text>}</Table.Td>
                      <Table.Td miw={170}>
                        {nf(e.produzido)} / {nf(e.planejado)} {u} <b>({Math.round(e.progresso)}%)</b>
                        {e.perda > 0 && <Text span size="xs" c="red"> · perda {nf(e.perda)}</Text>}
                        <Progress value={e.progresso} size={4} mt={2} color={e.parcial ? 'orange' : e.status === 'CONCLUIDA' ? 'green' : 'blue'} />
                      </Table.Td>
                      <Table.Td style={{ whiteSpace: 'nowrap' }}>{fmtDataHora(e.inicio)}{e.inicio && !e.inicioReal && <Text size="xs" c="dimmed">previsto</Text>}</Table.Td>
                      <Table.Td style={{ whiteSpace: 'nowrap' }}>{fmtDataHora(e.fim)}{e.fim && !e.fimReal && <Text size="xs" c="dimmed">previsto</Text>}</Table.Td>
                      <Table.Td><Badge size="xs" variant="light" color={e.parcial ? 'orange' : e.status === 'CONCLUIDA' ? 'green' : e.status === 'EM_ANDAMENTO' ? 'orange' : e.status === 'PAUSADA' ? 'yellow' : 'gray'}>{e.parcial ? 'parcial' : (ROTULO_STATUS_ETAPA[e.status] ?? e.status)}</Badge>
                        {e.terceiro === 'NO_TERCEIRO' && <Badge size="xs" variant="light" color="violet" ml={4}>no terceiro</Badge>}
                        {e.terceiro === 'AGUARDANDO_TERCEIRO' && <Badge size="xs" variant="light" color="gray" ml={4}>previsão pausada</Badge>}</Table.Td>
                      <Table.Td>{e.produzido > 0 ? `${nf(e.produzido)} ${u} → ${prox}` : ''}</Table.Td>
                    </Table.Tr>
                  )
                })}
                {!res.etapas.length && <Table.Tr><Table.Td colSpan={8}><Text size="sm" c="dimmed">Esta OS não tem etapas.</Text></Table.Td></Table.Tr>}
              </Table.Tbody>
            </Table>
          </ScrollArea>
          <Card withBorder p="sm">
            <Text fw={600} mb={6}>Histórico</Text>
            <ScrollArea.Autosize mah={360}>
              <Stack gap={4}>
                {res.historico.map((h, i) => (
                  <Text key={i} size="xs">
                    <Text span c="dimmed">{new Date(h.data).toLocaleString('pt-BR')}</Text> — {h.texto}{h.usuario ? <Text span c="dimmed"> ({h.usuario})</Text> : null}
                  </Text>
                ))}
                {!res.historico.length && <Text size="xs" c="dimmed">Sem registros.</Text>}
              </Stack>
            </ScrollArea.Autosize>
          </Card>
        </>
      )}
    </Stack>
  )
}

// ═══ 4. CARGA DAS MÁQUINAS ════════════════════════════════════════════════
const CORES_OP = ['var(--mantine-color-blue-light)', 'var(--mantine-color-grape-light)', 'var(--mantine-color-teal-light)', 'var(--mantine-color-orange-light)']

/** Etapas da OS na ordem do processo (máquina, início → fim e situação). */
function ListaCascata({ os, cascata }: { os: string; cascata: CascataVG[] }) {
  return (
    <>
      <Text size="xs" fw={700} mb={6}>Cascata da OS {os}</Text>
      {!cascata.length && <Text size="xs" c="dimmed">Sem etapas para mostrar.</Text>}
      <Stack gap={4}>
        {cascata.map((c, k) => (
          <Box key={c.etapaId} pl={Math.min(k, 6) * 10}
            style={{ borderLeft: `3px solid ${c.atual ? 'var(--mantine-color-blue-6)' : c.status === 'CONCLUIDA' ? 'var(--mantine-color-green-6)' : 'var(--mantine-color-gray-4)'}` }}>
            <Group gap={6} wrap="nowrap">
              <Text size="xs" fw={c.atual ? 700 : 500} lineClamp={1} style={{ flex: 1 }}>{c.descricao}</Text>
              {c.terceiro === 'NO_TERCEIRO' && <Badge size="xs" color="violet" variant="light">no terceiro</Badge>}
              {c.terceiro === 'AGUARDANDO_TERCEIRO' && <Badge size="xs" color="gray" variant="light">previsão pausada</Badge>}
              {!c.terceiro && c.status === 'CONCLUIDA' && <Badge size="xs" color="green" variant="light">concluída</Badge>}
              {!c.terceiro && c.status === 'EM_ANDAMENTO' && <Badge size="xs" color="orange" variant="light">produzindo</Badge>}
            </Group>
            <Text size="xs" c="dimmed">
              {c.maquina ?? 'sem máquina'}{c.inicio ? ` · ${fmtDataHora(c.inicio)}` : ''}{c.fim ? ` → ${fmtDataHora(c.fim)}` : c.terceiro ? ' · sem previsão' : ''}
            </Text>
          </Box>
        ))}
      </Stack>
    </>
  )
}

function CargaMaquinas({ dados }: { dados: DadosVG }) {
  // Modo cascata: clicar numa OS destaca todas as etapas dela na grade e apaga as demais.
  const [osFoco, setOsFoco] = useState<string | null>(null)
  const cascataPorOs = useMemo(() => {
    const mapa = new Map<string, CascataVG[]>()
    for (const m of dados.maquinas) for (const x of m.fila) {
      if (x.cascata?.length && (mapa.get(x.os)?.length ?? 0) < x.cascata.length) mapa.set(x.os, x.cascata)
    }
    return mapa
  }, [dados.maquinas])
  const dias = dados.dias
  const ultimoDia = dias[dias.length - 1]
  const grupos = gruposOrdenados(dados.maquinas)
  const maquinas = grupos.flatMap((g) => dados.maquinas.filter((m) => m.grupo === g && m.fila.length > 0).sort((a, b) => a.posicao - b.posicao))
  const opPorOs = useMemo(() => new Map(dados.ops.map((o) => [o.os, o])), [dados.ops])
  const rotuloDia = (k: string) => { const [a, m, d] = k.split('-').map(Number); return new Date(a, m - 1, d) }
  const opFoco = osFoco ? opPorOs.get(osFoco) : undefined

  // Setas da cascata: liga o FIM de cada etapa da OS ao INÍCIO da próxima, na ordem do processo.
  const gradeRef = useRef<HTMLDivElement>(null)
  const [setas, setSetas] = useState<{ w: number; h: number; caminhos: string[] }>({ w: 0, h: 0, caminhos: [] })
  useLayoutEffect(() => {
    const grade = gradeRef.current
    if (!grade || !osFoco) { setSetas({ w: 0, h: 0, caminhos: [] }); return }
    const medir = () => {
      const base = grade.getBoundingClientRect()
      const els = Array.from(grade.querySelectorAll<HTMLElement>('[data-cascata-etapa]'))
      const porEtapa = new Map<string, HTMLElement[]>()
      for (const el of els) {
        const id = el.dataset.cascataEtapa!
        porEtapa.set(id, [...(porEtapa.get(id) ?? []), el])
      }
      const ordem = (cascataPorOs.get(osFoco) ?? []).map((c) => c.etapaId).filter((id) => porEtapa.has(id))
      const caminhos: string[] = []
      for (let i = 0; i + 1 < ordem.length; i++) {
        const deEls = porEtapa.get(ordem[i])!
        const paraEls = porEtapa.get(ordem[i + 1])!
        const de = (deEls.find((e) => e.dataset.cascataFim === '1') ?? deEls[deEls.length - 1]).getBoundingClientRect()
        const para = (paraEls.find((e) => e.dataset.cascataInicio === '1') ?? paraEls[0]).getBoundingClientRect()
        const x1 = de.right - base.left, y1 = de.top + de.height / 2 - base.top
        const x2 = para.left - base.left - 2, y2 = para.top + para.height / 2 - base.top
        const dx = Math.max(40, Math.abs(x2 - x1) / 2)
        caminhos.push(`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`)
      }
      setSetas({ w: grade.scrollWidth, h: grade.scrollHeight, caminhos })
    }
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [osFoco, dados, cascataPorOs])

  return (
    <Stack gap="sm">
      <Group justify="space-between" className="no-print">
        <Text size="xs" c="dimmed">
          Horas programadas por dia ÷ capacidade da máquina (turno): <Badge size="xs" color="green" variant="light">abaixo de 70%</Badge>{' '}
          <Badge size="xs" color="yellow" variant="light">70–99%</Badge> <Badge size="xs" color="red" variant="light">dia cheio</Badge>
          {' '}· cada faixa é uma OP na ordem da fila: ▶ começa no dia, ■ termina no dia · dias sem turno ficam hachurados.
        </Text>
        <Button size="xs" variant="default" leftSection={<IconPrinter size={14} />} onClick={() => window.print()}>Imprimir carga das máquinas</Button>
      </Group>
      {osFoco ? (
        <Group gap="xs" className="no-print" wrap="nowrap">
          <Badge color="blue" variant="filled">Cascata da OS {osFoco}</Badge>
          {opFoco && <Text size="xs" c="dimmed" lineClamp={1}>{opFoco.cliente ?? ''}{opFoco.produto ? ` — ${opFoco.produto}` : ''}</Text>}
          <Button size="compact-xs" variant="default" onClick={() => setOsFoco(null)}>Limpar cascata</Button>
        </Group>
      ) : (
        <Text size="xs" c="dimmed" className="no-print">Modo cascata: clique numa OS da grade para ligar as etapas dela com setas, na ordem do processo.</Text>
      )}
      <Text fw={600} size="sm">Carga das máquinas — próximas duas semanas <Text span size="xs" c="dimmed">({fmtDm(diaLocal(rotuloDia(dias[0]).toISOString())!)} a {fmtDm(diaLocal(rotuloDia(ultimoDia).toISOString())!)} · dados de {new Date(dados.geradoEm).toLocaleString('pt-BR')})</Text></Text>
      <ScrollArea>
        <Box ref={gradeRef} style={{ position: 'relative', minWidth: 1600 }}>
        <Table withTableBorder withColumnBorders fz="xs" miw={1600} style={{ tableLayout: 'fixed' }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={170}>Máquina</Table.Th>
              <Table.Th w={40}>OS</Table.Th>
              {dias.map((k, i) => {
                const d = rotuloDia(k)
                return (
                  <Table.Th key={k} ta="center" style={{ background: i === 0 ? 'var(--mantine-color-blue-light)' : undefined }}>
                    {d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}<br />{d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                  </Table.Th>
                )
              })}
              <Table.Th w={60}>Depois</Table.Th>
              <Table.Th w={70}>Fila total</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {maquinas.map((m, idx) => {
              const porDia = new Map<string, { horas: number; ops: Array<{ os: string; etapaId: string; horas: number; cor: number; inicio: boolean; fim: boolean }> }>()
              let depois = 0
              m.fila.forEach((x, ix) => {
                if (!x.segmentos.length) return
                const primeiro = x.segmentos[0].dia
                const ultimo = x.segmentos[x.segmentos.length - 1].dia
                for (const s of x.segmentos) {
                  if (s.dia > ultimoDia) { depois += s.horas; continue }
                  const c = porDia.get(s.dia) ?? { horas: 0, ops: [] }
                  c.horas += s.horas
                  c.ops.push({ os: x.os, etapaId: x.etapaId, horas: s.horas, cor: ix % 4, inicio: s.dia === primeiro, fim: s.dia === ultimo })
                  porDia.set(s.dia, c)
                }
              })
              const total = m.fila.reduce((t, x) => t + x.horasRestantes, 0)
              const novoGrupo = idx === 0 || maquinas[idx - 1].grupo !== m.grupo
              return (
                <Fragment key={m.id}>
                  {novoGrupo && (
                    <Table.Tr><Table.Td colSpan={dias.length + 4} style={{ background: 'var(--mantine-color-default)' }}><b>{m.grupo}</b></Table.Td></Table.Tr>
                  )}
                  <Table.Tr>
                    <Table.Td>{m.nome}</Table.Td>
                    <Table.Td ta="right">{m.fila.length}</Table.Td>
                    {dias.map((k, i) => {
                      const cap = m.capacidade[i]?.horas ?? 0
                      if (cap <= 0) {
                        return <Table.Td key={k} style={{ background: 'repeating-linear-gradient(45deg, transparent, transparent 4px, var(--mantine-color-default-border) 4px, var(--mantine-color-default-border) 5px)' }} />
                      }
                      const c = porDia.get(k)
                      if (!c) return <Table.Td key={k} />
                      const r = c.horas / cap
                      return (
                        <Table.Td key={k} style={{ verticalAlign: 'top' }}>
                          <Badge size="xs" color={r >= 0.99 ? 'red' : r >= 0.7 ? 'yellow' : 'green'} variant="light" mb={2}>{f1(c.horas)}h</Badge>
                          {c.ops.map((o, j) => {
                            const op = opPorOs.get(o.os)
                            const focada = osFoco === o.os
                            return (
                              <Tooltip key={j} label={`OP ${o.os}${op ? ` · ${op.cliente ?? ''} — ${op.produto ?? ''}` : ''} · clique para ver a cascata`} withinPortal>
                                <Box px={3} mb={1} onClick={() => setOsFoco(focada ? null : o.os)}
                                  data-cascata-etapa={focada ? o.etapaId : undefined}
                                  data-cascata-inicio={focada && o.inicio ? '1' : undefined}
                                  data-cascata-fim={focada && o.fim ? '1' : undefined}
                                  style={{
                                    background: CORES_OP[o.cor], borderRadius: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer',
                                    opacity: osFoco && !focada ? 0.25 : 1,
                                    outline: focada ? '2px solid var(--mantine-color-blue-6)' : undefined,
                                  }}>
                                  {o.inicio ? '▶ ' : ''}<b>{o.os}</b> {o.horas < 0.05 ? '<0,1' : f1(o.horas)}h{o.fim ? ' ■' : ''}
                                </Box>
                              </Tooltip>
                            )
                          })}
                        </Table.Td>
                      )
                    })}
                    <Table.Td ta="right">{depois ? `${f1(depois)}h` : ''}</Table.Td>
                    <Table.Td ta="right">{total ? `${f1(total)}h` : <Text span size="xs" c="dimmed">sem previsão</Text>}</Table.Td>
                  </Table.Tr>
                </Fragment>
              )
            })}
            {!maquinas.length && <Table.Tr><Table.Td colSpan={dias.length + 4}><Text size="sm" c="dimmed">Nenhuma máquina com OS na fila.</Text></Table.Td></Table.Tr>}
          </Table.Tbody>
        </Table>
        {osFoco && setas.caminhos.length > 0 && (
          <svg width={setas.w} height={setas.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', overflow: 'visible' }}>
            <defs>
              <marker id="seta-cascata" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--mantine-color-gray-5)" />
              </marker>
            </defs>
            {setas.caminhos.map((d, i) => (
              <path key={i} d={d} fill="none" stroke="var(--mantine-color-gray-5)" strokeWidth={1.6} markerEnd="url(#seta-cascata)" />
            ))}
          </svg>
        )}
        </Box>
      </ScrollArea>
      <style>{`@media print { .no-print, nav, aside, header { display: none !important; } }`}</style>
    </Stack>
  )
}
