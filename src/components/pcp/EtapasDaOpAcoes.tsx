'use client'
/**
 * Aba Etapas da OP com ações de chão: iniciar, apontar produção, apontar perda e finalizar,
 * direto da tela da OP. Usa as mesmas rotas e regras da Programação (permissões por tipo de
 * processo, trava de uma OP por vez na máquina, finalizar só etapa iniciada).
 */
import { useState } from 'react'
import { ActionIcon, Badge, Button, Group, Modal, NumberInput, Select, Stack, Table, Text, Textarea, Tooltip } from '@mantine/core'
import { IconCheck, IconClipboardCheck, IconPlayerPlay, IconTrashX } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'
import { rotuloPlano } from '@/lib/plano-rotulo'

interface Etapa {
  id: string
  sequencia: number
  descricao: string
  status: string
  centroProducao?: { descricao?: string | null; codigo?: string | null } | null
  tempoSetupMinutos: number | string
  tempoOperacaoCalculado: number | string
  tempoEsperaMinutos: number | string
  quantidadeProduzida?: number | string
  quantidadePerda?: number | string
}

const COR_STATUS: Record<string, string> = { PENDENTE: 'gray', EM_ANDAMENTO: 'orange', PAUSADA: 'yellow', CONCLUIDA: 'green' }
const ROTULO_STATUS: Record<string, string> = { PENDENTE: 'Pendente', EM_ANDAMENTO: 'Em andamento', PAUSADA: 'Pausada', CONCLUIDA: 'Concluída' }
const MOTIVOS_PERDA = [
  { value: 'ACERTO', label: 'Acerto' },
  { value: 'REFUGO', label: 'Refugo' },
  { value: 'DEFEITO', label: 'Defeito' },
  { value: 'APARA', label: 'Apara' },
]
const num = (v: unknown) => Number(v) || 0

