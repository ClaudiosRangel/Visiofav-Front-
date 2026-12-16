'use client'
import { useCallback, useEffect, useState } from 'react'
import { Badge, Card, Group, Loader, SegmentedControl, Stack, Table, Text, Title } from '@mantine/core'
import { api } from '@/lib/api'
import AlteracaoRepModal, { quando, type AlteracaoRep } from '@/components/comercial/AlteracaoRepModal'

const COR: Record<string, string> = { PENDENTE: 'orange', ACEITA: 'teal', RECUSADA: 'red', CANCELADA: 'gray' }
const ROTULO: Record<string, string> = { PENDENTE: 'Aguardando', ACEITA: 'Aceita', RECUSADA: 'Não aceita', CANCELADA: 'Cancelada' }

export default function AlteracoesRepPage() {
  useEffect(() => { document.title = 'Vizor - Alterações do representante' }, [])
  const [filtro, setFiltro] = useState<'PENDENTE' | 'TODAS'>('PENDENTE')
  const [itens, setItens] = useState<AlteracaoRep[] | null>(null)
  const [aberta, setAberta] = useState<AlteracaoRep | null>(null)

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get<AlteracaoRep[]>('/orcamento-grafico/alteracoes-rep', { params: filtro === 'PENDENTE' ? { status: 'PENDENTE' } : {} })
      setItens(data ?? [])
    } catch { setItens([]) }
  }, [filtro])
  useEffect(() => { setItens(null); void carregar() }, [carregar])

  return (
    <Stack gap="md" p="md">
      <Group justify="space-between" wrap="wrap">
        <div>
          <Title order={3}>Alterações do representante</Title>
          <Text size="sm" c="dimmed">Mudanças pedidas depois que o orçamento começou ou o pedido foi liberado. Aceite ou não aceite; o representante é avisado.</Text>
        </div>
        <SegmentedControl value={filtro} onChange={(v) => setFiltro(v as 'PENDENTE' | 'TODAS')}
          data={[{ label: 'Aguardando decisão', value: 'PENDENTE' }, { label: 'Todas', value: 'TODAS' }]} />
      </Group>
      <Card withBorder p={0}>
        {!itens ? <Group justify="center" p="xl"><Loader size="sm" /></Group> : itens.length === 0 ? (
          <Text c="dimmed" ta="center" p="xl">Nenhuma alteração {filtro === 'PENDENTE' ? 'aguardando decisão' : 'registrada'}.</Text>
        ) : (
          <Table highlightOnHover verticalSpacing="sm" style={{ cursor: 'pointer' }}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Quando</Table.Th><Table.Th>Cliente</Table.Th><Table.Th>Representante</Table.Th>
                <Table.Th>Pedido / Orçamento</Table.Th><Table.Th>O que mudou</Table.Th><Table.Th>Situação</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {itens.map((a) => (
                <Table.Tr key={a.id} onClick={() => setAberta(a)}>
                  <Table.Td>{quando(a.criadoEm)}</Table.Td>
                  <Table.Td>{a.clienteNome || '—'}</Table.Td>
                  <Table.Td>{a.representante || '—'}</Table.Td>
                  <Table.Td>{[a.numeroPedido != null ? `Pedido ${a.numeroPedido}` : null, a.numeroOrcamento != null ? `Orç. ${a.numeroOrcamento}` : null].filter(Boolean).join(' · ') || '—'}</Table.Td>
                  <Table.Td><Text size="sm" lineClamp={2}>{a.alteracoes.map((x) => x.rotulo).join(', ')}</Text></Table.Td>
                  <Table.Td><Badge color={COR[a.status]} variant="light">{ROTULO[a.status]}</Badge></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Card>
      <AlteracaoRepModal alteracao={aberta} aberto={!!aberta} onFechar={() => setAberta(null)} onDecidido={() => void carregar()} />
    </Stack>
  )
}
