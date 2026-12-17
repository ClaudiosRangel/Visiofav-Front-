'use client'

/**
 * Controles do financeiro: lançamentos manuais (o que não veio de nota, compra,
 * venda, CT-e, folha ou contrato) e possíveis pagamentos duplicados.
 */
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Badge, Button, Card, Group, Select, Stack, Table, Tabs, Text, Title } from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { IconCopy, IconHandStop, IconSearch } from '@tabler/icons-react'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { api } from '@/lib/api'

const brl = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const d = (v: string) => (v ? new Date(v).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—')
const iso = (x: Date | null) => (x ? x.toISOString().slice(0, 10) : undefined)

function inicioMes(offset = 0) {
  const h = new Date()
  return new Date(h.getFullYear(), h.getMonth() + offset, 1)
}

export default function ControlesFinanceiroPage() {
  useModuloGuard('FINANCEIRO')
  useEffect(() => { document.title = 'Vizor - Financeiro - Controles' }, [])
  const [de, setDe] = useState<Date | null>(inicioMes(0))
  const [ate, setAte] = useState<Date | null>(new Date())
  const [tipo, setTipo] = useState<string | null>(null)
  const [filtro, setFiltro] = useState({ de: iso(inicioMes(0)), ate: iso(new Date()), tipo: undefined as string | undefined })

  const manuais = useQuery<any>({
    queryKey: ['fin-manuais', filtro],
    queryFn: async () => (await api.get('/financeiro/controle/lancamentos-manuais', { params: filtro })).data,
  })
  const duplic = useQuery<any[][]>({
    queryKey: ['fin-duplicidades'],
    queryFn: async () => (await api.get('/financeiro/controle/duplicidade/pagar', { params: { desde: iso(inicioMes(-6)) } })).data,
  })

  const atalho = (de0: Date, ate0: Date) => { setDe(de0); setAte(ate0) }
  const hoje = new Date()
  const trimestreIni = new Date(hoje.getFullYear(), Math.floor(hoje.getMonth() / 3) * 3, 1)

  return (
    <Stack>
      <div>
        <Text size="sm" c="dimmed">Início / Financeiro / Controles</Text>
        <Title order={3}>Controles do financeiro</Title>
      </div>
      <Tabs defaultValue="manuais">
        <Tabs.List>
          <Tabs.Tab value="manuais" leftSection={<IconHandStop size={16} />}>Lançamentos manuais</Tabs.Tab>
          <Tabs.Tab value="duplicidades" leftSection={<IconCopy size={16} />}>
            Possíveis duplicidades {(duplic.data?.length ?? 0) > 0 && <Badge ml={6} color="red" size="sm">{duplic.data?.length}</Badge>}
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="manuais" pt="md">
          <Card withBorder>
            <Text size="sm" c="dimmed" mb="sm">
              Títulos e lançamentos de caixa digitados direto no financeiro, sem documento de origem. Use para investigar despesas sem nota e
              conferir com a contabilidade.
            </Text>
            <Group align="flex-end" mb="md">
              <DateInput label="De" value={de} onChange={setDe} valueFormat="DD/MM/YYYY" />
              <DateInput label="Até" value={ate} onChange={setAte} valueFormat="DD/MM/YYYY" />
              <Select label="Tipo" clearable value={tipo} onChange={setTipo} data={[{ value: 'PAGAR', label: 'A pagar' }, { value: 'RECEBER', label: 'A receber' }, { value: 'CAIXA', label: 'Caixa/Tesouraria' }]} />
              <Button variant="subtle" onClick={() => atalho(inicioMes(0), hoje)}>Mês atual</Button>
              <Button variant="subtle" onClick={() => atalho(inicioMes(-1), new Date(hoje.getFullYear(), hoje.getMonth(), 0))}>Mês anterior</Button>
              <Button variant="subtle" onClick={() => atalho(trimestreIni, hoje)}>Trimestre</Button>
              <Button leftSection={<IconSearch size={16} />} onClick={() => setFiltro({ de: iso(de), ate: iso(ate), tipo: tipo ?? undefined })}>Filtrar</Button>
            </Group>
            {manuais.data && (
              <Group mb="sm" gap="xl">
                <Text size="sm">{manuais.data.totais.quantidade} lançamento(s)</Text>
                <Text size="sm">A pagar: <b>{brl(manuais.data.totais.pagar)}</b></Text>
                <Text size="sm">A receber: <b>{brl(manuais.data.totais.receber)}</b></Text>
                <Text size="sm">Caixa: <b>{brl(manuais.data.totais.caixa)}</b></Text>
              </Group>
            )}
            <Table striped>
              <Table.Thead>
                <Table.Tr><Table.Th>Tipo</Table.Th><Table.Th>Lançado em</Table.Th><Table.Th>Por</Table.Th><Table.Th>Descrição</Table.Th><Table.Th>Parceiro</Table.Th><Table.Th>Vencimento</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th>Situação</Table.Th></Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {(manuais.data?.linhas ?? []).map((l: any) => (
                  <Table.Tr key={`${l.tipo}-${l.id}`}>
                    <Table.Td><Badge variant="light" color={l.tipo === 'PAGAR' ? 'red' : l.tipo === 'RECEBER' ? 'green' : 'gray'}>{l.tipo}</Badge></Table.Td>
                    <Table.Td>{new Date(l.criadoEm).toLocaleString('pt-BR')}</Table.Td>
                    <Table.Td>{l.criadoPor ?? <Text span c="dimmed" size="xs">não registrado</Text>}</Table.Td>
                    <Table.Td>{l.descricao}{l.origemLancamento === 'IMPORTACAO' && <Badge ml={6} size="xs">importado</Badge>}</Table.Td>
                    <Table.Td>{l.parceiro ?? '—'}</Table.Td>
                    <Table.Td>{d(l.dataVencimento)}</Table.Td>
                    <Table.Td ta="right">{brl(l.valor)}</Table.Td>
                    <Table.Td>{l.status}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel value="duplicidades" pt="md">
          <Card withBorder>
            <Alert variant="light" mb="md">
              Grupos de títulos a pagar do mesmo fornecedor com o mesmo valor e vencimento próximo (até 5 dias), ou com o mesmo número de
              documento, nos últimos 6 meses. Ao lançar um título parecido, o sistema também pede confirmação.
            </Alert>
            {!duplic.isLoading && !(duplic.data ?? []).length && <Text c="dimmed">Nenhuma duplicidade encontrada.</Text>}
            <Stack>
              {(duplic.data ?? []).map((g, i) => (
                <Card key={i} withBorder padding="xs">
                  <Text fw={600} size="sm" mb={4}>{g[0]?.parceiroNome ?? 'Fornecedor'}</Text>
                  <Table fz="sm">
                    <Table.Tbody>
                      {g.map((t: any) => (
                        <Table.Tr key={t.id}>
                          <Table.Td>{t.descricao}</Table.Td>
                          <Table.Td>{t.numeroDocumento ?? '—'}</Table.Td>
                          <Table.Td>{d(t.dataVencimento)}</Table.Td>
                          <Table.Td ta="right">{brl(t.valor)}</Table.Td>
                          <Table.Td><Badge color={t.status === 'PAGA' ? 'green' : 'blue'}>{t.status}</Badge></Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Card>
              ))}
            </Stack>
          </Card>
        </Tabs.Panel>
      </Tabs>
    </Stack>
  )
}
