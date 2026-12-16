import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { portalRepApi } from './portal-rep-api'
import type { SolicitacaoOrcamento, CriarSolicitacaoPayload } from './types'

const QUERY_KEY = 'portal-rep-solicitacoes-orcamento'

export function usePortalRepOrcamentos(params?: Record<string, unknown>) {
  return useQuery<SolicitacaoOrcamento[]>({
    queryKey: [QUERY_KEY, params],
    queryFn: async () => {
      const { data } = await portalRepApi.get('/solicitacoes-orcamento', { params })
      // A API retorna objeto paginado { dados, total, page, limit, totalPages }
      if (Array.isArray(data)) return data
      if (data && Array.isArray(data.dados)) return data.dados
      return []
    },
  })
}

export function usePortalRepOrcamentoDetalhe(id: string | null | undefined) {
  return useQuery<SolicitacaoOrcamento>({
    queryKey: [QUERY_KEY, id],
    queryFn: async () => {
      const { data } = await portalRepApi.get(`/solicitacoes-orcamento/${id}`)
      return data
    },
    enabled: !!id,
  })
}

export function useCriarSolicitacao() {
  const qc = useQueryClient()
  return useMutation<SolicitacaoOrcamento, Error, CriarSolicitacaoPayload>({
    mutationFn: async (body) => {
      const { data } = await portalRepApi.post('/solicitacoes-orcamento', body)
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export function useCancelarSolicitacao() {
  const qc = useQueryClient()
  return useMutation<{ resultado: 'CANCELADA' | 'CANCELAMENTO_SOLICITADO' }, Error, { id: string; motivo: string }>({
    mutationFn: async ({ id, motivo }) => {
      const { data } = await portalRepApi.post(`/solicitacoes-orcamento/${id}/cancelar`, { motivo })
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

/** Rep aprova o orçamento em nome do cliente (registra quem aprovou). */
export function useAprovarSolicitacao() {
  const qc = useQueryClient()
  return useMutation<
    { message: string; pedido: { id: string; numero: number } },
    Error,
    { id: string; aprovadoPor: string }
  >({
    mutationFn: async ({ id, aprovadoPor }) => {
      const { data } = await portalRepApi.post(`/solicitacoes-orcamento/${id}/aprovar`, { aprovadoPor })
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

/** Rep recusa o orçamento em nome do cliente. */
export function useRecusarSolicitacaoRep() {
  const qc = useQueryClient()
  return useMutation<void, Error, { id: string; motivoRecusa: string }>({
    mutationFn: async ({ id, motivoRecusa }) => {
      await portalRepApi.post(`/solicitacoes-orcamento/${id}/recusar`, { motivoRecusa })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}
