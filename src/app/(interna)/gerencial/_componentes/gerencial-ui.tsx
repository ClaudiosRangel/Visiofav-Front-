'use client'

/**
 * Componentes compartilhados do módulo Gerencial (spec gerencial-executivo).
 * Cabeçalho com a logo da empresa (mesma do Portal do Representante), seletor de período,
 * cartão de indicador com semáforo, exportação PDF/CSV e guarda de tela.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import {
  Badge, Box, Button, Card, Center, Group, Loader, Paper, SegmentedControl, Stack, Text, ThemeIcon, Title,
  useComputedColorScheme,
} from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { IconArrowDownRight, IconArrowUpRight, IconDownload, IconFileTypePdf, IconMinus } from '@tabler/icons-react'
import { useEmpresa } from '@/providers/EmpresaProvider'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import LogoEmpresa from '@/components/comercial/LogoEmpresa'
import { api } from '@/lib/api'
import { getAuthToken } from '@/lib/authStorage'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333/api'

export type TelaGerencial =
  | 'executiva' | 'comercial' | 'rentabilidade' | 'producao-orcado' | 'producao' | 'financeiro' | 'alertas' | 'metas'

export type Semaforo = 'verde' | 'ambar' | 'vermelho' | 'neutro'

export const COR_SEMAFORO: Record<Semaforo, string> = {
  verde: 'teal',
  ambar: 'yellow',
  vermelho: 'red',
  neutro: 'gray',
}

export const ROTULO_SEMAFORO: Record<Semaforo, string> = {
  verde: 'Dentro da meta',
  ambar: 'Atenção',
  vermelho: 'Fora da meta',
  neutro: 'Sem meta',
}

export type GravidadeAlerta = 'alta' | 'media' | 'baixa'
export const COR_GRAVIDADE: Record<GravidadeAlerta, string> = { alta: 'red', media: 'yellow', baixa: 'blue' }
export const ROTULO_GRAVIDADE: Record<GravidadeAlerta, string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' }

/** Paleta dos gráficos (legível em tema claro e escuro). */
export const CORES_GRAFICO = ['#0D9488', '#2563EB', '#F59E0B', '#DC2626', '#7C3AED', '#16A34A', '#DB2777', '#0891B2', '#65A30D', '#EA580C']

/**
 * Adapta um formatter tipado (valor numérico, nome texto) à assinatura genérica do Tooltip do recharts 3.
 */
export function tt<R>(fn: (v: number, n: string, item: { payload: Record<string, unknown> }) => R) {
  return ((v: unknown, n: unknown, item: unknown) =>
    fn(Number(v), String(n ?? ''), (item ?? { payload: {} }) as { payload: Record<string, unknown> })) as never
}

