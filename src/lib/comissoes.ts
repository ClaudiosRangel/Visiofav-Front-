import { api } from '@/lib/api'

/** Papéis de agente de comissão (os mesmos do sistema de referência). Aceita texto livre também. */
export const PAPEIS_AGENTE = [
  { value: 'V', label: 'V · Vendedor' },
  { value: 'V1', label: 'V1 · Representante principal' },
  { value: 'V2', label: 'V2 · Segundo representante' },
  { value: 'P1', label: 'P1 · Parceiro 1' },
  { value: 'P2', label: 'P2 · Parceiro 2' },
  { value: 'A', label: 'A · Agência' },
  { value: 'C', label: 'C · Coordenador' },
]

export const MOMENTOS_COMISSAO = [
  { value: 'LIQUIDACAO_PARCELA', label: 'Na liquidação, proporcional a cada parcela recebida' },
  { value: 'LIQUIDACAO_TOTAL', label: 'Na liquidação total (todas as parcelas recebidas)' },
  { value: 'FATURAMENTO', label: 'No faturamento (NF-e autorizada)' },
  { value: 'ENTREGA', label: 'Na entrega' },
  { value: 'PEDIDO_APROVADO', label: 'Na aprovação do pedido' },
]

export interface OpcaoSelect {
  value: string
  label: string
}

export interface VendedorOpcao extends OpcaoSelect {
  comissao: number
}

/** Agentes ativos (vendedores/representantes), paginando até o fim. */
export async function carregarVendedores(): Promise<VendedorOpcao[]> {
  const todos: VendedorOpcao[] = []
  for (let page = 1; page <= 20; page++) {
    const { data } = await api.get('/vendedores', { params: { page, limit: 100, status: 'true' } })
    const lista: any[] = data?.data ?? data ?? []
    todos.push(...lista.map((v) => ({ value: v.id, label: v.nome, comissao: Number(v.comissao ?? 0) })))
    if (lista.length < 100) break
  }
  return todos.sort((a, b) => a.label.localeCompare(b.label))
}

export async function carregarLinhasProduto(): Promise<OpcaoSelect[]> {
  const { data } = await api.get('/orcamento-grafico/linhas-produto', { params: { situacao: 'ativa' } })
  return ((data?.data ?? data ?? []) as any[]).map((l) => ({ value: l.id, label: l.nome }))
}

export const formatarMoedaBR = (v: number) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const formatarPercBR = (v: number) => `${(v ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`
