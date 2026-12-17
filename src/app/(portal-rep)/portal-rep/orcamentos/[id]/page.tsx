'use client'

import { useCallback, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  Modal,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconArrowLeft, IconCheck, IconCircleCheck, IconEdit, IconTrash, IconX } from '@tabler/icons-react'
import {
  usePortalRepOrcamentoDetalhe,
  useCancelarSolicitacao,
  useAprovarSolicitacao,
  useRecusarSolicitacaoRep,
} from '@/data/hooks/portal-rep-app/usePortalRepOrcamentos'
import { tiragensDaSolicitacao } from '@/data/hooks/portal-rep-app/types'
import { formatarData, formatarMoeda } from '@/components/portal-rep/formatters'
import { SkeletonCard } from '@/components/portal-rep/SkeletonCard'
import AmostrasRepSection from '@/components/portal-rep/AmostrasRepSection'
import LinkAprovacaoRepSection from '@/components/portal-rep/LinkAprovacaoRepSection'
import { CartaoChatComercial } from '@/components/portal-rep/ConversasPortalRep'
import PropostaRepSection from '@/components/portal-rep/PropostaRepSection'
import AlteracoesRepSection from '@/components/portal-rep/AlteracoesRepSection'
import EditarSolicitacaoModal from '@/components/portal-rep/EditarSolicitacaoModal'
import type { StatusSolicitacao } from '@/data/hooks/portal-rep-app/types'

const STATUS_COLORS: Record<StatusSolicitacao, string> = {
  PENDENTE: 'yellow',
  EM_ORCAMENTO: 'indigo',
  PRECIFICADA: 'blue',
  CONVERTIDA: 'green',
  RECUSADA: 'red',
  CANCELADA: 'gray',
}

const STATUS_LABELS: Record<StatusSolicitacao, string> = {
  PENDENTE: 'Pendente',
  EM_ORCAMENTO: 'Em orçamento',
  PRECIFICADA: 'Proposta disponível',
  CONVERTIDA: 'Aprovado',
  RECUSADA: 'Recusado',
  CANCELADA: 'Cancelado',
}

/** Status a partir do qual preços são exibidos */
const STATUS_COM_PRECO: StatusSolicitacao[] = ['PRECIFICADA', 'CONVERTIDA', 'RECUSADA']

