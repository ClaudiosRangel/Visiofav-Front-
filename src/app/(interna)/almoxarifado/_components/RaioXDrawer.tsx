'use client'

import { useEffect, useState } from 'react'
import { Drawer, Stack, Group, Text, SimpleGrid, Paper, Badge, Loader, Center, Table, Progress, Button, Title, Tooltip, ThemeIcon, UnstyledButton } from '@mantine/core'
import { IconArrowDownCircle, IconArrowUpCircle, IconClockHour4, IconScale, IconFlame } from '@tabler/icons-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import dayjs from 'dayjs'
import { api } from '@/lib/api'
import { brl, brl4, dataCurta, qtd } from '../_lib'

interface RaioX {
  produto: { id: string; codigo: string; nome: string; unidade: string }
  resumo: {
    quantidade: number
    reservado: number
    disponivel: number
    custoMedio: number
    valorMedio: number
    valorPeps: number
    divergenciaMetodos: number
    consumo30dias: number
    coberturaDias: number | null
    ultimaEntrada: { em: string; quantidade: number; custo: number; fornecedor: string | null; documento: string | null } | null
  }
  locais: { local: { nome: string; codigo: string } | null; quantidade: number; reservado: number; estoqueMinimo: number | null }[]
  camadas: { id: string; entradaEm: string; restante: number; inicial: number; custo: number; lote: string | null; validade: string | null }[]
  kardex: { numero: number; em: string; tipo: string; quantidade: number; saldoApos: number }[]
  porOp: { ordemProducaoId: string; opNumero: number | null; opReferencia: string | null; quantidade: number; valor: number }[]
}

function Metrica({ titulo, valor, sub, cor }: { titulo: string; valor: string; sub?: string; cor?: string }) {
  return (
    <Paper withBorder p="sm" radius="md">
      <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{titulo}</Text>
      <Text size="xl" fw={700} c={cor}>{valor}</Text>
      {sub && <Text size="xs" c="dimmed">{sub}</Text>}
    </Paper>
  )
}

