/**
 * Autorização de operações sensíveis do financeiro (reunião de implantação 16/12/2026).
 *
 * O backend responde:
 *   - 422 `codigo: MOTIVO_OBRIGATORIO`       → falta o motivo (ex.: troca de vencimento, desconto)
 *   - 403 `codigo: AUTORIZACAO_NECESSARIA`   → precisa do e-mail e senha de um responsável
 *   - 403 `codigo: AUTORIZACAO_RECUSADA`     → credenciais inválidas / sem permissão
 *   - 409 `codigo: POSSIVEL_DUPLICIDADE`     → título parecido já existe (pagamento repetido?)
 *
 * Em vez de mexer em cada botão, o interceptor do `api` abre um modal global
 * (`AutorizacaoFinanceiraModal`), coleta o que falta e REFAZ a mesma requisição
 * com `motivo`, `autorizacao: { email, senha }` ou `confirmarDuplicidade: true`
 * no corpo. Se o usuário desistir, o erro original segue para a tela.
 */
import type { AxiosError, AxiosInstance } from 'axios'

export type TipoPedidoAutorizacao = 'MOTIVO' | 'AUTORIZACAO' | 'DUPLICIDADE'

export interface PedidoAutorizacao {
  tipo: TipoPedidoAutorizacao
  mensagem: string
  /** Já tentou com credenciais e foi recusado */
  recusado?: boolean
  possiveisDuplicados?: Array<{ id: string; descricao: string; valor: number | string; dataVencimento: string; status: string }>
}

export interface RespostaAutorizacao {
  motivo?: string
  autorizacao?: { email: string; senha: string }
  confirmarDuplicidade?: boolean
}

type Tratador = (p: PedidoAutorizacao) => Promise<RespostaAutorizacao>
let tratador: Tratador | null = null

export function registrarAutorizacaoFinanceira(fn: Tratador): () => void {
  tratador = fn
  return () => {
    if (tratador === fn) tratador = null
  }
}

function corpoAtual(config: any): Record<string, unknown> {
  const d = config?.data
  if (!d) return {}
  if (typeof d === 'string') {
    try { return JSON.parse(d) } catch { return {} }
  }
  if (typeof FormData !== 'undefined' && d instanceof FormData) return {}
  return { ...d }
}

export function instalarAutorizacaoFinanceira(api: AxiosInstance) {
  api.interceptors.response.use(undefined, async (error: AxiosError<any>) => {
    const config: any = error.config
    const status = error.response?.status
    const codigo = error.response?.data?.codigo as string | undefined
    if (!tratador || !config || !codigo) return Promise.reject(error)
    const tentativas = config._autorizacaoTentativas ?? 0
    if (tentativas >= 3) return Promise.reject(error)

    let pedido: PedidoAutorizacao | null = null
    if (status === 422 && codigo === 'MOTIVO_OBRIGATORIO') {
      pedido = { tipo: 'MOTIVO', mensagem: error.response?.data?.message ?? 'Informe o motivo' }
    } else if (status === 403 && (codigo === 'AUTORIZACAO_NECESSARIA' || codigo === 'AUTORIZACAO_RECUSADA')) {
      pedido = { tipo: 'AUTORIZACAO', mensagem: error.response?.data?.message ?? 'Autorização necessária', recusado: codigo === 'AUTORIZACAO_RECUSADA' }
    } else if (status === 409 && codigo === 'POSSIVEL_DUPLICIDADE') {
      pedido = { tipo: 'DUPLICIDADE', mensagem: error.response?.data?.message ?? 'Possível duplicidade', possiveisDuplicados: error.response?.data?.possiveisDuplicados }
    }
    if (!pedido) return Promise.reject(error)

    let resposta: RespostaAutorizacao
    try {
      resposta = await tratador(pedido)
    } catch {
      return Promise.reject(error) // desistiu
    }
    const corpo = { ...corpoAtual(config), ...resposta }
    return api({ ...config, data: corpo, _autorizacaoTentativas: tentativas + 1 })
  })
}
