'use client'
/**
 * Aviso no Pedido/Proposta e no Orçamento: há alteração do representante aguardando decisão.
 * Abre sozinho a tela de decisão (uma vez por alteração, nesta sessão).
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Group, Text } from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import { api } from '@/lib/api'
import AlteracaoRepModal, { type AlteracaoRep } from './AlteracaoRepModal'

export default function AlteracaoRepBanner({
  pedidoId, orcamentoId, onDecidido,
}: { pedidoId?: string; orcamentoId?: string; onDecidido?: () => void }) {
  const [pend, setPend] = useState<AlteracaoRep[]>([])
  const [aberta, setAberta] = useState<AlteracaoRep | null>(null)

  const carregar = useCallback(async () => {
    const url = pedidoId
      ? `/orcamento-grafico/alteracoes-rep/por-pedido/${pedidoId}`
      : orcamentoId ? `/orcamento-grafico/alteracoes-rep/por-orcamento/${orcamentoId}` : null
    if (!url) return
    try {
      const { data } = await api.get<AlteracaoRep[]>(url)
      const pendentes = (data ?? []).filter((a) => a.status === 'PENDENTE')
      setPend(pendentes)
      const nova = pendentes.find((a) => typeof window !== 'undefined' && !sessionStorage.getItem(`alt-rep-vista-${a.id}`))
      if (nova) { sessionStorage.setItem(`alt-rep-vista-${nova.id}`, '1'); setAberta(nova) }
    } catch { /* sem permissão ou sem alterações: não mostra nada */ }
  }, [pedidoId, orcamentoId])

  useEffect(() => { void carregar() }, [carregar])

  if (pend.length === 0 && !aberta) return null
  return (
    <>
      {pend.length > 0 && (
        <Alert color="orange" variant="light" icon={<IconAlertTriangle size={18} />}
          title={`${pend.length === 1 ? 'Alteração do representante' : `${pend.length} alterações do representante`} aguardando sua decisão`}>
          <Group justify="space-between" wrap="wrap" gap="xs">
            <Text size="sm">{pend[0].alteracoes.map((a) => a.rotulo).join(', ')}</Text>
            <Button size="xs" color="orange" onClick={() => setAberta(pend[0])}>Analisar</Button>
          </Group>
        </Alert>
      )}
      <AlteracaoRepModal
        alteracao={aberta} aberto={!!aberta} onFechar={() => setAberta(null)}
        onDecidido={() => { void carregar(); onDecidido?.() }}
      />
    </>
  )
}
