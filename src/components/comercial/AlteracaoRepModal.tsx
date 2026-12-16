'use client'
/**
 * Tela de decisão do Comercial sobre uma alteração pedida pelo representante
 * (orçamento já iniciado ou Pedido/Proposta já liberado). Aceitar aplica; recusar exige o motivo.
 * O representante é avisado da resposta; tudo fica registrado no histórico.
 */
import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Collapse, Group, Loader, Modal, Stack, Table, Text, Textarea, Timeline } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { IconCheck, IconClock, IconHistory, IconX } from '@tabler/icons-react'
import { api } from '@/lib/api'

export interface AlteracaoRep {
  id: string
  status: 'PENDENTE' | 'ACEITA' | 'RECUSADA' | 'CANCELADA'
  alteracoes: Array<{ campo: string; rotulo: string; antes: string; depois: string }>
  motivoRecusa?: string | null
  decididoPorNome?: string | null
  decididoEm?: string | null
  criadoEm: string
  clienteNome?: string | null
  produto?: string | null
  representante?: string | null
  numeroPedido?: number | null
  numeroOrcamento?: number | null
  statusSolicitacao?: string | null
}

interface Log { id: string; evento: string; ator: string; atorNome: string | null; detalhes: string | null; criadoEm: string }

const COR: Record<string, string> = { PENDENTE: 'orange', ACEITA: 'teal', RECUSADA: 'red', CANCELADA: 'gray' }
const ROTULO: Record<string, string> = { PENDENTE: 'Aguardando decisão', ACEITA: 'Aceita', RECUSADA: 'Não aceita', CANCELADA: 'Cancelada pelo representante' }
const EVENTO: Record<string, string> = {
  CRIADA: 'Alteração solicitada', ACEITA: 'Alteração aceita', RECUSADA: 'Alteração recusada', CANCELADA: 'Cancelada', ERRO: 'Erro ao aplicar',
}