// ── Formatação ───────────────────────────────────────────────────────────
export function brl(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
export function brlCurto(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const abs = Math.abs(v)
  if (abs >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`
  if (abs >= 10_000) return `R$ ${(v / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  return brl(v)
}
export function perc(v: number | null | undefined, casas = 1): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 })}%`
}
export function num(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}
export function dataBr(iso: string | null | undefined): string {
  if (!iso) return '—'
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

// ── Período ──────────────────────────────────────────────────────────────
export interface PeriodoSel {
  inicio: string
  fim: string
}

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function periodoAtalho(atalho: string, hoje = new Date()): PeriodoSel {
  const y = hoje.getFullYear()
  const m = hoje.getMonth()
  switch (atalho) {
    case 'mes-anterior':
      return { inicio: iso(new Date(y, m - 1, 1)), fim: iso(new Date(y, m, 0)) }
    case 'trimestre': {
      const t = Math.floor(m / 3) * 3
      return { inicio: iso(new Date(y, t, 1)), fim: iso(new Date(y, t + 3, 0)) }
    }
    case 'ano':
      return { inicio: iso(new Date(y, 0, 1)), fim: iso(new Date(y, 11, 31)) }
    case 'mes':
    default:
      return { inicio: iso(new Date(y, m, 1)), fim: iso(new Date(y, m + 1, 0)) }
  }
}

const CHAVE_PERIODO = 'vizor-gerencial-periodo'

/** Período compartilhado entre as telas do Gerencial (guardado na aba). */
export function usePeriodoGerencial() {
  const [atalho, setAtalho] = useState<string>('mes')
  const [periodo, setPeriodo] = useState<PeriodoSel>(() => periodoAtalho('mes'))

  useEffect(() => {
    try {
      const salvo = sessionStorage.getItem(CHAVE_PERIODO)
      if (salvo) {
        const p = JSON.parse(salvo) as { atalho: string; periodo: PeriodoSel }
        if (p?.periodo?.inicio && p?.periodo?.fim) {
          setAtalho(p.atalho)
          setPeriodo(p.periodo)
        }
      }
    } catch { /* ignora */ }
  }, [])

  function aplicar(novoAtalho: string, novo: PeriodoSel) {
    setAtalho(novoAtalho)
    setPeriodo(novo)
    try { sessionStorage.setItem(CHAVE_PERIODO, JSON.stringify({ atalho: novoAtalho, periodo: novo })) } catch { /* ignora */ }
  }

  return { atalho, periodo, aplicar }
}

export function SeletorPeriodo({ atalho, periodo, aplicar }: ReturnType<typeof usePeriodoGerencial>) {
  const valor: [Date | null, Date | null] = [
    new Date(`${periodo.inicio}T12:00:00`),
    new Date(`${periodo.fim}T12:00:00`),
  ]
  return (
    <Group gap="xs" wrap="wrap">
      <SegmentedControl
        size="xs"
        value={atalho}
        onChange={(v) => { if (v !== 'livre') aplicar(v, periodoAtalho(v)) }}
        data={[
          { value: 'mes', label: 'Mês atual' },
          { value: 'mes-anterior', label: 'Mês anterior' },
          { value: 'trimestre', label: 'Trimestre' },
          { value: 'ano', label: 'Ano' },
          { value: 'livre', label: 'Intervalo' },
        ]}
      />
      <DatePickerInput
        type="range"
        size="xs"
        w={230}
        valueFormat="DD/MM/YYYY"
        value={valor}
        onChange={(v) => {
          const [a, b] = v as [Date | null, Date | null]
          if (a && b) aplicar('livre', { inicio: iso(a), fim: iso(b) })
        }}
        aria-label="Intervalo de datas"
      />
    </Group>
  )
}

// ── Exportação ───────────────────────────────────────────────────────────
export function abrirPdfGerencial(tela: TelaGerencial, periodo: PeriodoSel) {
  const qs = new URLSearchParams({ inicio: periodo.inicio, fim: periodo.fim, token: getAuthToken() || '' })
  window.open(`${API_BASE}/gerencial/pdf/${tela}?${qs.toString()}`, '_blank')
}

function celulaCsv(v: unknown): string {
  const s = v == null ? '' : String(v)
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Baixa CSV (separador ";", BOM para o Excel abrir acentos). */
export function baixarCsv(nomeArquivo: string, colunas: string[], linhas: Array<Array<unknown>>) {
  const conteudo = [colunas, ...linhas].map((l) => l.map(celulaCsv).join(';')).join('\r\n')
  const blob = new Blob(['\uFEFF' + conteudo], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomeArquivo.endsWith('.csv') ? nomeArquivo : `${nomeArquivo}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

// ── Acesso ───────────────────────────────────────────────────────────────
interface AcessoGerencial {
  telas: TelaGerencial[]
  admin: boolean
}

let cacheAcesso: Promise<AcessoGerencial> | null = null

export function carregarAcessoGerencial(forcar = false): Promise<AcessoGerencial> {
  if (!cacheAcesso || forcar) {
    cacheAcesso = api
      .get('/gerencial/permissoes/minhas')
      .then((r) => ({ telas: (r.data?.telas ?? []) as TelaGerencial[], admin: !!r.data?.admin }))
      .catch(() => {
        cacheAcesso = null
        return { telas: [], admin: false }
      })
  }
  return cacheAcesso
}

const ROTA_DA_TELA: Record<TelaGerencial, string> = {
  executiva: '/gerencial',
  comercial: '/gerencial/comercial',
  rentabilidade: '/gerencial/rentabilidade',
  'producao-orcado': '/gerencial/producao-orcado',
  producao: '/gerencial/producao',
  financeiro: '/gerencial/financeiro',
  alertas: '/gerencial/alertas',
  metas: '/gerencial/metas',
}

export function rotaDaTela(t: TelaGerencial): string {
  return ROTA_DA_TELA[t]
}

/** Exige o módulo GERENCIAL e a tela. Sem a tela, leva para a primeira tela liberada. */
export function useAcessoTela(tela: TelaGerencial | 'permissoes') {
  useModuloGuard('GERENCIAL')
  const router = useRouter()
  const [estado, setEstado] = useState<'carregando' | 'liberado' | 'negado'>('carregando')
  const [admin, setAdmin] = useState(false)

  useEffect(() => {
    let vivo = true
    carregarAcessoGerencial().then((a) => {
      if (!vivo) return
      setAdmin(a.admin)
      const ok = tela === 'permissoes' ? a.admin : a.telas.includes(tela)
      if (ok) {
        setEstado('liberado')
        return
      }
      setEstado('negado')
      const primeira = a.telas.find((t) => t !== 'metas')
      if (primeira && primeira !== tela) router.replace(rotaDaTela(primeira))
    })
    return () => { vivo = false }
  }, [tela, router])

  return { estado, admin }
}

// ── Layout ───────────────────────────────────────────────────────────────
interface CabecalhoProps {
  titulo: string
  subtitulo?: string
  periodoCtl?: ReturnType<typeof usePeriodoGerencial>
  tela?: TelaGerencial
  aoExportarCsv?: () => void
  acoes?: ReactNode
}

export function GerencialCabecalho({ titulo, subtitulo, periodoCtl, tela, aoExportarCsv, acoes }: CabecalhoProps) {
  const { empresa } = useEmpresa()
  const esquema = useComputedColorScheme('light')
  const nome = empresa?.nomeFantasia || empresa?.razaoSocial || ''
  return (
    <Paper withBorder radius="md" p="md" mb="md">
      <Group justify="space-between" align="center" wrap="wrap" gap="md">
        <Group gap="md" wrap="nowrap">
          <Box style={{ minWidth: 60 }}>
            <LogoEmpresa cnpj={empresa?.cnpj} nome={nome} variante={esquema === 'dark' ? 'claro' : 'normal'} altura={46} />
          </Box>
          <Box style={{ borderLeft: '1px solid var(--mantine-color-default-border)', paddingLeft: 16 }}>
            <Text size="xs" c="dimmed" tt="uppercase" fw={700} lts={0.5}>Gerencial</Text>
            <Title order={3} lh={1.2}>{titulo}</Title>
            {subtitulo && <Text size="sm" c="dimmed">{subtitulo}</Text>}
          </Box>
        </Group>
        <Group gap="xs" wrap="wrap">
          {periodoCtl && <SeletorPeriodo {...periodoCtl} />}
          {acoes}
          {aoExportarCsv && (
            <Button size="xs" variant="default" leftSection={<IconDownload size={14} />} onClick={aoExportarCsv}>CSV</Button>
          )}
          {tela && periodoCtl && (
            <Button size="xs" variant="light" leftSection={<IconFileTypePdf size={14} />} onClick={() => abrirPdfGerencial(tela, periodoCtl.periodo)}>PDF</Button>
          )}
        </Group>
      </Group>
    </Paper>
  )
}

export function Carregando() {
  return <Center py={80}><Loader /></Center>
}

export function SemAcesso() {
  return (
    <Center py={80}>
      <Stack align="center" gap={4}>
        <Text fw={600}>Você não tem acesso a esta tela do Gerencial.</Text>
        <Text size="sm" c="dimmed">Peça ao administrador para liberar em Gerencial → Permissões.</Text>
      </Stack>
    </Center>
  )
}

export function ErroCarga({ mensagem, aoTentar }: { mensagem: string; aoTentar: () => void }) {
  return (
    <Center py={60}>
      <Stack align="center" gap="xs">
        <Text c="red" fw={600}>{mensagem}</Text>
        <Button size="xs" variant="light" onClick={aoTentar}>Tentar de novo</Button>
      </Stack>
    </Center>
  )
}

// ── Cartão de indicador ──────────────────────────────────────────────────
interface IndicadorProps {
  rotulo: string
  valor: string
  semaforo?: Semaforo
  variacaoPerc?: number | null
  /** true quando subir é ruim (inadimplência, atraso). */
  inverso?: boolean
  detalhe?: string | null
  meta?: string | null
  icone?: ReactNode
}

export function CartaoIndicador({ rotulo, valor, semaforo = 'neutro', variacaoPerc, inverso, detalhe, meta, icone }: IndicadorProps) {
  const cor = COR_SEMAFORO[semaforo]
  const temVar = variacaoPerc != null && Number.isFinite(variacaoPerc)
  const subiu = temVar && (variacaoPerc as number) > 0
  const caiu = temVar && (variacaoPerc as number) < 0
  const bom = inverso ? caiu : subiu
  const ruim = inverso ? subiu : caiu
  return (
    <Card withBorder radius="md" padding="md" style={{ borderTop: `4px solid var(--mantine-color-${cor}-6)` }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
        <Text size="xs" c="dimmed" fw={600} tt="uppercase" lts={0.3}>{rotulo}</Text>
        {icone ?? (
          <Badge size="xs" variant="light" color={cor} title={ROTULO_SEMAFORO[semaforo]}>{ROTULO_SEMAFORO[semaforo]}</Badge>
        )}
      </Group>
      <Text fw={800} fz={26} mt={6} lh={1.1}>{valor}</Text>
      <Group gap={6} mt={6} wrap="wrap">
        {temVar ? (
          <Group gap={2} wrap="nowrap">
            <ThemeIcon size={18} radius="xl" variant="light" color={bom ? 'teal' : ruim ? 'red' : 'gray'}>
              {subiu ? <IconArrowUpRight size={12} /> : caiu ? <IconArrowDownRight size={12} /> : <IconMinus size={12} />}
            </ThemeIcon>
            <Text size="xs" c={bom ? 'teal' : ruim ? 'red' : 'dimmed'} fw={600}>
              {perc(Math.abs(variacaoPerc as number))}
            </Text>
            <Text size="xs" c="dimmed">vs. período anterior</Text>
          </Group>
        ) : null}
        {meta && <Text size="xs" c="dimmed">Meta: {meta}</Text>}
      </Group>
      {detalhe && <Text size="xs" c="dimmed" mt={4}>{detalhe}</Text>}
    </Card>
  )
}

export function CartaoSecao({ titulo, descricao, children, extra, h }: { titulo: string; descricao?: string; children: ReactNode; extra?: ReactNode; h?: number }) {
  return (
    <Card withBorder radius="md" padding="md" h={h}>
      <Group justify="space-between" mb="sm" wrap="nowrap" align="flex-start">
        <Box>
          <Text fw={700}>{titulo}</Text>
          {descricao && <Text size="xs" c="dimmed">{descricao}</Text>}
        </Box>
        {extra}
      </Group>
      {children}
    </Card>
  )
}

export function Vazio({ texto = 'Sem dados no período.' }: { texto?: string }) {
  return <Text c="dimmed" ta="center" py="lg" size="sm">{texto}</Text>
}

/** Hook genérico de carga com período. */
export function useDadosGerencial<T>(rota: string, periodo: PeriodoSel | null, habilitado: boolean) {
  const [dados, setDados] = useState<T | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [versao, setVersao] = useState(0)
  const params = useMemo(() => (periodo ? { inicio: periodo.inicio, fim: periodo.fim } : {}), [periodo])

  useEffect(() => {
    if (!habilitado) return
    let vivo = true
    setCarregando(true)
    setErro(null)
    api
      .get<T>(rota, { params })
      .then((r) => { if (vivo) setDados(r.data) })
      .catch((e) => { if (vivo) setErro(e?.response?.data?.message || 'Não foi possível carregar os dados.') })
      .finally(() => { if (vivo) setCarregando(false) })
    return () => { vivo = false }
  }, [rota, params, habilitado, versao])

  return { dados, carregando, erro, recarregar: () => setVersao((v) => v + 1) }
}
