/**
 * Cenário fiscal da natureza de operação — dados e funções puras da tela.
 * A regra é sempre calculada no servidor; aqui só montagem do formulário e do corpo enviado.
 */
import type { ExcecaoFiscalNatureza, NaturezaOperacao } from '@/data/hooks/fiscal/useCadastrosFiscais'

export const PERFIS = [
  { value: 'CONTRIBUINTE', label: 'Contribuinte do ICMS' },
  { value: 'ISENTO', label: 'Isento de IE' },
  { value: 'NAO_CONTRIBUINTE', label: 'Não contribuinte' },
  { value: 'SIMPLES', label: 'Optante do Simples' },
  { value: 'SUFRAMA', label: 'Suframa' },
  { value: 'EXTERIOR', label: 'Exterior' },
]

export const FINALIDADES = [
  { value: '1', label: 'Normal' },
  { value: '2', label: 'Complementar' },
  { value: '3', label: 'Ajuste' },
  { value: '4', label: 'Devolução' },
]

export const CST_ICMS = [
  { value: '00', label: '00 - Tributada integralmente' },
  { value: '10', label: '10 - Tributada com ST' },
  { value: '20', label: '20 - Com redução de base' },
  { value: '30', label: '30 - Isenta/não tributada com ST' },
  { value: '40', label: '40 - Isenta' },
  { value: '41', label: '41 - Não tributada' },
  { value: '50', label: '50 - Suspensão' },
  { value: '51', label: '51 - Diferimento' },
  { value: '60', label: '60 - ST cobrada anteriormente' },
  { value: '70', label: '70 - Redução de base com ST' },
  { value: '90', label: '90 - Outras' },
]
export const CSOSN = [
  { value: '101', label: '101 - Com permissão de crédito' },
  { value: '102', label: '102 - Sem permissão de crédito' },
  { value: '103', label: '103 - Isenção para faixa de receita' },
  { value: '201', label: '201 - Com crédito e ST' },
  { value: '202', label: '202 - Sem crédito e com ST' },
  { value: '300', label: '300 - Imune' },
  { value: '400', label: '400 - Não tributada' },
  { value: '500', label: '500 - ST cobrada anteriormente' },
  { value: '900', label: '900 - Outros' },
]
export const CST_IPI_SAIDA = [
  { value: '50', label: '50 - Saída tributada' },
  { value: '51', label: '51 - Tributada com alíquota zero' },
  { value: '52', label: '52 - Isenta' },
  { value: '53', label: '53 - Não tributada' },
  { value: '54', label: '54 - Imune' },
  { value: '55', label: '55 - Com suspensão' },
  { value: '99', label: '99 - Outras saídas' },
]
export const CST_PIS_COFINS = [
  { value: '01', label: '01 - Alíquota básica' },
  { value: '02', label: '02 - Alíquota diferenciada' },
  { value: '04', label: '04 - Monofásica (revenda a zero)' },
  { value: '06', label: '06 - Alíquota zero' },
  { value: '07', label: '07 - Isenta' },
  { value: '08', label: '08 - Sem incidência' },
  { value: '09', label: '09 - Suspensão' },
  { value: '49', label: '49 - Outras saídas' },
  { value: '99', label: '99 - Outras operações' },
]

export interface FormCenario {
  usaCenarioFiscal: boolean
  finalidade: string
  cfopInterno: string
  cfopInterestadual: string
  cfopExterior: string
  icmsCst: string | null
  icmsCsosn: string | null
  icmsAliquotaInterna: number | string
  icmsReducao: number | string
  fcpAliquota: number | string
  ipiCst: string | null
  ipiEnquadramento: string
  pisCst: string | null
  pisAliquota: number | string
  cofinsCst: string | null
  cofinsAliquota: number | string
  cBenef: string
  cstIbsCbs: string
  cClassTrib: string
  mensagemNfe: string
  devolucao: boolean
  exportacao: boolean
  movimentaEstoque: boolean
  geraFinanceiro: boolean
  referenciaNota: boolean
}

const txt = (v: unknown) => (v == null ? '' : String(v))
const numOuVazio = (v: unknown): number | string => (v == null || v === '' ? '' : Number(v))

export function formDaNatureza(n: Partial<NaturezaOperacao> | null): FormCenario {
  return {
    usaCenarioFiscal: !!n?.usaCenarioFiscal,
    finalidade: String(n?.finalidade ?? 1),
    cfopInterno: txt(n?.cfopInterno ?? n?.cfopSaida),
    cfopInterestadual: txt(n?.cfopInterestadual),
    cfopExterior: txt(n?.cfopExterior),
    icmsCst: n?.icmsCst ?? null,
    icmsCsosn: n?.icmsCsosn ?? null,
    icmsAliquotaInterna: numOuVazio(n?.icmsAliquotaInterna),
    icmsReducao: numOuVazio(n?.icmsReducao),
    fcpAliquota: numOuVazio(n?.fcpAliquota),
    ipiCst: n?.ipiCst ?? null,
    ipiEnquadramento: txt(n?.ipiEnquadramento),
    pisCst: n?.pisCst ?? null,
    pisAliquota: numOuVazio(n?.pisAliquota),
    cofinsCst: n?.cofinsCst ?? null,
    cofinsAliquota: numOuVazio(n?.cofinsAliquota),
    cBenef: txt(n?.cBenef),
    cstIbsCbs: txt(n?.cstIbsCbs),
    cClassTrib: txt(n?.cClassTrib),
    mensagemNfe: txt(n?.mensagemNfe),
    devolucao: !!n?.devolucao,
    exportacao: !!n?.exportacao,
    movimentaEstoque: n?.movimentaEstoque ?? true,
    geraFinanceiro: n?.geraFinanceiro ?? true,
    referenciaNota: !!n?.referenciaNota,
  }
}