export const quando = (iso?: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export default function AlteracaoRepModal({
  alteracao, aberto, onFechar, onDecidido,
}: { alteracao: AlteracaoRep | null; aberto: boolean; onFechar: () => void; onDecidido?: () => void }) {
  const celular = useMediaQuery('(max-width: 48em)')
  const [recusando, setRecusando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [logs, setLogs] = useState<Log[] | null>(null)
  const [verLogs, setVerLogs] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setRecusando(false); setMotivo(''); setErro(null); setLogs(null); setVerLogs(false)
  }, [aberto, alteracao?.id])

  useEffect(() => {
    if (!aberto || !verLogs || !alteracao || logs) return
    api.get(`/orcamento-grafico/alteracoes-rep/${alteracao.id}/logs`).then(({ data }) => setLogs(data)).catch(() => setLogs([]))
  }, [aberto, verLogs, alteracao, logs])

  if (!alteracao) return null
  const pendente = alteracao.status === 'PENDENTE'

  async function decidir(decisao: 'ACEITAR' | 'RECUSAR') {
    if (!alteracao) return
    if (decisao === 'RECUSAR' && motivo.trim().length < 5) { setErro('Informe o motivo (mínimo 5 caracteres).'); return }
    setSalvando(true); setErro(null)
    try {
      await api.post(`/orcamento-grafico/alteracoes-rep/${alteracao.id}/decidir`, { decisao, motivo: motivo.trim() || undefined })
      notifications.show({
        color: decisao === 'ACEITAR' ? 'green' : 'orange',
        message: decisao === 'ACEITAR'
          ? 'Alteração aceita e aplicada. O representante foi avisado. Revise o cálculo, se necessário.'
          : 'Alteração não aceita. O representante foi avisado com o motivo.',
      })
      onDecidido?.()
      onFechar()
    } catch (e: unknown) {
      setErro((e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Não foi possível registrar a decisão.')
    } finally { setSalvando(false) }
  }

  return (
    <Modal opened={aberto} onClose={onFechar} size="lg" centered fullScreen={!!celular}
      title={<Group gap="xs"><Text fw={700}>Alteração pedida pelo representante</Text><Badge color={COR[alteracao.status]} variant="light">{ROTULO[alteracao.status]}</Badge></Group>}>
      <Stack gap="md">
        <Group gap="lg" wrap="wrap">
          {alteracao.clienteNome && <div><Text size="xs" c="dimmed">Cliente</Text><Text size="sm" fw={600}>{alteracao.clienteNome}</Text></div>}
          {alteracao.produto && <div><Text size="xs" c="dimmed">Produto</Text><Text size="sm">{alteracao.produto}</Text></div>}
          {alteracao.representante && <div><Text size="xs" c="dimmed">Representante</Text><Text size="sm">{alteracao.representante}</Text></div>}
          {alteracao.numeroPedido != null && <div><Text size="xs" c="dimmed">Pedido/Proposta</Text><Text size="sm">nº {alteracao.numeroPedido}</Text></div>}
          {alteracao.numeroOrcamento != null && <div><Text size="xs" c="dimmed">Orçamento</Text><Text size="sm">nº {alteracao.numeroOrcamento}</Text></div>}
          <div><Text size="xs" c="dimmed">Pedido em</Text><Text size="sm">{quando(alteracao.criadoEm)}</Text></div>
        </Group>

        <Table withTableBorder withColumnBorders verticalSpacing={6} fz="sm">
          <Table.Thead>
            <Table.Tr><Table.Th>Campo</Table.Th><Table.Th>Hoje</Table.Th><Table.Th>Solicitado</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {alteracao.alteracoes.map((a, i) => (
              <Table.Tr key={i}>
                <Table.Td fw={600}>{a.rotulo}</Table.Td>
                <Table.Td c="dimmed" style={{ wordBreak: 'break-word' }}>{a.antes || '—'}</Table.Td>
                <Table.Td fw={600} style={{ wordBreak: 'break-word' }}>{a.depois || '—'}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>

        {pendente ? (
          <>
            {alteracao.statusSolicitacao && !['PENDENTE', 'EM_ORCAMENTO'].includes(alteracao.statusSolicitacao) && (
              <Alert color="orange" variant="light">
                O orçamento já foi precificado ou encerrado: não dá mais para aceitar. Recuse informando o motivo.
              </Alert>
            )}
            {recusando && (
              <Textarea label="Motivo de não aceitar (o representante vai ler)" withAsterisk autosize minRows={2} maxLength={500}
                value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
            )}
            {erro && <Alert color="red" p="xs">{erro}</Alert>}
            <Group justify="flex-end" gap="sm">
              {!recusando ? (
                <>
                  <Button variant="light" color="red" leftSection={<IconX size={16} />} onClick={() => setRecusando(true)}>Não aceitar</Button>
                  <Button color="teal" leftSection={<IconCheck size={16} />} loading={salvando} onClick={() => void decidir('ACEITAR')}
                    disabled={!!alteracao.statusSolicitacao && !['PENDENTE', 'EM_ORCAMENTO'].includes(alteracao.statusSolicitacao)}>
                    Aceitar alteração
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="default" onClick={() => { setRecusando(false); setErro(null) }}>Voltar</Button>
                  <Button color="red" loading={salvando} onClick={() => void decidir('RECUSAR')}>Confirmar: não aceitar</Button>
                </>
              )}
            </Group>
          </>
        ) : (
          <Alert color={COR[alteracao.status]} variant="light" icon={alteracao.status === 'ACEITA' ? <IconCheck size={16} /> : <IconClock size={16} />}>
            {ROTULO[alteracao.status]}{alteracao.decididoPorNome ? ` por ${alteracao.decididoPorNome}` : ''}{alteracao.decididoEm ? ` em ${quando(alteracao.decididoEm)}` : ''}.
            {alteracao.motivoRecusa ? <Text size="sm" mt={4}>Motivo: {alteracao.motivoRecusa}</Text> : null}
          </Alert>
        )}

        <div>
          <Button variant="subtle" size="xs" leftSection={<IconHistory size={14} />} onClick={() => setVerLogs((v) => !v)}>
            {verLogs ? 'Ocultar histórico' : 'Ver histórico (logs)'}
          </Button>
          <Collapse in={verLogs}>
            {!logs ? <Loader size="xs" mt="xs" /> : (
              <Timeline active={logs.length} bulletSize={14} lineWidth={2} mt="xs">
                {logs.map((l) => (
                  <Timeline.Item key={l.id} title={<Text size="sm" fw={600}>{EVENTO[l.evento] ?? l.evento}</Text>}>
                    <Text size="xs" c="dimmed">{l.atorNome || l.ator} · {quando(l.criadoEm)}</Text>
                    {l.detalhes && <Text size="xs" style={{ wordBreak: 'break-word' }}>{l.detalhes}</Text>}
                  </Timeline.Item>
                ))}
              </Timeline>
            )}
          </Collapse>
        </div>
      </Stack>
    </Modal>
  )
}
