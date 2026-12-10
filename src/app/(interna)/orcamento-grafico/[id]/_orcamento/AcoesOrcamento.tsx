'use client'

/**
 * AcoesOrcamento — ações do ORÇAMENTO (nível 1) na barra do cabeçalho, enxuta:
 *  - "Visualizar Proposta" (ver PDF; enviar ao cliente ou ao representante);
 *  - "Ações" (copiar versão, reaproveitar cálculo, relatório, Ficha Master, solicitação de origem,
 *    amostras, localizar cálculo);
 *  - o passo do status em destaque (Enviar Proposta / Recusar + Aprovar / Converter em pedido).
 * Depois de qualquer mudança de estado chama `onRecarregar`.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Badge, Button, Checkbox, Group, Menu, Modal, NumberInput, Select, Stack, Text, Textarea, TextInput,
} from '@mantine/core'
import {
  IconCheck, IconChevronDown, IconClipboardText, IconCopy, IconDotsVertical, IconFileText, IconPhoto, IconRepeat,
  IconSearch, IconSend, IconShoppingCartPlus, IconX,
} from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'

import { api } from '@/lib/api'
import MenuPropostaComercial from '@/components/comercial/MenuPropostaComercial'
import PedidoOrigemDrawer from '@/components/comercial/PedidoOrigemDrawer'

import AmostrasModal from '../AmostrasModal'
import PreviewFichaMaster from './PreviewFichaMaster'

interface PendenciaTiragem {
  itemId: string
  sequencia: number
  descricao: string | null
  tiragens: number[]
  motivo: 'FALTA_ESCOLHA' | 'TIRAGEM_INEXISTENTE'
}

export interface OrcamentoParaAcoes {
  id: string
  status: string
  clienteNome?: string | null
  quantidade: number
  exigeAmostra?: boolean | null
}

export interface AcoesOrcamentoProps {
  orcamento: OrcamentoParaAcoes
  /** Recarrega o orçamento e as leituras da tela depois de uma mudança de estado. */
  onRecarregar: () => void | Promise<void>
  /** Abre a busca de cálculo (só quando o orçamento é editável). */
  onLocalizarCalculo?: () => void
}