const n = (v: number | string): number | null => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v))
const s = (v: string | null | undefined): string | null => (v && v.trim() ? v.trim() : null)

/** Corpo do PUT/POST com os campos do cenário. Puro. */
export function corpoCenario(f: FormCenario) {
  return {
    usaCenarioFiscal: f.usaCenarioFiscal,
    finalidade: Number(f.finalidade) || 1,
    cfopInterno: s(f.cfopInterno),
    cfopInterestadual: s(f.cfopInterestadual),
    cfopExterior: s(f.cfopExterior),
    icmsCst: s(f.icmsCst),
    icmsCsosn: s(f.icmsCsosn),
    icmsAliquotaInterna: n(f.icmsAliquotaInterna),
    icmsReducao: n(f.icmsReducao),
    fcpAliquota: n(f.fcpAliquota),
    ipiCst: s(f.ipiCst),
    ipiEnquadramento: s(f.ipiEnquadramento),
    pisCst: s(f.pisCst),
    pisAliquota: n(f.pisAliquota),
    cofinsCst: s(f.cofinsCst),
    cofinsAliquota: n(f.cofinsAliquota),
    cBenef: s(f.cBenef),
    cstIbsCbs: s(f.cstIbsCbs),
    cClassTrib: s(f.cClassTrib),
    mensagemNfe: s(f.mensagemNfe),
    devolucao: f.devolucao,
    exportacao: f.exportacao,
    movimentaEstoque: f.movimentaEstoque,
    geraFinanceiro: f.geraFinanceiro,
    referenciaNota: f.referenciaNota,
  }
}

/** Pendências para ligar o cenário (o servidor também recusa na emissão). Puro. */
export function pendenciasCenario(f: FormCenario): string[] {
  if (!f.usaCenarioFiscal) return []
  const p: string[] = []
  if (!/^\d{4}$/.test(f.cfopInterno) && !/^\d{4}$/.test(f.cfopInterestadual)) p.push('Informe ao menos um CFOP (interno ou interestadual).')
  if (!f.icmsCst && !f.icmsCsosn) p.push('Informe o CST (ou CSOSN) do ICMS.')
  if (!f.pisCst || !f.cofinsCst) p.push('Informe os CSTs de PIS e COFINS.')
  if (!f.ipiCst) p.push('Informe o CST do IPI.')
  return p
}

/** Texto curto das condições de uma exceção. Puro. */
export function textoCondicoes(e: Pick<ExcecaoFiscalNatureza, 'produtoId' | 'ncmPrefixo' | 'ufDestino' | 'perfil'>, nomeProduto?: string | null): string {
  const partes: string[] = []
  if (e.produtoId) partes.push(`Produto ${nomeProduto ?? ''}`.trim())
  if (e.ncmPrefixo) partes.push(`NCM ${e.ncmPrefixo}*`)
  if (e.ufDestino) partes.push(`UF ${e.ufDestino}`)
  if (e.perfil) partes.push(PERFIS.find((p) => p.value === e.perfil)?.label ?? e.perfil)
  return partes.join(' · ') || '—'
}

const CAMPOS_EXC: Array<[keyof ExcecaoFiscalNatureza, string]> = [
  ['cfop', 'CFOP'], ['icmsCst', 'CST ICMS'], ['icmsCsosn', 'CSOSN'], ['icmsAliquota', 'ICMS %'], ['icmsReducao', 'Redução %'],
  ['fcpAliquota', 'FCP %'], ['icmsStMva', 'MVA %'], ['icmsStAliqInterna', 'ICMS ST %'], ['ipiCst', 'CST IPI'], ['ipiAliquota', 'IPI %'],
  ['ipiEnquadramento', 'Enq. IPI'], ['pisCst', 'CST PIS'], ['pisAliquota', 'PIS %'], ['cofinsCst', 'CST COFINS'],
  ['cofinsAliquota', 'COFINS %'], ['cBenef', 'cBenef'], ['cstIbsCbs', 'CST IBS/CBS'], ['cClassTrib', 'cClassTrib'],
]

/** Texto curto do que a exceção muda. Puro. */
export function textoSobrescritas(e: Partial<ExcecaoFiscalNatureza>): string {
  const partes = CAMPOS_EXC.filter(([k]) => e[k] != null && e[k] !== '').map(([k, r]) => `${r} ${String(e[k])}`)
  return partes.join(' · ') || '—'
}
