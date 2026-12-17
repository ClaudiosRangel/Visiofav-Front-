'use client'

/** Histórico do título: quem fez o quê, quando, valor anterior → novo, motivo e quem autorizou. */
import { useQuery } from '@tanstack/react-query'
import { Badge, Loader, Modal, Stack, Table, Text, Timeline } from '@mantine/core'
import { api } from '@/lib/api'

const ROTULO: Record<string, string> = {
  dataVencimento: 'Vencimento', valor: 'Valor', status: 'Situação', descricao: 'Descrição', valorPago: 'Valor pago', valorRecebido: 'Valor recebido',
  dataPagamento: 'Data do pagamento', dataRecebimento: 'Data do recebimento', descontoBaixa: 'Desconto', jurosBaixa: 'Juros', multaBaixa: 'Multa',
  tarifaBaixa: 'Tarifa', formaPagamento: 'Forma', numeroDocumento: 'Nº documento', fornecedorId: 'Fornecedor', clienteId: 'Cliente',
  categoriaId: 'Categoria', centroCustoId: 'Centro de custo', contaFinanceiraId: 'Conta', substituidoPorId: 'Substituído por',
}

function fmt(v: unknown) {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
  if (typeof v === 'number') return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return String(v)
}

export function HistoricoTituloModal({ tipo, tituloId, onClose }: { tipo: 'PAGAR' | 'RECEBER'; tituloId: string | null; onClose: () => void }) {
  const q = useQuery<any[]>({
    queryKey: ['historico-titulo', tipo, tituloId],
    queryFn: async () => (await api.get(`/financeiro/controle/titulos/${tipo}/${tituloId}/historico`)).data,
    enabled: !!tituloId,
  })
  return (
    <Modal opened={!!tituloId} onClose={onClose} title="Histórico do título" size="lg">
      {q.isLoading && <Loader />}
      {!q.isLoading && !(q.data ?? []).length && <Text c="dimmed">Sem alterações registradas (títulos antigos não têm histórico anterior à implantação).</Text>}
      <Timeline bulletSize={14} lineWidth={2}>
        {(q.data ?? []).map((h) => (
          <Timeline.Item key={h.id} title={<Text fw={600} size="sm">{h.descricao}</Text>}>
            <Stack gap={4}>
              <Text size="xs" c="dimmed">
                {new Date(h.data).toLocaleString('pt-BR')} · {h.usuario}
                {h.autorizadoPor && h.autorizadoPor !== h.usuario && <> · autorizado por <b>{h.autorizadoPor}</b></>}
                {' '}<Badge size="xs" variant="light">{h.acao}</Badge>
              </Text>
              {h.motivo && <Text size="xs">Motivo: {h.motivo}</Text>}
              {Object.keys(h.alteracoes ?? {}).length > 0 && (
                <Table fz="xs" withTableBorder>
                  <Table.Tbody>
                    {Object.entries(h.alteracoes).map(([campo, d]: any) => (
                      <Table.Tr key={campo}>
                        <Table.Td>{ROTULO[campo] ?? campo}</Table.Td>
                        <Table.Td c="red">{fmt(d.de)}</Table.Td>
                        <Table.Td c="green">{fmt(d.para)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              )}
            </Stack>
          </Timeline.Item>
        ))}
      </Timeline>
    </Modal>
  )
}
