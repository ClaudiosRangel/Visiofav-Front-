'use client'

/**
 * Orçamento em MODO PRODUÇÃO: faixa no topo de todas as telas do orçamento (orçamento, item, plano e Editor de
 * Cálculo) quando o orçamento é a versão de produção de um pedido. Só aparece nesses orçamentos; nos demais,
 * nada muda. Na tela de um item, oferece comparar com o item aprovado.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'next/navigation'
import { Alert, Button, Drawer, Group, Loader, Center, Table, Text } from '@mantine/core'
import { IconTool, IconScale } from '@tabler/icons-react'
import { api } from '@/lib/api'

interface Modo {
  producao: boolean
  pedidoId?: string | null
  pedidoNumero?: number | null
  orcamentoAprovado?: { id: string; numero: number | null } | null
  itens?: Array<{ itemId: string; itemOrigemId: string; versaoProducao: boolean }>
}
interface Comparacao { campo: string; rotulo: string; origem: string | null; variacao: string | null; diferente: boolean }

export default function OrcamentoLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ id: string; itemId?: string }>()
  const [modo, setModo] = useState<Modo | null>(null)
  const [comparar, setComparar] = useState<Comparacao[] | null>(null)
  const [aberto, setAberto] = useState(false)

  useEffect(() => {
    let cancelado = false
    if (!params?.id) return
    api.get<Modo>(`/pcp/pedidos-andamento/orcamento/${params.id}/modo-producao`)
      .then(({ data }) => { if (!cancelado) setModo(data) })
      .catch(() => { if (!cancelado) setModo(null) })
    return () => { cancelado = true }
  }, [params?.id])

  const item = modo?.itens?.find((i) => i.itemId === params?.itemId)

  async function abrirComparacao() {
    if (!modo?.pedidoId || !item) return
    setAberto(true)
    setComparar(null)
    try {
      const { data } = await api.get<Comparacao[]>(`/pcp/pedidos-andamento/${modo.pedidoId}/variacoes/${item.itemId}/comparar`)
      setComparar(data)
    } catch {
      setComparar([])
    }
  }

  return (
    <>
      {modo?.producao && (
        <Alert color="indigo" variant="filled" radius={0} p="xs" icon={<IconTool size={18} />} mb="sm">
          <Group justify="space-between" wrap="wrap" gap="xs">
            <Text size="sm" c="white">
              MODO PRODUÇÃO: as alterações valem só para a OP
              {modo.pedidoNumero != null ? ` do pedido ${modo.pedidoNumero}` : ''}.
              {' '}O orçamento aprovado{modo.orcamentoAprovado?.numero != null ? ` nº ${modo.orcamentoAprovado.numero}` : ''} não muda.
            </Text>
            <Group gap="xs">
              {item && (
                <Button size="compact-sm" variant="white" color="indigo" leftSection={<IconScale size={14} />} onClick={() => void abrirComparacao()}>
                  Comparar com o orçado
                </Button>
              )}
              {modo.orcamentoAprovado && (
                <Button size="compact-sm" variant="white" color="indigo" component="a" target="_blank" rel="noreferrer"
                  href={`/orcamento-grafico/${modo.orcamentoAprovado.id}`}>
                  Ver orçamento aprovado
                </Button>
              )}
            </Group>
          </Group>
        </Alert>
      )}
      {children}
      <Drawer opened={aberto} onClose={() => setAberto(false)} position="right" size="lg" title="Orçado × produção">
        {comparar == null ? <Center p="lg"><Loader size="sm" /></Center> : comparar.length === 0 ? (
          <Text size="sm" c="dimmed">Não foi possível comparar este item.</Text>
        ) : (
          <Table withTableBorder verticalSpacing={6}>
            <Table.Thead>
              <Table.Tr><Table.Th>Campo</Table.Th><Table.Th>Orçado</Table.Th><Table.Th>Produção</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {comparar.map((c) => (
                <Table.Tr key={c.campo} style={c.diferente ? { background: 'var(--mantine-color-orange-light)' } : undefined}>
                  <Table.Td><Text size="sm">{c.rotulo}</Text></Table.Td>
                  <Table.Td><Text size="sm">{c.origem ?? '—'}</Text></Table.Td>
                  <Table.Td><Text size="sm" fw={c.diferente ? 600 : 400}>{c.variacao ?? '—'}</Text></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Drawer>
    </>
  )
}
