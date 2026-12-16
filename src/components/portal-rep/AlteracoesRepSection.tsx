'use client'
/** O representante acompanha as alterações que pediu e a resposta do Comercial. */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, Group, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { portalRepApi } from '@/data/hooks/portal-rep-app/portal-rep-api'

interface Alt {
  id: string
  status: 'PENDENTE' | 'ACEITA' | 'RECUSADA' | 'CANCELADA'
  alteracoes: Array<{ rotulo: string; antes: string; depois: string }>
  motivoRecusa?: string | null
  decididoPorNome?: string | null
  decididoEm?: string | null
  criadoEm: string
}

const COR: Record<string, string> = { PENDENTE: 'orange', ACEITA: 'teal', RECUSADA: 'red', CANCELADA: 'gray' }
const TITULO: Record<string, string> = {
  PENDENTE: 'Aguardando o Comercial aceitar',
  ACEITA: 'Alteração aceita pelo Comercial',
  RECUSADA: 'Alteração não aceita',
  CANCELADA: 'Alteração cancelada por você',
}
const quando = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')

export default function AlteracoesRepSection({ solicitacaoId, versao }: { solicitacaoId: string; versao?: number }) {
  const [itens, setItens] = useState<Alt[]>([])
  const [cancelando, setCancelando] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    try {
      const { data } = await portalRepApi.get<Alt[]>(`/solicitacoes-orcamento/${solicitacaoId}/alteracoes`)
      setItens(data ?? [])
    } catch { /* sem alterações */ }
  }, [solicitacaoId])
  useEffect(() => { void carregar() }, [carregar, versao])

  async function cancelar(id: string) {
    setCancelando(id)
    try {
      await portalRepApi.post(`/solicitacoes-orcamento/alteracoes/${id}/cancelar`)
      notifications.show({ message: 'Alteração cancelada.', color: 'gray' })
      await carregar()
    } catch (e: unknown) {
      notifications.show({ message: (e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Não foi possível cancelar.', color: 'red' })
    } finally { setCancelando(null) }
  }

  // Mostra as pendentes e as 3 últimas respondidas.
  const visiveis = [...itens.filter((i) => i.status === 'PENDENTE'), ...itens.filter((i) => i.status !== 'PENDENTE').slice(0, 3)]
  if (visiveis.length === 0) return null
  return (
    <Card padding="md" withBorder>
      <Stack gap="sm">
        <Text fw={600} size="sm">Alterações pedidas por você</Text>
        {visiveis.map((a) => (
          <Alert key={a.id} color={COR[a.status]} variant="light" p="sm"
            title={<Group gap="xs"><Text size="sm" fw={600}>{TITULO[a.status]}</Text><Badge size="xs" color={COR[a.status]} variant="outline">{quando(a.criadoEm)}</Badge></Group>}>
            {a.alteracoes.map((x, i) => (
              <Text key={i} size="xs">{x.rotulo}: {x.antes || 'vazio'} → <b>{x.depois || 'vazio'}</b></Text>
            ))}
            {a.status === 'RECUSADA' && a.motivoRecusa && <Text size="xs" mt={4}><b>Motivo:</b> {a.motivoRecusa}</Text>}
            {a.status !== 'PENDENTE' && a.status !== 'CANCELADA' && a.decididoEm && (
              <Text size="xs" c="dimmed" mt={4}>{a.decididoPorNome ? `${a.decididoPorNome} · ` : ''}{quando(a.decididoEm)}</Text>
            )}
            {a.status === 'PENDENTE' && (
              <Button size="xs" variant="subtle" color="red" mt={4} loading={cancelando === a.id} onClick={() => void cancelar(a.id)}>
                Cancelar este pedido de alteração
              </Button>
            )}
          </Alert>
        ))}
      </Stack>
    </Card>
  )
}
