'use client'

/**
 * Conclusão das etapas da Pré-Impressão (Mockup, Arte, Padrão e Ficha Técnica) pelo operador do
 * Pedido/Proposta. A Pré-Impressão só inicia/volta as etapas; quem conclui é o Comercial, quando OK.
 * Exige a permissão "concluir etapas" (o backend valida; erro 403 vira aviso).
 */
import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Group, Loader, Modal, Paper, Stack, Text, Textarea } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconCheck, IconChecklist } from '@tabler/icons-react'
import { api } from '@/lib/api'

type Status = 'PENDENTE' | 'EM_ANDAMENTO' | 'CONCLUIDA'
interface EtapaBoard { etapa: string; status: Status; relevante: boolean; observacao: string | null }

const LABEL: Record<string, string> = { MOCKUP: 'Mockup', ARTE: 'Arte', PADRAO: 'Padrão', FICHA_TECNICA: 'Ficha Técnica' }
const COR: Record<Status, { color: string; label: string }> = {
  PENDENTE: { color: 'gray', label: 'Pendente' },
  EM_ANDAMENTO: { color: 'blue', label: 'Em andamento' },
  CONCLUIDA: { color: 'teal', label: 'Concluída' },
}

export default function ConclusaoEtapasPreImpressao({ pedidoId, onChanged }: { pedidoId: string; onChanged?: () => void }) {
  const base = `/orcamento-grafico/pedidos-proposta/${pedidoId}/board`
  const [etapas, setEtapas] = useState<EtapaBoard[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [alvo, setAlvo] = useState<string | null>(null)
  const [obs, setObs] = useState('')

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get(base)
      setEtapas(data.etapas ?? [])
    } catch { /* painel complementar */ } finally { setLoading(false) }
  }, [base])
  useEffect(() => { void carregar() }, [carregar])

  async function concluir() {
    if (!alvo) return
    setBusy(true)
    try {
      await api.patch(`${base}/${alvo}`, { status: 'CONCLUIDA', observacao: obs.trim() || undefined }, { params: { setor: 'COMERCIAL' } })
      notifications.show({ title: LABEL[alvo], message: 'Etapa concluída.', color: 'green' })
      setAlvo(null); setObs('')
      await carregar(); onChanged?.()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao concluir a etapa.', color: 'red' })
    } finally { setBusy(false) }
  }

  if (loading) return <Loader size="xs" />
  if (etapas.length === 0) return null

  return (
    <Paper p="md" withBorder>
      <Group gap="xs" mb="xs"><IconChecklist size={18} /><Text fw={600}>Conclusão das etapas da Pré-Impressão</Text></Group>
      <Text size="xs" c="dimmed" mb="sm">A Pré-Impressão inicia as etapas. Só é possível concluir a etapa que ela já iniciou.</Text>
      <Stack gap={6}>
        {etapas.map((e) => (
          <Group key={e.etapa} justify="space-between" wrap="nowrap">
            <Group gap="xs">
              <Text size="sm" fw={500}>{LABEL[e.etapa] ?? e.etapa}</Text>
              <Badge color={COR[e.status].color} variant="light">{COR[e.status].label}</Badge>
              {!e.relevante && <Badge size="xs" variant="outline" color="gray">opc.</Badge>}
            </Group>
            {e.status === 'EM_ANDAMENTO' && (
              <Button size="compact-xs" color="teal" leftSection={<IconCheck size={12} />}
                onClick={() => { setAlvo(e.etapa); setObs('') }}>Concluir</Button>
            )}
            {e.status === 'PENDENTE' && (
              <Text size="xs" c="dimmed">Aguardando a Pré-Impressão iniciar</Text>
            )}
          </Group>
        ))}
      </Stack>
      <Modal opened={!!alvo} onClose={() => setAlvo(null)} centered title={`Concluir ${alvo ? LABEL[alvo] : ''}`}>
        <Stack gap="md">
          <Textarea label="Observação (opcional)" minRows={3} value={obs} onChange={(e) => setObs(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setAlvo(null)}>Cancelar</Button>
            <Button color="teal" loading={busy} onClick={concluir}>Concluir</Button>
          </Group>
        </Stack>
      </Modal>
    </Paper>
  )
}
