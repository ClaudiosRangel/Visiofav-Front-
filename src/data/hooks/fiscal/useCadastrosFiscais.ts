import { useCrudGenerico } from '@/data/hooks/useCrudGenerico'

// === Interfaces dos Cadastros Fiscais ===

export interface Ncm {
  id: string
  codigo: string
  descricao: string
  aliqIPI: number | null
  exTipi: string | null
}

export interface Cfop {
  id: string
  codigo: string
  descricao: string
  tipo: 'ENTRADA' | 'SAIDA'
}

export interface Cest {
  id: string
  codigo: string
  descricao: string
  segmento: string | null
}

export interface CstCsosn {
  id: string
  codigo: string
  tipo: 'CST' | 'CSOSN'
  descricao: string
}

export interface NaturezaOperacao {
  id: string
  descricao: string
  cfopEntrada: string | null
  cfopSaida: string | null
  tipoOperacao: string
  ativo: boolean
  // Cenário fiscal (motor por natureza de operação)
  usaCenarioFiscal?: boolean
  finalidade?: number
  cfopInterno?: string | null
  cfopInterestadual?: string | null
  cfopExterior?: string | null
  icmsCst?: string | null
  icmsCsosn?: string | null
  icmsAliquotaInterna?: number | string | null
  icmsReducao?: number | string | null
  fcpAliquota?: number | string | null
  ipiCst?: string | null
  ipiEnquadramento?: string | null
  pisCst?: string | null
  pisAliquota?: number | string | null
  cofinsCst?: string | null
  cofinsAliquota?: number | string | null
  cBenef?: string | null
  cstIbsCbs?: string | null
  cClassTrib?: string | null
  /** Texto legal nas informações complementares da NF-e. */
  mensagemNfe?: string | null
  devolucao?: boolean
  exportacao?: boolean
  movimentaEstoque?: boolean
  geraFinanceiro?: boolean
  referenciaNota?: boolean
}

/** Exceção do cenário fiscal de uma natureza (sobrescreve campos quando as condições casam). */
export interface ExcecaoFiscalNatureza {
  id: string
  descricao: string | null
  prioridade: number
  ativo: boolean
  produtoId: string | null
  ncmPrefixo: string | null
  ufDestino: string | null
  perfil: string | null
  cfop: string | null
  icmsCst: string | null
  icmsCsosn: string | null
  icmsAliquota: number | string | null
  icmsReducao: number | string | null
  fcpAliquota: number | string | null
  icmsStMva: number | string | null
  icmsStAliqInterna: number | string | null
  ipiCst: string | null
  ipiAliquota: number | string | null
  ipiEnquadramento: string | null
  pisCst: string | null
  pisAliquota: number | string | null
  cofinsCst: string | null
  cofinsAliquota: number | string | null
  cBenef: string | null
  cstIbsCbs: string | null
  cClassTrib: string | null
  mensagemNfe?: string | null
}

export interface RegraTributaria {
  id: string
  ncm: string
  cfop: string
  ufOrigem: string
  ufDestino: string
  regimeTributario: number
  icmsAliquota: number
  icmsCst: string | null
  icmsCsosn: string | null
  pisAliquota: number
  pisCst: string | null
  cofinsAliquota: number
  cofinsCst: string | null
  ipiAliquota: number
  ipiCst: string | null
  icmsReducao?: number | string | null
  fcpAliquota?: number | string | null
  ativo: boolean
}

export interface Gnre {
  id: string
  ufDestino: string
  codigoReceita: string
  valor: number
  referencia: string
  status: 'PENDENTE' | 'PAGO' | 'VENCIDO'
  dataPagamento: string | null
}

export interface CertificadoDigital {
  id: string
  cnpj: string
  titular: string
  validoDe: string
  validoAte: string
  ativo: boolean
  diasParaVencer: number
  statusVencimento: 'VALIDO' | 'PROXIMO_VENCIMENTO' | 'EXPIRADO'
}

// === Instâncias CRUD para cada cadastro fiscal ===

export const ncmCrud = useCrudGenerico<Ncm>('/fiscal/cadastros/ncm', 'fiscal-ncm')
export const cfopCrud = useCrudGenerico<Cfop>('/fiscal/cadastros/cfop', 'fiscal-cfop')
export const cestCrud = useCrudGenerico<Cest>('/fiscal/cadastros/cest', 'fiscal-cest')
export const cstCsosnCrud = useCrudGenerico<CstCsosn>('/fiscal/cadastros/cst-csosn', 'fiscal-cst-csosn')
export const naturezaOperacaoCrud = useCrudGenerico<NaturezaOperacao>(
  '/fiscal/cadastros/natureza-operacao',
  'fiscal-natureza-operacao'
)
export const motorTributarioCrud = useCrudGenerico<RegraTributaria>(
  '/fiscal/motor-tributario/regras',
  'fiscal-motor-tributario'
)
export const gnreCrud = useCrudGenerico<Gnre>('/fiscal/gnre', 'fiscal-gnre')
export const certificadosCrud = useCrudGenerico<CertificadoDigital>(
  '/fiscal/certificados',
  'fiscal-certificados'
)
