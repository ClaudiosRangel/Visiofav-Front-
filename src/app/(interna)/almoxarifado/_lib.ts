import dayjs from 'dayjs'

export const brl = (n: number | null | undefined) =>
  Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const brl4 = (n: number | null | undefined) =>
  Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })

export const qtd = (n: number | null | undefined, casas = 2) =>
  Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: casas })

export const dataHora = (iso: string | Date | null | undefined) => (iso ? dayjs(iso).format('DD/MM/YYYY HH:mm') : '—')
export const dataCurta = (iso: string | Date | null | undefined) => (iso ? dayjs(iso).format('DD/MM/YYYY') : '—')

export function msgErro(e: unknown): string {
  const r = (e as { response?: { data?: { message?: string } } })?.response?.data?.message
  return r || (e as Error)?.message || 'Não foi possível concluir a operação'
}

export const TIPOS: Record<string, { label: string; cor: string }> = {
  ENTRADA_COMPRA: { label: 'Entrada (compra)', cor: 'green' },
  ENTRADA_DEVOLUCAO: { label: 'Devolução', cor: 'teal' },
  ENTRADA_AJUSTE: { label: 'Ajuste (+)', cor: 'yellow' },
  SALDO_INICIAL: { label: 'Saldo inicial', cor: 'lime' },
  SAIDA_OP: { label: 'Consumo na OP', cor: 'orange' },
  SAIDA_REQUISICAO: { label: 'Requisição', cor: 'orange' },
  SAIDA_SETOR: { label: 'Saída p/ setor', cor: 'orange' },
  SAIDA_AJUSTE: { label: 'Ajuste (−)', cor: 'yellow' },
  SAIDA_PERDA: { label: 'Perda', cor: 'red' },
  TRANSF_SAIDA: { label: 'Transf. (saída)', cor: 'blue' },
  TRANSF_ENTRADA: { label: 'Transf. (entrada)', cor: 'blue' },
  ESTORNO: { label: 'Estorno', cor: 'gray' },
}

export const STATUS_REQ: Record<string, { label: string; cor: string }> = {
  AGUARDANDO_APROVACAO: { label: 'Aguardando aprovação', cor: 'yellow' },
  APROVADA: { label: 'Aprovada', cor: 'blue' },
  PARCIAL: { label: 'Atendida em parte', cor: 'cyan' },
  ATENDIDA: { label: 'Atendida', cor: 'green' },
  REJEITADA: { label: 'Rejeitada', cor: 'red' },
  CANCELADA: { label: 'Cancelada', cor: 'gray' },
  PENDENTE: { label: 'Pendente', cor: 'gray' },
}

export const TIPOS_LOCAL: { value: string; label: string }[] = [
  { value: 'INSUMOS', label: 'Insumos' },
  { value: 'SUPORTES', label: 'Suportes (papel/cartão)' },
  { value: 'ACABADOS', label: 'Produtos acabados' },
  { value: 'TRANSITO', label: 'Trânsito' },
  { value: 'TERCEIROS_NOSSO', label: 'Terceiros em nosso poder (reservado)' },
  { value: 'NOSSO_EM_TERCEIROS', label: 'Nosso em poder de terceiros (reservado)' },
]

export interface ProdutoRef { id: string; codigo: string; nome: string; unidade: string }
export interface LocalRef { id: string; codigo: string; nome: string; tipo: string }

export interface Movimento {
  id: string
  numero: number
  tipo: string
  quantidade: number
  custoMedio: number
  custoPeps: number
  valorMedio: number
  valorPeps: number
  saldoApos: number
  lote: string | null
  documento: string | null
  fornecedorNome: string | null
  ordemProducaoId: string | null
  opNumero: number | null
  opReferencia: string | null
  requisicaoId: string | null
  transferenciaId: string | null
  setor: string | null
  solicitanteNome: string | null
  usuarioNome: string
  observacao: string | null
  estornoDeId: string | null
  estornado: boolean
  criadoEm: string
  produto: ProdutoRef | null
  local: LocalRef | null
}

export const opLabel = (m: { opReferencia?: string | null; opNumero?: number | null }) =>
  m.opReferencia ? `OP ${m.opReferencia}` : m.opNumero ? `OP ${m.opNumero}` : null
