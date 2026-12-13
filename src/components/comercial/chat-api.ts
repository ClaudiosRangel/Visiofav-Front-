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
  anexos?: AnexoChat[]
}

export interface AnexoChat {
  id: string
  nome: string
  tipo: string
  tamanho: number
  duracaoSeg?: number | null
}

export interface ChatApi {
  listar: () => Promise<MensagemChat[]>
  enviar: (texto: string) => Promise<void>
  /** Envia 1 imagem ou áudio (texto opcional). */
  enviarAnexo?: (arquivo: Blob, nome: string, texto: string, duracaoSeg?: number) => Promise<void>
  /** Baixa o binário do anexo (com autenticação) para exibir/ouvir. */
  baixarAnexo?: (mensagemId: string, anexoId: string) => Promise<Blob>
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
    enviarAnexo: async (arquivo, nome, texto, duracaoSeg) => {
      // Campos de texto ANTES do arquivo (o servidor lê em ordem).
      const fd = new FormData()
      fd.append('texto', texto)
      if (duracaoSeg && duracaoSeg > 0) fd.append('duracaoSeg', String(Math.round(duracaoSeg)))
      fd.append('arquivo', arquivo, nome)
      await http.post(base, fd)
    },
    baixarAnexo: async (mensagemId, anexoId) => {
      const r = await (http as any).get(`${base}/${mensagemId}/anexos/${anexoId}`, { responseType: 'blob' })
      return r.data as Blob
    },
    editar: async (id, texto) => { await http.patch(`${base}/${id}`, { texto }) },
    excluir: async (id) => { await http.delete(`${base}/${id}`) },
    reagir: async (id, reacao) => { await http.post(`${base}/${id}/reacao`, { reacao }) },
  }
}
