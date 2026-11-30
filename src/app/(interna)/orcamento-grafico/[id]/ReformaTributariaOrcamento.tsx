'use client'
/**
 * Reforma Tributária no orçamento: mostra o IBS/CBS aplicado por cima dos itens (configuração da empresa em
 * Configurador → Empresa → aba Fiscal). Com a reforma aplicada, o pedido recebe o valor sem o IBS/CBS e a
 * NF-e soma o tributo por fora; o cliente paga o "Total com IBS/CBS".
 */
import { Alert, Badge, Group, Paper, SimpleGrid, Stack, Table, Text } from '@mantine/core'

interface LinhaReforma {
  aplicado: boolean
  informativo: boolean
  ano: number
  aliquota: number
  creditoMateriais: number
  reducaoCevPerc: number
  valorSemTributo: number
  cbs: number
  ibs: number
  tributo: number
  custo: number
  valorTotal: number
  custoAnterior: number
  valorAnterior: number
}
interface ItemReforma extends LinhaReforma {
  itemId: string
  sequencia: number
  tiragens: Array<LinhaReforma & { quantidade: number }>
}
export interface ReformaOrcamento {
  config: { ano: number; cbs: number; ibsUf: number; ibsMun: number }
  totais: { custo: number; valorTotal: number; custoAnterior: number; valorAnterior: number; cbs: number; ibs: number; tributo: number; creditoMateriais: number }
  itens: ItemReforma[]
}

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function ReformaTributariaOrcamento({ reforma }: { reforma: ReformaOrcamento | null | undefined }) {
  if (!reforma || !reforma.itens?.length) return null
  const t = reforma.totais
  const informativo = reforma.itens.every((i) => i.informativo)
  const semTributo = reforma.itens.reduce((s, i) => s + i.valorSemTributo, 0)
  return (
    <Paper withBorder p="sm">
      <Stack gap="xs">
        <Group justify="space-between">
          <Text fw={600}>Reforma Tributária — IBS/CBS {reforma.config.ano}</Text>
          <Badge variant="light" color={informativo ? 'gray' : 'blue'}>
            {informativo ? 'Informativo (ano de teste)' : `Aplicado · ${(reforma.config.cbs + reforma.config.ibsUf + reforma.config.ibsMun).toLocaleString('pt-BR')}%`}
          </Badge>
        </Group>
        {informativo && (
          <Alert variant="light" color="gray">Em 2026 o IBS/CBS é só informativo: não muda custo nem valor do orçamento.</Alert>
        )}
        <SimpleGrid cols={{ base: 2, md: 5 }}>
          <div><Text size="xs" c="dimmed">Valor sem IBS/CBS</Text><Text fw={600}>{moeda(semTributo)}</Text></div>
          <div><Text size="xs" c="dimmed">CBS</Text><Text fw={600}>{moeda(t.cbs)}</Text></div>
          <div><Text size="xs" c="dimmed">IBS</Text><Text fw={600}>{moeda(t.ibs)}</Text></div>
          <div><Text size="xs" c="dimmed">Crédito dos materiais</Text><Text fw={600}>{moeda(t.creditoMateriais)}</Text></div>
          <div><Text size="xs" c="dimmed">Total com IBS/CBS</Text><Text fw={700} c="blue">{moeda(informativo ? t.valorAnterior : t.valorTotal)}</Text></div>
        </SimpleGrid>
        {!informativo && (
          <Text size="xs" c="dimmed">
            Custo com IBS/CBS: {moeda(t.custo)} (antes {moeda(t.custoAnterior)}). Valor antes da reforma: {moeda(t.valorAnterior)}. O pedido de
            venda recebe o valor sem IBS/CBS e a nota fiscal soma o tributo.
          </Text>
        )}
        <Table fz="xs" verticalSpacing={2}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Item</Table.Th>
              <Table.Th ta="right">Valor antes</Table.Th>
              <Table.Th ta="right">Sem IBS/CBS</Table.Th>
              <Table.Th ta="right">CBS</Table.Th>
              <Table.Th ta="right">IBS</Table.Th>
              <Table.Th ta="right">Total</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {reforma.itens.flatMap((i) => {
              const linhas = [
                <Table.Tr key={i.itemId}>
                  <Table.Td>Item {i.sequencia}</Table.Td>
                  <Table.Td ta="right">{moeda(i.valorAnterior)}</Table.Td>
                  <Table.Td ta="right">{moeda(i.valorSemTributo)}</Table.Td>
                  <Table.Td ta="right">{moeda(i.cbs)}</Table.Td>
                  <Table.Td ta="right">{moeda(i.ibs)}</Table.Td>
                  <Table.Td ta="right" fw={600}>{moeda(i.informativo ? i.valorAnterior : i.valorTotal)}</Table.Td>
                </Table.Tr>,
              ]
              if (i.tiragens.length > 1) {
                for (const tg of i.tiragens) {
                  linhas.push(
                    <Table.Tr key={`${i.itemId}-${tg.quantidade}`}>
                      <Table.Td c="dimmed">↳ tiragem {tg.quantidade.toLocaleString('pt-BR')}</Table.Td>
                      <Table.Td ta="right" c="dimmed">{moeda(tg.valorAnterior)}</Table.Td>
                      <Table.Td ta="right" c="dimmed">{moeda(tg.valorSemTributo)}</Table.Td>
                      <Table.Td ta="right" c="dimmed">{moeda(tg.cbs)}</Table.Td>
                      <Table.Td ta="right" c="dimmed">{moeda(tg.ibs)}</Table.Td>
                      <Table.Td ta="right" c="dimmed">{moeda(tg.informativo ? tg.valorAnterior : tg.valorTotal)}</Table.Td>
                    </Table.Tr>,
                  )
                }
              }
              return linhas
            })}
          </Table.Tbody>
        </Table>
      </Stack>
    </Paper>
  )
}
