'use client'
/**
 * Contexto do fluxo por operação de um Pedido/Proposta (ou do pedido ligado a um orçamento).
 * Diz quais setores estão bloqueados (somente leitura) enquanto a etapa atual não for concluída.
 * Sem pedido vinculado, `ctx` fica nulo e nenhum setor é considerado bloqueado.
 */
import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'

export type SetorFluxo = 'COMERCIAL' | 'ORCAMENTO' | 'PRE_IMPRESSAO'

export interface ContextoFluxo {
  pedidoId: string
  etapaAtual: string
  concluido: boolean
  bloqueados: string[]
}

export function usePedidoFluxo(alvo: { pedidoId?: string | null; orcamentoId?: string | null }) {
  const [ctx, setCtx] = useState<ContextoFluxo | null>(null)
  const [carregando, setCarregando] = useState(false)
  const { pedidoId, orcamentoId } = alvo

  const recarregar = useCallback(async () => {
    if (!pedidoId && !orcamentoId) { setCtx(null); return }
    setCarregando(true)
    try {
      if (pedidoId) {
        const { data } = await api.get<ContextoFluxo>(`/orcamento-grafico/comercial/pedidos/${pedidoId}/fluxo`)
        setCtx(data)
      } else {
        const { data } = await api.get<{ fluxo: ContextoFluxo | null }>(`/orcamento-grafico/comercial/orcamentos/${orcamentoId}/fluxo`)
        setCtx(data.fluxo)
      }
    } catch {
      setCtx(null)
    } finally {
      setCarregando(false)
    }
  }, [pedidoId, orcamentoId])

  useEffect(() => { void recarregar() }, [recarregar])

  const bloqueado = useCallback((setor: SetorFluxo) => !!ctx && !ctx.concluido && ctx.bloqueados.includes(setor), [ctx])

  return { ctx, carregando, recarregar, bloqueado }
}