export default function OrcamentoDetalhePage() {
  const params = useParams()
  const router = useRouter()
  const id = params.id as string

  const { data: solicitacao, isLoading } = usePortalRepOrcamentoDetalhe(id)
  const cancelarMutation = useCancelarSolicitacao()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [motivoCancel, setMotivoCancel] = useState('')
  const [editarOpen, setEditarOpen] = useState(false)
  const [versaoAlt, setVersaoAlt] = useState(0)

  const exibirPrecos = solicitacao
    ? STATUS_COM_PRECO.includes(solicitacao.status)
    : false
  const tiragens = solicitacao ? tiragensDaSolicitacao(solicitacao) : []
  const aprovarMutation = useAprovarSolicitacao()
  const recusarMutation = useRecusarSolicitacaoRep()
  const [aprovarOpen, setAprovarOpen] = useState(false)
  const [aprovadoPor, setAprovadoPor] = useState('')
  const [recusarOpen, setRecusarOpen] = useState(false)
  const [motivoRecusa, setMotivoRecusa] = useState('')

  const handleAprovar = useCallback(async () => {
    if (!solicitacao || !aprovadoPor.trim()) return
    try {
      const r = await aprovarMutation.mutateAsync({ id: solicitacao.id, aprovadoPor: aprovadoPor.trim() })
      notifications.show({ message: r.message || 'Aprovação registrada.', color: 'green' })
      setAprovarOpen(false)
      setAprovadoPor('')
    } catch (err: any) {
      notifications.show({ message: err?.response?.data?.message || 'Erro ao registrar a aprovação.', color: 'red' })
    }
  }, [solicitacao, aprovadoPor, aprovarMutation])

  const handleRecusar = useCallback(async () => {
    if (!solicitacao || !motivoRecusa.trim()) return
    try {
      await recusarMutation.mutateAsync({ id: solicitacao.id, motivoRecusa: motivoRecusa.trim() })
      notifications.show({ message: 'Recusa registrada.', color: 'orange' })
      setRecusarOpen(false)
      setMotivoRecusa('')
    } catch (err: any) {
      notifications.show({ message: err?.response?.data?.message || 'Erro ao registrar a recusa.', color: 'red' })
    }
  }, [solicitacao, motivoRecusa, recusarMutation])

  const handleCancelar = useCallback(async () => {
    if (!solicitacao) return
    if (motivoCancel.trim().length < 5) {
      notifications.show({ message: 'Informe o motivo (mínimo 5 caracteres).', color: 'orange' })
      return
    }
    try {
      const r = await cancelarMutation.mutateAsync({ id: solicitacao.id, motivo: motivoCancel.trim() })
      notifications.show({
        message: r.resultado === 'CANCELADA'
          ? 'Solicitação cancelada. O Comercial foi avisado.'
          : 'Pedido de cancelamento enviado ao Comercial. Ele vai analisar, pois o pedido já foi gerado.',
        color: 'green',
      })
      router.push('/portal-rep/orcamentos')
    } catch (err: any) {
      notifications.show({
        message: err?.response?.data?.message || 'Erro ao cancelar. Tente novamente.',
        color: 'red',
      })
    } finally {
      setConfirmOpen(false)
    }
  }, [solicitacao, cancelarMutation, router, motivoCancel])

  if (isLoading) {
    return (
      <Stack gap="md" p="md">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={4} />
      </Stack>
    )
  }

  if (!solicitacao) {
    return (
      <Stack gap="md" p="md">
        <Text c="dimmed">Solicitação não encontrada.</Text>
      </Stack>
    )
  }

  return (
    <Stack gap="md" p="md">
      {/* Header com botão voltar */}
      <Group gap="sm">
        <ActionIcon
          variant="subtle"
          onClick={() => router.push('/portal-rep/orcamentos')}
          aria-label="Voltar"
        >
          <IconArrowLeft size={20} />
        </ActionIcon>
        <Title order={3}>Detalhe do Orçamento</Title>
      </Group>

      <EditarSolicitacaoModal solicitacao={solicitacao as never} aberto={editarOpen} onFechar={() => { setEditarOpen(false); setVersaoAlt((v) => v + 1) }} />
      <AlteracoesRepSection solicitacaoId={id} versao={versaoAlt} />
      {/* Card com informações gerais */}
      <Card padding="md">
        <Stack gap="sm">
          <Group justify="space-between" align="flex-start">
            <div>
              <Text size="xs" c="dimmed">
                Cliente
              </Text>
              <Text size="sm" fw={500}>
                {solicitacao.clienteNome || '—'}
              </Text>
            </div>
            <Badge
              color={STATUS_COLORS[solicitacao.status]}
              variant="light"
              size="lg"
            >
              {STATUS_LABELS[solicitacao.status] ?? solicitacao.status}
            </Badge>
          </Group>

          {(solicitacao.numeroOrcamento != null || solicitacao.numeroPedidoProposta != null || solicitacao.numeroPedidoVenda != null) && (
            <Group gap="xs">
              {solicitacao.numeroOrcamento != null && <Badge variant="outline" color="gray">Orçamento nº {solicitacao.numeroOrcamento}</Badge>}
              {solicitacao.numeroPedidoProposta != null && <Badge variant="outline" color="gray">Pedido/Proposta nº {solicitacao.numeroPedidoProposta}</Badge>}
              {solicitacao.numeroPedidoVenda != null && <Badge variant="outline" color="teal">Pedido nº {solicitacao.numeroPedidoVenda}</Badge>}
            </Group>
          )}

          <div>
            <Text size="xs" c="dimmed">
              Data de Criação
            </Text>
            <Text size="sm">{formatarData(solicitacao.criadoEm)}</Text>
          </div>
        </Stack>
      </Card>

      {/* Card com dados da solicitação */}
      <Card padding="md">
        <Stack gap="sm">
          <Group justify="space-between" align="center">
            <Text fw={600} size="sm">
              Dados da Solicitação
            </Text>
            {(solicitacao.status === 'PENDENTE' || solicitacao.status === 'EM_ORCAMENTO') && (
              <Button size="xs" variant="light" leftSection={<IconEdit size={14} />} onClick={() => setEditarOpen(true)}>
                Alterar
              </Button>
            )}
          </Group>

          {solicitacao.produtoNome?.trim() && (
            <div>
              <Text size="xs" c="dimmed">Produto</Text>
              <Text size="sm" fw={600}>{solicitacao.produtoNome}</Text>
            </div>
          )}

          <Group grow align="flex-start">
            <div>
              <Text size="xs" c="dimmed">Tipo de Embalagem</Text>
              <Text size="sm">{solicitacao.tipoEmbalagem}</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                {tiragens.length > 1 ? 'Quantidades (tiragens)' : 'Quantidade'}
              </Text>
              <Group gap={6} mt={2}>
                {tiragens.map((q) => (
                  <Badge key={q} variant="light" color="gray" size="md">
                    {q.toLocaleString('pt-BR')}
                  </Badge>
                ))}
              </Group>
            </div>
          </Group>

          {(solicitacao.medidaLargura || solicitacao.medidaAltura || solicitacao.medidaComprimento) && (
            <div>
              <Text size="xs" c="dimmed">Medidas (mm)</Text>
              <Text size="sm">
                {[
                  solicitacao.medidaLargura && `L: ${solicitacao.medidaLargura}`,
                  solicitacao.medidaAltura && `A: ${solicitacao.medidaAltura}`,
                  solicitacao.medidaComprimento && `C: ${solicitacao.medidaComprimento}`,
                ].filter(Boolean).join(' × ')}
              </Text>
            </div>
          )}

          {solicitacao.numeroCompraCliente?.trim() && (
            <div>
              <Text size="xs" c="dimmed">Nº de compra do cliente</Text>
              <Text size="sm" fw={600}>{solicitacao.numeroCompraCliente}</Text>
            </div>
          )}
          {(solicitacao.programacaoEntrega || solicitacao.dataEntrega) && (
            <div>
              <Text size="xs" c="dimmed">{solicitacao.entregasProgramadas?.length ? 'Entregas programadas' : 'Data de entrega'}</Text>
              <Text size="sm" fw={600}>
                {solicitacao.programacaoEntrega || formatarData(String(solicitacao.dataEntrega))}
              </Text>
            </div>
          )}
          {solicitacao.enderecoEntregaCompleto && (
            <div>
              <Text size="xs" c="dimmed">Local de entrega</Text>
              <Text size="sm">{solicitacao.enderecoEntregaCompleto}</Text>
            </div>
          )}
          {solicitacao.acabamentos && (
            <div>
              <Text size="xs" c="dimmed">Acabamentos</Text>
              <Text size="sm">{solicitacao.acabamentos}</Text>
            </div>
          )}

          {solicitacao.observacoes && (
            <div>
              <Text size="xs" c="dimmed">Observações</Text>
              <Text size="sm">{solicitacao.observacoes}</Text>
            </div>
          )}
          {!!solicitacao.alteracoesRep?.length && (
            <div>
              <Text size="xs" c="dimmed">Alterações feitas por você</Text>
              {[...solicitacao.alteracoesRep].reverse().slice(0, 3).map((a, i) => (
                <Text key={i} size="xs">
                  {formatarData(a.em)}: {a.itens.map((x) => x.rotulo).join(', ')}
                </Text>
              ))}
            </div>
          )}
        </Stack>
      </Card>
      {/* Card de preço */}
      {exibirPrecos && (solicitacao.precoVenda != null || solicitacao.precoUnitario != null) && (
        <Card padding="md">
          <Stack gap="sm">
            <Text fw={600} size="sm">
              Preço
            </Text>
            <Group grow>
              {solicitacao.precoUnitario != null && (
                <div>
                  <Text size="xs" c="dimmed">Preço Unitário</Text>
                  <Text size="sm" fw={500}>{formatarMoeda(solicitacao.precoUnitario)}</Text>
                </div>
              )}
              {solicitacao.precoVenda != null && (
                <div>
                  <Text size="xs" c="dimmed">Preço Total</Text>
                  <Text size="lg" fw={700} c="green">{formatarMoeda(solicitacao.precoVenda)}</Text>
                </div>
              )}
            </Group>
          </Stack>
        </Card>
      )}

      {/* Proposta liberada pelo Comercial: ver PDF e encaminhar ao cliente */}
      <PropostaRepSection solicitacaoId={id} />

      {/* Resposta do cliente: registrar aprovação/recusa e ver a situação */}
      {solicitacao.status === 'PRECIFICADA' && (
        <Card padding="md" withBorder style={{ borderColor: 'var(--mantine-color-blue-5)' }}>
          <Stack gap="sm">
            <Text fw={600} size="sm">O cliente respondeu?</Text>
            <Text size="xs" c="dimmed">
              Depois de enviar a proposta, registre aqui a resposta do cliente. A aprovação gera o pedido para a produção.
            </Text>
            <Group grow>
              <Button color="green" leftSection={<IconCheck size={16} />} onClick={() => setAprovarOpen(true)}>
                Cliente aprovou
              </Button>
              <Button variant="light" color="red" leftSection={<IconX size={16} />} onClick={() => setRecusarOpen(true)}>
                Cliente recusou
              </Button>
            </Group>
          </Stack>
        </Card>
      )}
      {solicitacao.status === 'CONVERTIDA' && (
        <Card padding="md" withBorder style={{ borderColor: 'var(--mantine-color-green-6)' }}>
          <Group gap="sm" wrap="nowrap">
            <IconCircleCheck size={28} color="var(--mantine-color-green-6)" />
            <div>
              <Text fw={600} size="sm" c="green">Orçamento aprovado</Text>
              <Text size="xs" c="dimmed">
                {solicitacao.aprovadaClientePor ? `Aprovado por ${solicitacao.aprovadaClientePor}` : 'Aprovado'}
                {solicitacao.aprovadaClienteEm || solicitacao.convertidaPedidoEm
                  ? ` em ${formatarData((solicitacao.aprovadaClienteEm || solicitacao.convertidaPedidoEm) as string)}`
                  : ''}
                . O pedido segue para a produção.
              </Text>
            </div>
          </Group>
        </Card>
      )}
      {solicitacao.status === 'RECUSADA' && (
        <Card padding="md" withBorder style={{ borderColor: 'var(--mantine-color-red-6)' }}>
          <Text fw={600} size="sm" c="red">Orçamento recusado</Text>
          {solicitacao.motivoRecusa && <Text size="xs" c="dimmed">Motivo: {solicitacao.motivoRecusa}</Text>}
        </Card>
      )}

      <Modal opened={aprovarOpen} onClose={() => setAprovarOpen(false)} title="Cliente aprovou" centered>
        <Stack gap="md">
          <TextInput
            label="Aprovado por (nome de quem aprovou pelo cliente)"
            placeholder="Ex: João da Silva"
            value={aprovadoPor}
            onChange={(e) => setAprovadoPor(e.currentTarget.value)}
            required
          />
          <Group justify="flex-end" gap="sm">
            <Button variant="default" onClick={() => setAprovarOpen(false)}>Cancelar</Button>
            <Button color="green" disabled={!aprovadoPor.trim()} loading={aprovarMutation.isPending} onClick={handleAprovar}>
              Confirmar aprovação
            </Button>
          </Group>
        </Stack>
      </Modal>
      <Modal opened={recusarOpen} onClose={() => setRecusarOpen(false)} title="Cliente recusou" centered>
        <Stack gap="md">
          <Textarea
            label="Motivo da recusa"
            placeholder="Ex: preço acima do esperado"
            value={motivoRecusa}
            onChange={(e) => setMotivoRecusa(e.currentTarget.value)}
            autosize
            minRows={2}
            required
          />
          <Group justify="flex-end" gap="sm">
            <Button variant="default" onClick={() => setRecusarOpen(false)}>Cancelar</Button>
            <Button color="red" disabled={!motivoRecusa.trim()} loading={recusarMutation.isPending} onClick={handleRecusar}>
              Confirmar recusa
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Conversa com o Comercial (com mensagens não lidas) */}
      <CartaoChatComercial solicitacaoId={id} />

      {/* Aprovação de amostra/modelo (quando houver amostras vinculadas) */}
      <AmostrasRepSection solicitacaoId={id} />

      {/* Link de aprovação do cliente (só copiar/enviar; não abre pelo portal) */}
      <LinkAprovacaoRepSection solicitacaoId={id} />

      {/* Cancelar: antes do pedido gerado cancela; depois, pede o cancelamento ao Comercial */}
      {['PENDENTE', 'EM_ORCAMENTO', 'PRECIFICADA', 'CONVERTIDA'].includes(solicitacao.status) && (
        <Button
          color="red"
          variant="light"
          leftSection={<IconTrash size={16} />}
          onClick={() => setConfirmOpen(true)}
          loading={cancelarMutation.isPending}
        >
          {solicitacao.status === 'CONVERTIDA' ? 'Solicitar cancelamento do pedido' : 'Cancelar solicitação'}
        </Button>
      )}

      {/* Modal de confirmação */}
      <Modal
        opened={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirmar Cancelamento"
        centered
      >
        <Stack gap="md">
          <Text size="sm">
            {solicitacao.status === 'CONVERTIDA'
              ? 'O cliente já aprovou e o pedido foi gerado. O Comercial vai analisar o seu pedido de cancelamento (pode já estar em produção).'
              : 'Tem certeza que deseja cancelar esta solicitação? O Comercial será avisado.'}
          </Text>
          <Textarea label="Motivo do cancelamento" withAsterisk autosize minRows={2} maxLength={500}
            value={motivoCancel} onChange={(e) => setMotivoCancel(e.currentTarget.value)} />
          <Group justify="flex-end" gap="sm">
            <Button variant="default" onClick={() => setConfirmOpen(false)}>
              Não, manter
            </Button>
            <Button
              color="red"
              onClick={handleCancelar}
              loading={cancelarMutation.isPending}
            >
              Sim, cancelar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
