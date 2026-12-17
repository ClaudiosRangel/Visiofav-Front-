'use client'

/**
 * Cartão central de Pré-Impressão do Andamento: Mockup, Arte, Padrão e Ficha Técnica com status e
 * "Concluir" por etapa. Mockup e Arte expandem o painel de aprovação (link do cliente, registro manual,
 * arquivos). A Pré-Impressão inicia as etapas; quem conclui é o Comercial, quando estiver OK.
 */
import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Collapse, Group, Loader, Modal, Paper, Stack, Text, Textarea } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconCheck, IconChevronDown, IconChevronUp } from '@tabler/icons-react'
import { api } from '@/lib/api'
import AprovacaoEtapaPanel from './AprovacaoEtapaPanel'

type Status = 'PENDENTE' | 'EM_ANDAMENTO' | 'CONCLUIDA'
interface EtapaBoard { etapa: string; status: Status; relevante: boolean; observacao: string | null }

const LABEL: Record<string, string> = { MOCKUP: 'Mockup', ARTE: 'Arte', PADRAO: 'Padrão', FICHA_TECNICA: 'Ficha Técnica' }
const COR: Record<Status, { color: string; label: string }> = {
  PENDENTE: { color: 'gray', label: 'Pendente' },
  EM_ANDAMENTO: { color: 'blue', label: 'Em andamento' },
  CONCLUIDA: { color: 'teal', label: 'Concluída' },
}
const COM_APROVACAO = ['MOCKUP', 'ARTE'] as const

export default function PreImpressaoCard({ pedidoId, onChanged }: { pedidoId: string; onChanged?: () => void }) {
  const base = `/orcamento-grafico/pedidos-proposta/${pedidoId}/board`
  const [etapas, setEtapas] = useState<EtapaBoard[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [alvo, setAlvo] = useState<string | null>(null)
  const [obs, setObs] = useState('')
  const [aberta, setAberta] = useState<string | null>(null)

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

  const total = etapas.filter((e) => e.relevante).length
  const feitas = etapas.filter((e) => e.relevante && e.status === 'CONCLUIDA').length

  return (
    <Paper p="md" withBorder radius="md">
      <Group justify="space-between" mb="sm">
        <Text fw={600}>Pré-impressão</Text>
        {total > 0 && <Badge variant="light" color={feitas === total ? 'teal' : 'blue'}>{feitas}/{total} concluídas</Badge>}
      </Group>
      <Stack gap="xs">
        {etapas.map((e) => {
          const expansivel = (COM_APROVACAO as readonly string[]).includes(e.etapa)
          const open = aberta === e.etapa
          return (
            <Paper key={e.etapa} p="xs" withBorder radius="sm">
              <Group justify="space-between" wrap="nowrap">
                <Group gap="xs">
                  <Text size="sm" fw={500}>{LABEL[e.etapa] ?? e.etapa}</Text>
                  <Badge color={COR[e.status].color} variant="light" size="sm">{COR[e.status].label}</Badge>
                  {!e.relevante && <Badge size="xs" variant="outline" color="gray">opcional</Badge>}
                </Group>
                <Group gap="xs" wrap="nowrap">
                  {e.status === 'EM_ANDAMENTO' && (
                    <Button size="compact-xs" color="teal" leftSection={<IconCheck size={12} />}
                      onClick={() => { setAlvo(e.etapa); setObs('') }}>Concluir</Button>
                  )}
                  {e.status === 'PENDENTE' && <Text size="xs" c="dimmed">Aguardando a Pré-Impressão iniciar</Text>}
                  {expansivel && (
                    <Button size="compact-xs" variant="subtle"
                      rightSection={open ? <IconChevronUp size={12} /> : <IconChevronDown size={12} />}
                      onClick={() => setAberta(open ? null : e.etapa)}>
                      Aprovação
                    </Button>
                  )}
                </Group>
              </Group>
              {expansivel && (
                <Collapse in={open}>
                  <div style={{ paddingTop: 8 }}>
                    <AprovacaoEtapaPanel pedidoId={pedidoId} etapa={e.etapa as 'MOCKUP' | 'ARTE'} mode="PEDIDO"
                      onChanged={() => { void carregar(); onChanged?.() }} />
                  </div>
                </Collapse>
              )}
            </Paper>
          )
        })}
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