export function RaioXDrawer({
  produtoId,
  onClose,
  onLancar,
  onAbrirOp,
}: {
  produtoId: string | null
  onClose: () => void
  onLancar: (aba: 'entrada' | 'saida', produto: { id: string; codigo: string; nome: string }) => void
  onAbrirOp: (opId: string) => void
}) {
  const [dados, setDados] = useState<RaioX | null>(null)
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    if (!produtoId) { setDados(null); return }
    setCarregando(true)
    api.get(`/almoxarifado/produtos/${produtoId}/raio-x`).then(({ data }) => setDados(data)).catch(() => setDados(null)).finally(() => setCarregando(false))
  }, [produtoId])

  const r = dados?.resumo
  const serie = (dados?.kardex ?? []).map((k) => ({ x: dayjs(k.em).format('DD/MM'), saldo: k.saldoApos, tipo: k.tipo, mov: k.quantidade }))
  const maxOp = Math.max(1, ...(dados?.porOp ?? []).map((o) => o.valor))
  const critico = r && r.coberturaDias != null && r.coberturaDias <= 7

  return (
    <Drawer opened={!!produtoId} onClose={onClose} position="right" size="xl" title={<Text fw={700}>Raio-X do item</Text>}>
      {carregando || !dados || !r ? (
        <Center py="xl"><Loader /></Center>
      ) : (
        <Stack gap="md">
          <div>
            <Title order={3}>{dados.produto.nome}</Title>
            <Group gap="xs" mt={4}>
              <Badge variant="light">{dados.produto.codigo}</Badge>
              <Badge variant="outline" color="gray">{dados.produto.unidade}</Badge>
              {critico && <Badge color="red" leftSection={<IconFlame size={12} />}>Cobertura crítica</Badge>}
            </Group>
          </div>

          <Group>
            <Button size="xs" leftSection={<IconArrowDownCircle size={14} />} onClick={() => onLancar('entrada', dados.produto)}>Lançar entrada</Button>
            <Button size="xs" variant="light" color="orange" leftSection={<IconArrowUpCircle size={14} />} onClick={() => onLancar('saida', dados.produto)}>Lançar saída</Button>
          </Group>

          <SimpleGrid cols={{ base: 2, sm: 4 }}>
            <Metrica titulo="Saldo" valor={`${qtd(r.quantidade)} ${dados.produto.unidade}`} />
            <Metrica titulo="Reservado" valor={qtd(r.reservado)} sub="requisições aprovadas" cor={r.reservado > 0 ? 'blue' : undefined} />
            <Metrica titulo="Disponível" valor={qtd(r.disponivel)} cor={r.disponivel <= 0 ? 'red' : 'teal'} />
            <Metrica
              titulo="Cobertura"
              valor={r.coberturaDias == null ? '—' : `${r.coberturaDias} dias`}
              sub={r.consumo30dias > 0 ? `consumo 30d: ${qtd(r.consumo30dias)}` : 'sem consumo em 30 dias'}
              cor={critico ? 'red' : undefined}
            />
          </SimpleGrid>

          <Paper withBorder p="md" radius="md">
            <Group gap="xs" mb="xs"><ThemeIcon variant="light" size="sm"><IconScale size={14} /></ThemeIcon><Text fw={600} size="sm">Custo: médio × PEPS</Text></Group>
            <SimpleGrid cols={3}>
              <div><Text size="xs" c="dimmed">Custo médio</Text><Text fw={700}>{brl4(r.custoMedio)}</Text><Text size="xs" c="dimmed">valor {brl(r.valorMedio)}</Text></div>
              <div><Text size="xs" c="dimmed">PEPS (camadas)</Text><Text fw={700}>{r.quantidade > 0 ? brl4(r.valorPeps / r.quantidade) : '—'}</Text><Text size="xs" c="dimmed">valor {brl(r.valorPeps)}</Text></div>
              <div>
                <Text size="xs" c="dimmed">Diferença</Text>
                <Badge color={Math.abs(r.divergenciaMetodos) > 0.05 ? 'orange' : 'gray'} variant="light">
                  {(r.divergenciaMetodos * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
                </Badge>
              </div>
            </SimpleGrid>
          </Paper>

          <Paper withBorder p="md" radius="md">
            <Text fw={600} size="sm" mb="xs">Evolução do saldo (90 dias)</Text>
            {serie.length < 2 ? (
              <Text size="sm" c="dimmed">Sem movimentos suficientes no período.</Text>
            ) : (
              <div style={{ width: '100%', height: 190 }}>
                <ResponsiveContainer>
                  <AreaChart data={serie} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gSaldo" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#12b886" stopOpacity={0.55} />
                        <stop offset="95%" stopColor="#12b886" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="x" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 11 }} width={50} />
                    <RTooltip formatter={(v) => [qtd(Number(v)), 'Saldo']} />
                    <Area type="stepAfter" dataKey="saldo" stroke="#12b886" fill="url(#gSaldo)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Paper>

          {dados.locais.length > 0 && (
            <Paper withBorder p="md" radius="md">
              <Text fw={600} size="sm" mb="xs">Onde está</Text>
              <Stack gap={6}>
                {dados.locais.map((l, i) => (
                  <Group key={i} justify="space-between">
                    <Text size="sm">{l.local?.nome ?? '—'}</Text>
                    <Group gap="xs">
                      <Text size="sm" fw={600}>{qtd(l.quantidade)}</Text>
                      {l.estoqueMinimo != null && (
                        <Badge size="xs" color={l.quantidade < l.estoqueMinimo ? 'red' : 'gray'} variant="light">mín. {qtd(l.estoqueMinimo)}</Badge>
                      )}
                    </Group>
                  </Group>
                ))}
              </Stack>
            </Paper>
          )}

          <Paper withBorder p="md" radius="md">
            <Group gap="xs" mb="xs"><ThemeIcon variant="light" size="sm" color="grape"><IconClockHour4 size={14} /></ThemeIcon><Text fw={600} size="sm">Camadas PEPS (a mais antiga sai primeiro)</Text></Group>
            {dados.camadas.length === 0 ? (
              <Text size="sm" c="dimmed">Sem camadas abertas.</Text>
            ) : (
              <Table withRowBorders={false} verticalSpacing={4}>
                <Table.Thead><Table.Tr><Table.Th>Entrada</Table.Th><Table.Th>Restante</Table.Th><Table.Th>Custo</Table.Th><Table.Th>Lote</Table.Th><Table.Th>Validade</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {dados.camadas.map((c) => (
                    <Table.Tr key={c.id}>
                      <Table.Td><Text size="xs">{dataCurta(c.entradaEm)}</Text></Table.Td>
                      <Table.Td style={{ minWidth: 130 }}>
                        <Text size="xs" fw={600}>{qtd(c.restante)} / {qtd(c.inicial)}</Text>
                        <Progress value={c.inicial > 0 ? (c.restante / c.inicial) * 100 : 0} size="xs" color="grape" />
                      </Table.Td>
                      <Table.Td><Text size="xs">{brl4(c.custo)}</Text></Table.Td>
                      <Table.Td><Text size="xs">{c.lote ?? '—'}</Text></Table.Td>
                      <Table.Td><Text size="xs">{c.validade ? dataCurta(c.validade) : '—'}</Text></Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </Paper>

          {dados.porOp.length > 0 && (
            <Paper withBorder p="md" radius="md">
              <Text fw={600} size="sm" mb="xs">Quem mais consumiu (OPs, 90 dias)</Text>
              <Stack gap={8}>
                {dados.porOp.map((o) => (
                  <UnstyledButton key={o.ordemProducaoId} onClick={() => onAbrirOp(o.ordemProducaoId)}>
                    <Group justify="space-between" mb={2}>
                      <Text size="sm" fw={600}>OP {o.opReferencia ?? o.opNumero}</Text>
                      <Tooltip label="Valor consumido (custo médio)"><Text size="sm">{qtd(o.quantidade)} · {brl(o.valor)}</Text></Tooltip>
                    </Group>
                    <Progress value={(o.valor / maxOp) * 100} size="sm" />
                  </UnstyledButton>
                ))}
              </Stack>
            </Paper>
          )}

          {r.ultimaEntrada && (
            <Text size="xs" c="dimmed">
              Última entrada: {dataCurta(r.ultimaEntrada.em)} — {qtd(r.ultimaEntrada.quantidade)} a {brl4(r.ultimaEntrada.custo)}
              {r.ultimaEntrada.fornecedor ? ` · ${r.ultimaEntrada.fornecedor}` : ''}{r.ultimaEntrada.documento ? ` · doc. ${r.ultimaEntrada.documento}` : ''}
            </Text>
          )}
        </Stack>
      )}
    </Drawer>
  )
}
