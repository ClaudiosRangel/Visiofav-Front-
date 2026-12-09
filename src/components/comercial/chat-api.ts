/**
 * Contrato do chat representante x Comercial. O portal e o ERP usam clientes HTTP diferentes;
 * cada um monta um `ChatApi` para a conversa (por solicitação).
 */
export type AutorTipo = 'REPRESENTANTE' | 'COMERCIAL'
export type Reacao = 'AMEI' | 'JOIA' | 'BELEZA'

export interface MensagemChat {
  id: string
  autorTipo: AutorTipo
  autorNome: string
  texto: string
  criadoEm: string
  lidaEm?: string | null
  editadaEm?: string | null
  reacoes?: Partial<Record<AutorTipo, Reacao>>
  podeAlterar?: boolean
}

export interface ChatApi {
  listar: () => Promise<MensagemChat[]>
  enviar: (texto: string) => Promise<void>
  editar?: (mensagemId: string, texto: string) => Promise<void>
  excluir?: (mensagemId: string) => Promise<void>
  reagir?: (mensagemId: string, reacao: Reacao | null) => Promise<void>
}

export interface ConversaResumo {
  solicitacaoId: string
  clienteNome: string | null
  descricao: string | null
  naoLidas: number
  ultimaMensagem: string
  ultimaAutorTipo: AutorTipo
  ultimaEm: string
  orcamentoGraficoId: string | null
  numeroOrcamento: number | null
  pedidoPropostaId: string | null
}

export interface ResumoChat {
  totalNaoLidas: number
  conversas: ConversaResumo[]
}

export const REACOES: Array<{ valor: Reacao; emoji: string; rotulo: string }> = [
  { valor: 'AMEI', emoji: '❤️', rotulo: 'Amei' },
  { valor: 'JOIA', emoji: '👍', rotulo: 'Joia' },
  { valor: 'BELEZA', emoji: '👌', rotulo: 'Beleza' },
]

export const emojiDe = (r?: Reacao | null) => REACOES.find((x) => x.valor === r)?.emoji ?? ''

/** Monta o ChatApi a partir de um cliente axios e da URL base da conversa. */
export function chatApiDe(
  http: { get: (u: string) => Promise<{ data: any }>; post: (u: string, b?: any) => Promise<any>; patch: (u: string, b?: any) => Promise<any>; delete: (u: string) => Promise<any> },
  base: string,
): ChatApi {
  return {
    listar: async () => (await http.get(base)).data,
    enviar: async (texto) => { await http.post(base, { texto }) },
    editar: async (id, texto) => { await http.patch(`${base}/${id}`, { texto }) },
    excluir: async (id) => { await http.delete(`${base}/${id}`) },
    reagir: async (id, reacao) => { await http.post(`${base}/${id}/reacao`, { reacao }) },
  }
}
