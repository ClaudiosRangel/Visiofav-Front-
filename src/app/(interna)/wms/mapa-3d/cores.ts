/**
 * Classificação visual FEFO / FIFO / ocupação (funções PURAS).
 * FEFO = primeiro a vencer, primeiro a sair (por validade).
 * FIFO = primeiro a entrar, primeiro a sair (por idade do saldo no endereço).
 */
import type { EnderecoDTO, SaldoDTO, ModoCor } from './tipos'

export interface FaixaCor { id: string; rotulo: string; cor: string }

export const FAIXAS_FEFO: FaixaCor[] = [
  { id: 'vencido', rotulo: 'Vencido', cor: '#dc2626' },
  { id: 'critico', rotulo: 'Vence em até 30 dias', cor: '#f97316' },
  { id: 'atencao', rotulo: 'Vence em 31 a 90 dias', cor: '#eab308' },
  { id: 'ok', rotulo: 'Acima de 90 dias', cor: '#22c55e' },
  { id: 'sem', rotulo: 'Sem validade', cor: '#64748b' },
]

export function faixaFefo(dias: number | null): FaixaCor {
  if (dias == null) return FAIXAS_FEFO[4]
  if (dias < 0) return FAIXAS_FEFO[0]
  if (dias <= 30) return FAIXAS_FEFO[1]
  if (dias <= 90) return FAIXAS_FEFO[2]
  return FAIXAS_FEFO[3]
}

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
export function misturar(a: string, b: string, t: number): string {
  const x = hex(a), y = hex(b)
  const m = x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, t))))
  return `#${m.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export const COR_FIFO_NOVO = '#22c55e'
export const COR_FIFO_ANTIGO = '#ef4444'
export const COR_FIFO_UNICO = '#38bdf8'

/** Faixa de idade por produto, para o gradiente FIFO (mais antigo = sai primeiro). */
export function faixasIdadePorProduto(enderecos: EnderecoDTO[]): Map<string, { min: number; max: number }> {
  const m = new Map<string, { min: number; max: number }>()
  for (const e of enderecos) {
    for (const s of e.saldos) {
      const a = m.get(s.produtoId)
      if (!a) m.set(s.produtoId, { min: s.idadeDias, max: s.idadeDias })
      else { a.min = Math.min(a.min, s.idadeDias); a.max = Math.max(a.max, s.idadeDias) }
    }
  }
  return m
}

export function corFifo(s: SaldoDTO, faixas: Map<string, { min: number; max: number }>): string {
  const f = faixas.get(s.produtoId)
  if (!f || f.max === f.min) return COR_FIFO_UNICO
  return misturar(COR_FIFO_NOVO, COR_FIFO_ANTIGO, (s.idadeDias - f.min) / (f.max - f.min))
}

export function corProduto(produtoId: string): string {
  let h = 0
  for (let i = 0; i < produtoId.length; i++) h = (h * 31 + produtoId.charCodeAt(i)) >>> 0
  return `hsl(${h % 360} 70% 55%)`
}

export function hslParaHex(hsl: string): string {
  const m = hsl.match(/hsl\((\d+) (\d+)% (\d+)%\)/)
  if (!m) return hsl
  const h = +m[1], s = +m[2] / 100, l = +m[3] / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return `#${[f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`
}

export const COR_OCUPACAO = { livre: '#22c55e', parcial: '#f59e0b', cheio: '#3b82f6', bloqueado: '#6b7280', quarentena: '#a855f7' }

export function corOcupacao(e: EnderecoDTO, s: SaldoDTO): string {
  if (e.bloqueado || s.bloqueado) return COR_OCUPACAO.bloqueado
  if (e.quarentena) return COR_OCUPACAO.quarentena
  const c = s.composicao
  if (c.caixasPorPalete && c.caixasTotal >= c.caixasPorPalete) return COR_OCUPACAO.cheio
  return COR_OCUPACAO.parcial
}

export function corDoSaldo(
  modo: ModoCor,
  e: EnderecoDTO,
  s: SaldoDTO,
  faixas: Map<string, { min: number; max: number }>,
): string {
  switch (modo) {
    case 'FEFO': return faixaFefo(s.diasParaVencer).cor
    case 'FIFO': return corFifo(s, faixas)
    case 'PRODUTO': return hslParaHex(corProduto(s.produtoId))
    default: return corOcupacao(e, s)
  }
}