export default function EtapasDaOpAcoes({
  etapas,
  opBloqueada,
  opCancelada = false,
  onAlterado,
}: {
  etapas: Etapa[]
  /** OP concluída/cancelada: não inicia nem finaliza etapas. */
  opBloqueada: boolean
  /** OP cancelada: nenhuma ação (nem apontamento posterior). */
  opCancelada?: boolean
  onAlterado: () => void
}) {
  const [modal, setModal] = useState<{ etapa: Etapa; tipo: 'PRODUCAO' | 'PERDA' } | null>(null)
  const [qtd, setQtd] = useState<number | string>(0)
  const [motivo, setMotivo] = useState<string | null>(null)
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)

  const erro = (e: any, padrao: string) =>
    notifications.show({ title: 'Não foi possível', message: e?.response?.data?.message || padrao, color: 'red' })

  async function iniciar(e: Etapa) {
    setSalvando(true)
    try {
      await api.patch(`/pcp/etapas/${e.id}/iniciar`, {})
      notifications.show({ title: 'Etapa iniciada', message: rotuloPlano(e.descricao), color: 'green' })
      onAlterado()
    } catch (err) { erro(err, 'Falha ao iniciar a etapa') } finally { setSalvando(false) }
  }

  async function finalizar(e: Etapa) {
    const semInicio = e.status === 'PENDENTE'
    const pergunta = semInicio
      ? `A etapa "${rotuloPlano(e.descricao)}" não foi iniciada.\nFinalizar mesmo assim? (aponte a produção antes, se houver)`
      : `Finalizar a etapa "${rotuloPlano(e.descricao)}"?`
    if (!confirm(pergunta)) return
    setSalvando(true)
    try {
      await api.patch(`/pcp/etapas/${e.id}/concluir`, semInicio ? { encerrarSemInicio: true, quantidadeProduzida: 0 } : {})
      notifications.show({ title: 'Etapa finalizada', message: rotuloPlano(e.descricao), color: 'green' })
      onAlterado()
    } catch (err) { erro(err, 'Falha ao finalizar a etapa') } finally { setSalvando(false) }
  }

  function abrir(etapa: Etapa, tipo: 'PRODUCAO' | 'PERDA') {
    setQtd(0); setMotivo(tipo === 'PERDA' ? 'REFUGO' : null); setObs('')
    setModal({ etapa, tipo })
  }

  async function confirmarApontamento() {
    if (!modal) return
    const q = Number(qtd) || 0
    if (q <= 0) {
      notifications.show({ title: 'Informe a quantidade', message: 'A quantidade deve ser maior que zero.', color: 'orange' })
      return
    }
    setSalvando(true)
    try {
      const posterior = modal.etapa.status === 'PENDENTE' || modal.etapa.status === 'CONCLUIDA'
      await api.post(`/pcp/etapas/${modal.etapa.id}/apontar`, modal.tipo === 'PRODUCAO'
        ? { quantidadeProduzida: q, observacao: obs.trim() || undefined, posterior }
        : { quantidadePerda: q, motivoPerda: motivo || undefined, observacao: obs.trim() || undefined, posterior })
      notifications.show({
        title: modal.tipo === 'PRODUCAO' ? 'Produção apontada' : 'Perda apontada',
        message: `${q.toLocaleString('pt-BR')} — ${rotuloPlano(modal.etapa.descricao)}`,
        color: 'green',
      })
      setModal(null)
      onAlterado()
    } catch (err) { erro(err, 'Falha ao registrar o apontamento') } finally { setSalvando(false) }
  }

  if (!etapas?.length) return <Text c="dimmed" ta="center">Nenhuma etapa</Text>

  return (
    <>
      <Table striped highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Seq</Table.Th>
            <Table.Th>Operação</Table.Th>
            <Table.Th>Centro</Table.Th>
            <Table.Th>Setup (min)</Table.Th>
            <Table.Th>Operação (min)</Table.Th>
            <Table.Th>Produzido</Table.Th>
            <Table.Th>Perda</Table.Th>
            <Table.Th>Status</Table.Th>
            {!opCancelada && <Table.Th>Ações</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {etapas.map((e) => {
            const emCurso = e.status === 'EM_ANDAMENTO' || e.status === 'PAUSADA'
            return (
              <Table.Tr key={e.id}>
                <Table.Td>{e.sequencia}</Table.Td>
                <Table.Td>{rotuloPlano(e.descricao)}</Table.Td>
                <Table.Td>{e.centroProducao?.descricao || '—'}</Table.Td>
                <Table.Td>{num(e.tempoSetupMinutos)}</Table.Td>
                <Table.Td>{num(e.tempoOperacaoCalculado)}</Table.Td>
                <Table.Td>{num(e.quantidadeProduzida).toLocaleString('pt-BR')}</Table.Td>
                <Table.Td c={num(e.quantidadePerda) > 0 ? 'red' : undefined}>{num(e.quantidadePerda).toLocaleString('pt-BR')}</Table.Td>
                <Table.Td><Badge size="sm" color={COR_STATUS[e.status] || 'gray'}>{ROTULO_STATUS[e.status] || e.status}</Badge></Table.Td>
                {!opCancelada && (
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      {!opBloqueada && (e.status === 'PENDENTE' || e.status === 'PAUSADA') && (
                        <Tooltip label={e.status === 'PAUSADA' ? 'Retomar' : 'Iniciar'}>
                          <ActionIcon size="sm" variant="light" color="green" loading={salvando} onClick={() => iniciar(e)}>
                            <IconPlayerPlay size={14} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      <Tooltip label={emCurso ? 'Apontar produção' : 'Apontar produção (posterior)'}>
                        <ActionIcon size="sm" variant="light" color="blue" onClick={() => abrir(e, 'PRODUCAO')}>
                          <IconClipboardCheck size={14} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label={emCurso ? 'Apontar perda' : 'Apontar perda (posterior)'}>
                        <ActionIcon size="sm" variant="light" color="red" onClick={() => abrir(e, 'PERDA')}>
                          <IconTrashX size={14} />
                        </ActionIcon>
                      </Tooltip>
                      {!opBloqueada && (emCurso || e.status === 'PENDENTE') && (
                        <Tooltip label={emCurso ? 'Finalizar etapa' : 'Finalizar sem ter iniciado'}>
                          <ActionIcon size="sm" variant="light" color="teal" loading={salvando} onClick={() => finalizar(e)}>
                            <IconCheck size={14} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                    </Group>
                  </Table.Td>
                )}
              </Table.Tr>
            )
          })}
        </Table.Tbody>
      </Table>

      <Modal
        opened={!!modal}
        onClose={() => setModal(null)}
        title={modal ? `${modal.tipo === 'PRODUCAO' ? 'Apontar produção' : 'Apontar perda'} — ${rotuloPlano(modal.etapa.descricao)}` : ''}
        centered
      >
        <Stack gap="sm">
          {modal && (modal.etapa.status === 'PENDENTE' || modal.etapa.status === 'CONCLUIDA') && (
            <Text size="xs" c="orange">
              Apontamento posterior: a etapa está {modal.etapa.status === 'CONCLUIDA' ? 'concluída' : 'não iniciada'}. O status dela não muda e o registro fica no histórico da OP.
            </Text>
          )}
          {modal && (
            <Text size="xs" c="dimmed">
              Já produzido: {num(modal.etapa.quantidadeProduzida).toLocaleString('pt-BR')} · Perda: {num(modal.etapa.quantidadePerda).toLocaleString('pt-BR')}
            </Text>
          )}
          <NumberInput label="Quantidade" min={0} value={qtd} onChange={setQtd} thousandSeparator="." decimalSeparator="," autoFocus />
          {modal?.tipo === 'PERDA' && (
            <Select label="Motivo da perda" data={MOTIVOS_PERDA} value={motivo} onChange={setMotivo} allowDeselect={false} comboboxProps={{ withinPortal: true }} />
          )}
          <Textarea label="Observação" autosize minRows={2} value={obs} onChange={(ev) => setObs(ev.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModal(null)}>Cancelar</Button>
            <Button color={modal?.tipo === 'PERDA' ? 'red' : 'blue'} loading={salvando} onClick={confirmarApontamento}>Registrar</Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