export default function AcoesOrcamento({ orcamento, onRecarregar, onLocalizarCalculo }: AcoesOrcamentoProps) {
  const router = useRouter()
  const id = orcamento.id
  const carregar = onRecarregar

  const [actionLoading, setActionLoading] = useState(false)

  const [recusaModalOpen, setRecusaModalOpen] = useState(false)
  const [motivoRecusa, setMotivoRecusa] = useState('')

  const [escolhaTiragem, setEscolhaTiragem] = useState<PendenciaTiragem[] | null>(null)
  const [tiragensEscolhidas, setTiragensEscolhidas] = useState<Record<string, number>>({})

  const [reaproveitarOpen, setReaproveitarOpen] = useState(false)
  const [reapClienteNome, setReapClienteNome] = useState('')
  const [reapQuantidade, setReapQuantidade] = useState<number | ''>('')
  const [reapObs, setReapObs] = useState('')
  const [reaproveitando, setReaproveitando] = useState(false)

  const [amostrasOpen, setAmostrasOpen] = useState(false)
  const [fichaOpen, setFichaOpen] = useState(false)
  const [origemOpen, setOrigemOpen] = useState(false)

  const handleCopiar = async () => {
    setActionLoading(true)
    try {
      const { data } = await api.post(`/orcamento-grafico/${id}/copiar`)
      notifications.show({ title: 'Copiado', message: `Nova versão V${data.versao} criada.`, color: 'green' })
      router.push(`/orcamento-grafico/${data.id}`)
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao copiar', color: 'red' })
    } finally {
      setActionLoading(false)
    }
  }

  const abrirReaproveitar = () => {
    setReapClienteNome(orcamento.clienteNome ?? '')
    setReapQuantidade(orcamento.quantidade ?? '')
    setReapObs('')
    setReaproveitarOpen(true)
  }

  // Reaproveita o cálculo deste orçamento num NOVO orçamento (repetição).
  const handleReaproveitar = async () => {
    setReaproveitando(true)
    try {
      const payload: Record<string, unknown> = {}
      if (reapClienteNome.trim() && reapClienteNome.trim() !== (orcamento.clienteNome ?? '')) {
        payload.clienteNome = reapClienteNome.trim()
        payload.clienteId = null
      }
      if (typeof reapQuantidade === 'number' && reapQuantidade > 0) payload.quantidade = reapQuantidade
      if (reapObs.trim()) payload.observacoes = reapObs.trim()

      const { data } = await api.post(`/orcamento-grafico/${id}/reaproveitar`, payload)
      const avisos: string[] = Array.isArray(data?.avisos) ? data.avisos : []
      notifications.show({
        title: 'Cálculo reaproveitado',
        message: `Novo orçamento #${data.numero} criado${avisos.length ? ' (com avisos)' : ''}.`,
        color: 'green',
      })
      if (avisos.length) {
        notifications.show({ title: 'Avisos do reaproveitamento', message: avisos.join('\n'), color: 'yellow', autoClose: 9000 })
      }
      setReaproveitarOpen(false)
      router.push(`/orcamento-grafico/${data.id}`)
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao reaproveitar o cálculo.', color: 'red' })
    } finally {
      setReaproveitando(false)
    }
  }

  const handleRelatorio = async () => {
    setActionLoading(true)
    try {
      const { data } = await api.get(`/orcamento-grafico/${id}/relatorio.pdf`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao gerar relatório', color: 'red' })
    } finally {
      setActionLoading(false)
    }
  }

  const handleEnviar = async () => {
    setActionLoading(true)
    try {
      await api.post(`/orcamento-grafico/${id}/enviar`)
      notifications.show({ title: 'Enviado', message: 'Proposta marcada como enviada.', color: 'green' })
      await carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao enviar', color: 'red' })
    } finally {
      setActionLoading(false)
    }
  }

  // Item com mais de uma tiragem: o back pede a tiragem aprovada (code TIRAGEM_OBRIGATORIA).
  const handleAprovar = async (tiragens?: Record<string, number>) => {
    setActionLoading(true)
    try {
      await api.post(`/orcamento-grafico/${id}/aprovar`, tiragens ? { tiragens } : {})
      notifications.show({ title: 'Aprovado', message: 'Orçamento aprovado com sucesso!', color: 'green' })
      setEscolhaTiragem(null)
      await carregar()
    } catch (err: any) {
      const data = err?.response?.data
      if (data?.code === 'TIRAGEM_OBRIGATORIA' && Array.isArray(data.itens)) {
        setEscolhaTiragem(data.itens as PendenciaTiragem[])
        setTiragensEscolhidas((atual) => ({ ...(tiragens ?? {}), ...atual }))
      } else {
        notifications.show({ title: 'Erro', message: data?.message || 'Falha ao aprovar', color: 'red' })
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleRecusar = async () => {
    if (!motivoRecusa.trim()) {
      notifications.show({ title: 'Erro', message: 'Informe o motivo da recusa.', color: 'red' })
      return
    }
    setActionLoading(true)
    try {
      await api.post(`/orcamento-grafico/${id}/recusar`, { motivoRecusa: motivoRecusa.trim() })
      notifications.show({ title: 'Recusado', message: 'Orçamento recusado.', color: 'orange' })
      setRecusaModalOpen(false)
      setMotivoRecusa('')
      await carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao recusar', color: 'red' })
    } finally {
      setActionLoading(false)
    }
  }

  const handleConverter = async () => {
    setActionLoading(true)
    try {
      const { data } = await api.post(`/orcamento-grafico/${id}/converter`)
      notifications.show({
        title: 'Convertido em pedido',
        message: `Pedido ${data?.numeroPedido ?? ''} gerado com ${data?.itensCriados ?? 0} item(ns).`,
        color: 'green',
      })
      await carregar()
    } catch (err: any) {
      const code = err?.response?.data?.code
      const msg =
        code === 'AMOSTRA_PENDENTE' ? 'Amostra exigida e ainda não aprovada. Aprove a amostra antes de converter.'
        : code === 'MARGEM_PENDENTE' ? 'Desconto acima da alçada — aprovação necessária.'
        : code === 'JA_CONVERTIDO' ? 'Este orçamento já foi convertido em pedido.'
        : err?.response?.data?.message || 'Falha ao converter'
      notifications.show({ title: 'Não foi possível converter', message: msg, color: 'red' })
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <>
      <MenuPropostaComercial orcamentoId={id} />

      <Menu shadow="md" position="bottom-end" width={230}>
        <Menu.Target>
          <Button variant="default" leftSection={<IconDotsVertical size={16} />} rightSection={<IconChevronDown size={14} />} loading={actionLoading}>
            Ações
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconCopy size={16} />} onClick={() => void handleCopiar()}>Copiar versão</Menu.Item>
          <Menu.Item leftSection={<IconRepeat size={16} />} onClick={abrirReaproveitar}>Reaproveitar cálculo</Menu.Item>
          {onLocalizarCalculo && (
            <Menu.Item leftSection={<IconSearch size={16} />} onClick={onLocalizarCalculo}>Localizar cálculo</Menu.Item>
          )}
          <Menu.Divider />
          <Menu.Item leftSection={<IconFileText size={16} />} onClick={() => setFichaOpen(true)}>Ficha Master</Menu.Item>
          <Menu.Item leftSection={<IconClipboardText size={16} />} onClick={() => setOrigemOpen(true)}>Solicitação de origem</Menu.Item>
          <Menu.Item leftSection={<IconPhoto size={16} />} onClick={() => setAmostrasOpen(true)}>Amostras</Menu.Item>
          <Menu.Item leftSection={<IconFileText size={16} />} onClick={() => void handleRelatorio()}>Relatório do orçamento</Menu.Item>
        </Menu.Dropdown>
      </Menu>

      {orcamento.status === 'RASCUNHO' && (
        <Button leftSection={<IconSend size={16} />} onClick={handleEnviar} loading={actionLoading}>
          Enviar Proposta
        </Button>
      )}
      {orcamento.status === 'ENVIADO' && (
        <>
          <Button color="red" variant="outline" leftSection={<IconX size={16} />} onClick={() => setRecusaModalOpen(true)} disabled={actionLoading}>
            Recusar
          </Button>
          <Button color="green" leftSection={<IconCheck size={16} />} onClick={() => void handleAprovar()} loading={actionLoading}>
            Aprovar
          </Button>
        </>
      )}
      {orcamento.status === 'APROVADO' && (
        <Button color="teal" leftSection={<IconShoppingCartPlus size={16} />} onClick={handleConverter} loading={actionLoading}>
          Converter em pedido
        </Button>
      )}
      {orcamento.status === 'CONVERTIDO' && (
        <Badge color="teal" variant="light" size="lg">Convertido em pedido</Badge>
      )}

      <PreviewFichaMaster orcamentoId={id} aberto={fichaOpen} onFechar={() => setFichaOpen(false)} />
      <PedidoOrigemDrawer orcamentoId={id} aberto={origemOpen} onFechar={() => setOrigemOpen(false)} />

      <Modal opened={escolhaTiragem !== null} onClose={() => setEscolhaTiragem(null)} title="Tiragem aprovada" centered>
        <Stack gap="sm">
          <Text size="sm">O pedido recebe uma tiragem por item. Escolha qual foi aprovada:</Text>
          {(escolhaTiragem ?? []).map((p) => (
            <Select
              key={p.itemId}
              label={`Item ${p.sequencia} — ${p.descricao ?? 'Sem descrição'}`}
              data={p.tiragens.map((q) => ({ value: String(q), label: q.toLocaleString('pt-BR') }))}
              value={tiragensEscolhidas[p.itemId] != null ? String(tiragensEscolhidas[p.itemId]) : null}
              onChange={(v) => setTiragensEscolhidas((a) => ({ ...a, [p.itemId]: Number(v) }))}
              error={p.motivo === 'TIRAGEM_INEXISTENTE' ? 'Tiragem não existe neste item' : undefined}
              allowDeselect={false}
            />
          ))}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setEscolhaTiragem(null)}>Cancelar</Button>
            <Button
              color="green"
              loading={actionLoading}
              disabled={(escolhaTiragem ?? []).some((p) => tiragensEscolhidas[p.itemId] == null)}
              onClick={() => void handleAprovar(tiragensEscolhidas)}
            >
              Aprovar
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={recusaModalOpen} onClose={() => setRecusaModalOpen(false)} title="Recusar Orçamento" centered>
        <Stack gap="md">
          <Textarea
            label="Motivo da Recusa"
            placeholder="Informe o motivo da recusa..."
            value={motivoRecusa}
            onChange={(e) => setMotivoRecusa(e.currentTarget.value)}
            required
            minRows={3}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setRecusaModalOpen(false)}>Cancelar</Button>
            <Button color="red" onClick={handleRecusar} loading={actionLoading}>Confirmar Recusa</Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={reaproveitarOpen} onClose={() => setReaproveitarOpen(false)} title="Reaproveitar cálculo" centered>
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Cria um orçamento NOVO (número novo) a partir deste, copiando todos os itens e planos e recalculando.
            O orçamento atual fica intacto. Ajuste o que muda na repetição:
          </Text>
          <TextInput
            label="Cliente"
            description="Deixe como está para manter o mesmo cliente"
            value={reapClienteNome}
            onChange={(e) => setReapClienteNome(e.currentTarget.value)}
          />
          <NumberInput
            label="Nova tiragem (quantidade)"
            description="Aplicada a todos os itens. Vazio = mantém a tiragem atual de cada item"
            value={reapQuantidade}
            onChange={(v) => setReapQuantidade(typeof v === 'number' ? v : '')}
            min={1}
            thousandSeparator="."
            decimalSeparator=","
            allowDecimal={false}
          />
          <Textarea
            label="Observações (opcional)"
            placeholder="Ex.: repetição do pedido anterior, nova tiragem..."
            value={reapObs}
            onChange={(e) => setReapObs(e.currentTarget.value)}
            minRows={2}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setReaproveitarOpen(false)} disabled={reaproveitando}>Cancelar</Button>
            <Button color="grape" leftSection={<IconRepeat size={16} />} onClick={handleReaproveitar} loading={reaproveitando}>
              Reaproveitar
            </Button>
          </Group>
        </Stack>
      </Modal>

      <AmostrasModal opened={amostrasOpen} onClose={() => setAmostrasOpen(false)} orcamentoId={id} onMudou={carregar} />
    </>
  )
}

/**
 * Hand-off comercial: override de exigência de amostra por orçamento (PATCH /:id/exige-amostra).
 * Aparece só com o orçamento ENVIADO ou APROVADO, como antes.
 */
export function ExigeAmostraOrcamento({ orcamento, onRecarregar }: AcoesOrcamentoProps) {
  if (!['ENVIADO', 'APROVADO'].includes(orcamento.status)) return null

  const alternar = async (valor: boolean) => {
    try {
      await api.patch(`/orcamento-grafico/${orcamento.id}/exige-amostra`, { exigeAmostra: valor })
      notifications.show({ title: 'Atualizado', message: valor ? 'Amostra passou a ser exigida.' : 'Amostra não exigida.', color: 'blue' })
      await onRecarregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao atualizar', color: 'red' })
    }
  }

  return (
    <Checkbox
      label="Exigir aprovação de amostra antes de produzir"
      checked={orcamento.exigeAmostra === true}
      onChange={(e) => alternar(e.currentTarget.checked)}
    />
  )
}
