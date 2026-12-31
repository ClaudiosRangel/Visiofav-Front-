'use client'

/**
 * Itens do orçamento de um Pedido/Proposta, com a situação dos dados da OP, para gerar a OP por item
 * direto da tela de Pedidos em Andamento. Abre o formulário "Dados da OP" (entrega, prioridade, faca, cartão).
 */
import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Group, Loader, Paper, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'
import DadosOpModal from './DadosOpModal'

interface ItemPedido {
  itemId: string
  sequencia: number
  descricao: string | null
  quantidade: number
  dadosInformados: boolean
  pendencias: string[]
  op: { id: string; numero: number; status: string } | null
  variacao?: boolean
  versaoProducao?: boolean
  precisaCalcular?: boolean
}

export default function ItensOpPedido({ pedidoId, onMudou }: { pedidoId: string; onMudou?: () => void }) {
  const [itens, setItens] = useState<ItemPedido[] | null>(null)
  const [semOrcamento, setSemOrcamento] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get<{ orcamentoId: string | null; itens: ItemPedido[] }>(`/pcp/dados-op/pedido/${pedidoId}/itens`)
      setSemOrcamento(!data.orcamentoId)
      setItens(data.itens)
      setErro(null)
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível carregar os itens.')
    }
  }, [pedidoId])

  useEffect(() => { void carregar() }, [carregar])

  async function imprimirOp(opId: string) {
    try {
      const res = await api.get(`/ordens-producao/${opId}/pdf-gerado`, { responseType: 'blob' })
      window.open(URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' })), '_blank')
    } catch (e: any) {
      notifications.show({ color: 'red', message: e?.response?.data?.message || 'Não foi possível gerar o PDF da OP.' })
    }
  }
  if (erro) return <Text size="sm" c="red">{erro}</Text>
  if (!itens) return <Loader size="sm" />
  if (semOrcamento) return <Text size="sm" c="dimmed">Este pedido ainda não tem orçamento. Gere o orçamento primeiro.</Text>
  if (itens.length === 0) return <Text size="sm" c="dimmed">O orçamento não tem itens.</Text>

  return (
    <Stack gap="xs">
      <Text size="xs" c="dimmed">
        Informe os dados de cada item (entrega, prioridade, faca e cartão) e gere a OP. Também é possível gerar pela tela do orçamento: os dados são os mesmos.
      </Text>
      {itens.map((i) => (
        <Paper key={i.itemId} withBorder p="sm" radius="md">
          <Group justify="space-between" wrap="nowrap">
            <div style={{ minWidth: 0 }}>
              <Text fw={600} size="sm" truncate="end">{i.variacao ? 'Variação' : i.versaoProducao ? 'Item (versão de produção)' : 'Item'} {i.sequencia}{i.descricao ? ` · ${i.descricao}` : ''}</Text>
              <Text size="xs" c="dimmed">{i.quantidade.toLocaleString('pt-BR')} un</Text>
            </div>
            <Group gap="xs" wrap="nowrap">
              {i.op
                ? <Badge color="green" variant="light">OP {i.op.numero} · {i.op.status}</Badge>
                : i.precisaCalcular
                  ? <Badge color="orange" variant="light">Recalcule a variação no editor</Badge>
                : i.pendencias.length > 0
                  ? <Badge color="orange" variant="light">Faltam: {i.pendencias.join(', ')}</Badge>
                  : <Badge color="teal" variant="light">Dados prontos</Badge>}
              {i.op && (
                <Button size="compact-sm" variant="light" onClick={() => void imprimirOp(i.op!.id)}>Imprimir OP</Button>
              )}
              <Button size="compact-sm" variant={i.op ? 'default' : 'filled'} onClick={() => setAberto(i.itemId)}>
                {i.op ? 'Dados / Reemitir' : 'Dados e gerar OP'}
              </Button>
            </Group>
          </Group>
        </Paper>
      ))}
      <DadosOpModal
        itemId={aberto}
        aberto={!!aberto}
        onClose={() => setAberto(null)}
        onMudou={() => { void carregar(); onMudou?.() }}
      />
    </Stack>
  )
}
