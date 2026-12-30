'use client'
/**
 * Verificação obrigatória da Pré-impressão: a faca e a arte do pedido são novas, existentes ou alteração?
 *
 * Quando o produto já tem faca e arte cadastradas (repetição), elas aparecem aqui para conferência.
 * O "Verificado" grava quem conferiu e quando; sem ele o Comercial não conclui a etapa dele.
 * `editavel=false` (Pedido/Proposta, PCP) mostra só a situação, sem ações.
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Group, Image, Loader, Modal, Paper, SegmentedControl, SimpleGrid, Stack, Text, Textarea } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconAlertTriangle, IconArrowBackUp, IconCircleCheck, IconPhotoOff } from '@tabler/icons-react'
import { api } from '@/lib/api'

type Situacao = 'NOVA' | 'EXISTENTE' | 'ALTERACAO'
interface Existente {
  produtoCodigo: string
  produtoNome: string
  imagemFaca: string | null
  matriz: string | null
  arte: string | null
  arteRevisao: number | null
}
interface Dados {
  verificada: boolean
  verificadaEm: string | null
  verificadaPorNome: string | null
  verificacao: { faca: Situacao; arte: Situacao; observacao: string | null } | null
  sugestao: { faca: Situacao | null; arte: Situacao | null }
  existente: Existente | null
  facaDoPedido: string | null
  numeroMatriz: string | null
}

const OPCOES = [
  { value: 'NOVA', label: 'Nova' },
  { value: 'EXISTENTE', label: 'Existente' },
  { value: 'ALTERACAO', label: 'Alteração' },
]
const ROTULO: Record<Situacao, string> = { NOVA: 'nova', EXISTENTE: 'existente', ALTERACAO: 'alteração' }

function erroDe(e: unknown, padrao: string) {
  return (e as { response?: { data?: { message?: string } } }).response?.data?.message || padrao
}

function Miniatura({ src, rotulo }: { src: string | null; rotulo: string }) {
  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">{rotulo}</Text>
      {src ? (
        <Image src={src} alt={rotulo} h={150} fit="contain" radius="sm" p={4}
          style={{ border: '1px solid var(--mantine-color-default-border)', background: 'var(--mantine-color-default)' }} />
      ) : (
        <Group justify="center" h={150} style={{ border: '1px dashed var(--mantine-color-default-border)', borderRadius: 6 }}>
          <IconPhotoOff size={22} opacity={0.5} />
        </Group>
      )}
    </Stack>
  )
}

export default function PreImpressaoVerificacaoPanel({
  pedidoId, editavel, onChanged,
}: { pedidoId: string; editavel: boolean; onChanged?: () => void }) {
  const [dados, setDados] = useState<Dados | null>(null)
  const [faca, setFaca] = useState<Situacao | null>(null)
  const [arte, setArte] = useState<Situacao | null>(null)
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [desfazer, setDesfazer] = useState(false)
  const [motivo, setMotivo] = useState('')

  const carregar = useCallback(() => {
    api.get(`/orcamento-grafico/pedidos-proposta/${pedidoId}/pre-impressao/verificacao`)
      .then((r) => {
        const d = r.data as Dados
        setDados(d)
        setFaca(d.verificacao?.faca ?? d.sugestao.faca ?? (d.existente?.imagemFaca ? 'EXISTENTE' : null))
        setArte(d.verificacao?.arte ?? d.sugestao.arte ?? (d.existente?.arte ? 'EXISTENTE' : null))
        setObs(d.verificacao?.observacao ?? '')
      })
      .catch(() => setDados(null))
  }, [pedidoId])

  useEffect(() => { carregar() }, [carregar])

  async function verificar() {
    setSalvando(true)
    try {
      await api.post(`/orcamento-grafico/pedidos-proposta/${pedidoId}/pre-impressao/verificar`, { faca, arte, observacao: obs || undefined })
      notifications.show({ color: 'green', message: 'Pré-impressão verificada. O Comercial já pode concluir a etapa dele.' })
      carregar()
      onChanged?.()
    } catch (e) {
      notifications.show({ color: 'red', title: 'Não foi possível', message: erroDe(e, 'Falha ao registrar a verificação.') })
    } finally {
      setSalvando(false)
    }
  }

  async function confirmarDesfazer() {
    setSalvando(true)
    try {
      await api.post(`/orcamento-grafico/pedidos-proposta/${pedidoId}/pre-impressao/desfazer-verificacao`, { motivo })
      notifications.show({ color: 'orange', message: 'Verificação desfeita.' })
      setDesfazer(false)
      setMotivo('')
      carregar()
      onChanged?.()
    } catch (e) {
      notifications.show({ color: 'red', title: 'Não foi possível', message: erroDe(e, 'Falha ao desfazer.') })
    } finally {
      setSalvando(false)
    }
  }

  if (!dados) return <Loader size="sm" />

  const ex = dados.existente
  return (
    <Paper p="md" radius="md" withBorder>
      <Stack gap="sm">
        <Group justify="space-between">
          <Text fw={700}>Verificação da Pré-impressão (faca e arte)</Text>
          {dados.verificada ? (
            <Badge color="green" leftSection={<IconCircleCheck size={12} />}>Verificada</Badge>
          ) : (
            <Badge color="yellow" leftSection={<IconAlertTriangle size={12} />}>Aguardando verificação</Badge>
          )}
        </Group>

        {dados.verificada && dados.verificacao && (
          <Text size="sm">
            Faca <b>{ROTULO[dados.verificacao.faca]}</b> · arte <b>{ROTULO[dados.verificacao.arte]}</b>
            {dados.verificacao.observacao ? ` · ${dados.verificacao.observacao}` : ''}
            {' — '}por {dados.verificadaPorNome ?? '—'}
            {dados.verificadaEm ? ` em ${new Date(dados.verificadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
          </Text>
        )}

        {ex ? (
          <>
            <Text size="sm" c="dimmed">
              Já cadastrado no produto {ex.produtoCodigo} — {ex.produtoNome}
              {ex.matriz ? ` · matriz ${ex.matriz}` : ''}{ex.arteRevisao ? ` · arte revisão ${ex.arteRevisao}` : ''}
            </Text>
            <SimpleGrid cols={{ base: 1, sm: 3 }}>
              <Miniatura src={ex.imagemFaca} rotulo="Faca cadastrada no produto" />
              <Miniatura src={ex.arte} rotulo="Arte aprovada do produto" />
              <Miniatura src={dados.facaDoPedido} rotulo="Faca deste pedido" />
            </SimpleGrid>
          </>
        ) : (
          <Text size="sm" c="dimmed">Produto sem faca ou arte cadastradas (produto novo ou ainda provisório).</Text>
        )}

        {editavel && !dados.verificada && (
          <Stack gap="xs">
            <Group gap="lg" align="flex-end" wrap="wrap">
              <Stack gap={4}>
                <Text size="sm" fw={500}>Faca</Text>
                <SegmentedControl data={OPCOES} value={faca ?? ''} onChange={(v) => setFaca(v as Situacao)} />
              </Stack>
              <Stack gap={4}>
                <Text size="sm" fw={500}>Arte</Text>
                <SegmentedControl data={OPCOES} value={arte ?? ''} onChange={(v) => setArte(v as Situacao)} />
              </Stack>
            </Group>
            <Textarea placeholder="Observação (opcional)" autosize minRows={1} value={obs} onChange={(e) => setObs(e.currentTarget.value)} />
            <Group justify="flex-end">
              <Button color="green" leftSection={<IconCircleCheck size={16} />} disabled={!faca || !arte} loading={salvando} onClick={() => void verificar()}>
                Verificado
              </Button>
            </Group>
          </Stack>
        )}

        {editavel && dados.verificada && (
          <Group justify="flex-end">
            <Button size="xs" variant="subtle" color="orange" leftSection={<IconArrowBackUp size={14} />} onClick={() => setDesfazer(true)}>
              Desfazer verificação
            </Button>
          </Group>
        )}

        {!editavel && !dados.verificada && (
          <Alert color="yellow" variant="light" p="xs">
            O Comercial só conclui a etapa dele depois que a Pré-impressão verificar a faca e a arte.
          </Alert>
        )}
      </Stack>

      <Modal opened={desfazer} onClose={() => setDesfazer(false)} title="Desfazer verificação" centered size="sm">
        <Stack gap="sm">
          <Textarea label="Motivo" required autosize minRows={2} value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDesfazer(false)}>Cancelar</Button>
            <Button color="orange" disabled={motivo.trim().length < 5} loading={salvando} onClick={() => void confirmarDesfazer()}>Desfazer</Button>
          </Group>
        </Stack>
      </Modal>
    </Paper>
  )
}
