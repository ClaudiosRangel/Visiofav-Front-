'use client'

import { useEffect, useState } from 'react'
import { Drawer, Stack, Group, Text, Paper, SimpleGrid, Table, Badge, Loader, Center, Timeline, Title } from '@mantine/core'
import { IconArrowDownCircle, IconArrowUpCircle } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { TIPOS, STATUS_REQ, brl, brl4, dataHora, qtd, type Movimento } from '../_lib'

interface Consumo {
  op: { id: string; numero: number; referencia: string | null; status: string; quantidade: number; cliente: string | null; produto: string | null }
  totais: { valorMedio: number; valorPeps: number; custoPorUnidade: number | null }
  itens: { produto: { codigo: string; nome: string; unidade: string } | null; quantidade: number; valorMedio: number; valorPeps: number }[]
  requisicoes: { id: string; numero: number; status: string; solicitanteNome: string; criadoEm: string; valorEstimado: number }[]
  movimentos: Movimento[]
}

/** Custo real de material de uma OP: tudo que saiu do almoxarifado para ela, com quem retirou. */
export function OpConsumoDrawer({ opId, onClose }: { opId: string | null; onClose: () => void }) {
  const [d, setD] = useState<Consumo | null>(null)
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    if (!opId) { setD(null); return }
    setCarregando(true)
    api.get(`/almoxarifado/ops/${opId}/consumo`).then(({ data }) => setD(data)).catch(() => setD(null)).finally(() => setCarregando(false))
  }, [opId])

  return (
    <Drawer opened={!!opId} onClose={onClose} position="right" size="xl" title={<Text fw={700}>Material consumido pela OP</Text>}>
      {carregando || !d ? (
        <Center py="xl"><Loader /></Center>
      ) : (
        <Stack gap="md">
          <div>
            <Title order={3}>OP {d.op.referencia ?? d.op.numero}</Title>
            <Text size="sm" c="dimmed">{[d.op.cliente, d.op.produto].filter(Boolean).join(' · ') || 'Sem cliente/produto informado'}</Text>
            <Badge variant="light" mt={6}>{d.op.status}</Badge>
          </div>

          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <Paper withBorder p="md" radius="md"><Text size="xs" c="dimmed" tt="uppercase" fw={600}>Custo de material (médio)</Text><Text size="xl" fw={700}>{brl(d.totais.valorMedio)}</Text></Paper>
            <Paper withBorder p="md" radius="md"><Text size="xs" c="dimmed" tt="uppercase" fw={600}>Custo de material (PEPS)</Text><Text size="xl" fw={700}>{brl(d.totais.valorPeps)}</Text></Paper>
            <Paper withBorder p="md" radius="md">
              <Text size="xs" c="dimmed" tt="uppercase" fw={600}>Por unidade da OP</Text>
              <Text size="xl" fw={700}>{d.totais.custoPorUnidade == null ? '—' : brl4(d.totais.custoPorUnidade)}</Text>
              <Text size="xs" c="dimmed">tiragem {qtd(d.op.quantidade, 0)}</Text>
            </Paper>
          </SimpleGrid>

          <Paper withBorder p="md" radius="md">
            <Text fw={600} size="sm" mb="xs">Materiais</Text>
            {d.itens.length === 0 ? <Text size="sm" c="dimmed">Nenhuma saída registrada para esta OP.</Text> : (
              <Table verticalSpacing={4}>
                <Table.Thead><Table.Tr><Table.Th>Material</Table.Th><Table.Th ta="right">Qtde</Table.Th><Table.Th ta="right">Valor (médio)</Table.Th><Table.Th ta="right">Valor (PEPS)</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {d.itens.map((i, k) => (
                    <Table.Tr key={k}>
                      <Table.Td><Text size="sm" fw={500}>{i.produto?.nome ?? '—'}</Text><Text size="xs" c="dimmed">{i.produto?.codigo}</Text></Table.Td>
                      <Table.Td ta="right">{qtd(i.quantidade)} {i.produto?.unidade}</Table.Td>
                      <Table.Td ta="right">{brl(i.valorMedio)}</Table.Td>
                      <Table.Td ta="right">{brl(i.valorPeps)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </Paper>

          {d.requisicoes.length > 0 && (
            <Paper withBorder p="md" radius="md">
              <Text fw={600} size="sm" mb="xs">Requisições</Text>
              <Stack gap={6}>
                {d.requisicoes.map((r) => (
                  <Group key={r.id} justify="space-between">
                    <Text size="sm">#{r.numero} · {r.solicitanteNome} · {dataHora(r.criadoEm)}</Text>
                    <Badge color={STATUS_REQ[r.status]?.cor ?? 'gray'} variant="light">{STATUS_REQ[r.status]?.label ?? r.status}</Badge>
                  </Group>
                ))}
              </Stack>
            </Paper>
          )}

          <Paper withBorder p="md" radius="md">
            <Text fw={600} size="sm" mb="sm">Linha do tempo</Text>
            <Timeline bulletSize={22} lineWidth={2}>
              {d.movimentos.map((m) => (
                <Timeline.Item
                  key={m.id}
                  bullet={m.quantidade > 0 ? <IconArrowDownCircle size={14} /> : <IconArrowUpCircle size={14} />}
                  color={TIPOS[m.tipo]?.cor ?? 'gray'}
                  title={<Text size="sm" fw={600}>{TIPOS[m.tipo]?.label ?? m.tipo} · {qtd(Math.abs(m.quantidade))} {m.produto?.unidade} de {m.produto?.nome}</Text>}
                >
                  <Text size="xs" c="dimmed">{dataHora(m.criadoEm)} · {m.usuarioNome}{m.solicitanteNome ? ` · retirado por ${m.solicitanteNome}` : ''} · #{m.numero}</Text>
                  {m.observacao && <Text size="xs">{m.observacao}</Text>}
                </Timeline.Item>
              ))}
            </Timeline>
          </Paper>
        </Stack>
      )}
    </Drawer>
  )
}
