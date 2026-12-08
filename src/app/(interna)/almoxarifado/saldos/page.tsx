'use client'

import { useCallback, useEffect, useState } from 'react'
import { Title, Text, Stack, Group, Button, TextInput, Select, Switch, Table, Badge, Paper, SimpleGrid, Pagination, Loader, Center, Progress, ActionIcon, Tooltip, NumberInput, Popover } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconSearch, IconPlus, IconBell, IconRadar2 } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { brl, brl4, msgErro, qtd, type LocalRef, type ProdutoRef } from '../_lib'
import { LancamentoModal } from '../_components/LancamentoModal'
import { RaioXDrawer } from '../_components/RaioXDrawer'
import { OpConsumoDrawer } from '../_components/OpConsumoDrawer'

interface Linha {
  id: string
  localId: string
  produtoId: string
  produto: ProdutoRef | null
  local: LocalRef | null
  quantidade: number
  reservado: number
  disponivel: number
  custoMedio: number
  valorMedio: number
  valorPeps: number
  estoqueMinimo: number | null
  abaixoMinimo: boolean
}
interface Resp { total: number; page: number; limit: number; totais: { itens: number; valorMedio: number; valorPeps: number; abaixoMinimo: number }; dados: Linha[] }

function MinimoEditor({ linha, onSalvo }: { linha: Linha; onSalvo: () => void }) {
  const [aberto, setAberto] = useState(false)
  const [v, setV] = useState<number | string>(linha.estoqueMinimo ?? '')
  async function salvar() {
    try {
      await api.put('/almoxarifado/saldos/minimo', { localId: linha.localId, produtoId: linha.produtoId, estoqueMinimo: v === '' ? null : Number(v) })
      setAberto(false)
      onSalvo()
    } catch (e) {
      notifications.show({ title: 'Erro', message: msgErro(e), color: 'red' })
    }
  }
  return (
    <Popover opened={aberto} onChange={setAberto} width={220} position="bottom" withArrow shadow="md">
      <Popover.Target>
        <Tooltip label="Definir estoque mínimo"><ActionIcon variant="subtle" color={linha.estoqueMinimo != null ? 'teal' : 'gray'} onClick={() => setAberto((o) => !o)}><IconBell size={16} /></ActionIcon></Tooltip>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs">
          <NumberInput label="Estoque mínimo" description="Vazio remove o alerta" min={0} value={v} onChange={setV} decimalSeparator="," />
          <Button size="xs" onClick={salvar}>Salvar</Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  )
}

export default function SaldosPage() {
  useEffect(() => { document.title = 'Almoxarifado - Saldos' }, [])
  const [dados, setDados] = useState<Resp | null>(null)
  const [locais, setLocais] = useState<(LocalRef & { status: boolean })[]>([])
  const [busca, setBusca] = useState('')
  const [buscaAplicada, setBuscaAplicada] = useState('')
  const [localId, setLocalId] = useState<string | null>(null)
  const [abaixo, setAbaixo] = useState(false)
  const [page, setPage] = useState(1)
  const [carregando, setCarregando] = useState(true)
  const [raioX, setRaioX] = useState<string | null>(null)
  const [opId, setOpId] = useState<string | null>(null)
  const [lanc, setLanc] = useState<{ aba: 'entrada' | 'saida'; produto?: { id: string; codigo: string; nome: string } | null } | null>(null)

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)
    if (sp.get('abaixoMinimo') === '1') setAbaixo(true)
    api.get('/almoxarifado/locais').then(({ data }) => setLocais(data))
  }, [])

  const carregar = useCallback(() => {
    setCarregando(true)
    api
      .get('/almoxarifado/saldos', { params: { busca: buscaAplicada || undefined, localId: localId || undefined, abaixoMinimo: abaixo || undefined, page, limit: 50 } })
      .then(({ data }) => setDados(data))
      .catch((e) => notifications.show({ title: 'Erro', message: msgErro(e), color: 'red' }))
      .finally(() => setCarregando(false))
  }, [buscaAplicada, localId, abaixo, page])
  useEffect(() => { carregar() }, [carregar])

  const ativos = locais.filter((l) => l.status)

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Saldos</Title>
          <Text size="sm" c="dimmed">Clique em um item para abrir o Raio-X: evolução, camadas de custo e quem consome.</Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setLanc({ aba: 'entrada' })} disabled={!ativos.length}>Novo lançamento</Button>
      </Group>

      {dados && (
        <SimpleGrid cols={{ base: 2, md: 4 }}>
          <Paper withBorder p="md" radius="md"><Text size="xs" c="dimmed" fw={700} tt="uppercase">Itens</Text><Text size="xl" fw={800}>{dados.totais.itens}</Text></Paper>
          <Paper withBorder p="md" radius="md"><Text size="xs" c="dimmed" fw={700} tt="uppercase">Valor (custo médio)</Text><Text size="xl" fw={800}>{brl(dados.totais.valorMedio)}</Text></Paper>
          <Paper withBorder p="md" radius="md"><Text size="xs" c="dimmed" fw={700} tt="uppercase">Valor (PEPS)</Text><Text size="xl" fw={800}>{brl(dados.totais.valorPeps)}</Text></Paper>
          <Paper withBorder p="md" radius="md"><Text size="xs" c="dimmed" fw={700} tt="uppercase">Abaixo do mínimo</Text><Text size="xl" fw={800} c={dados.totais.abaixoMinimo ? 'red' : undefined}>{dados.totais.abaixoMinimo}</Text></Paper>
        </SimpleGrid>
      )}

      <Group align="flex-end">
        <TextInput
          label="Buscar" placeholder="Código ou nome" leftSection={<IconSearch size={14} />} w={280}
          value={busca} onChange={(e) => setBusca(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { setPage(1); setBuscaAplicada(busca) } }}
        />
        <Select
          label="Local" placeholder="Todos" clearable w={240}
          data={ativos.map((l) => ({ value: l.id, label: l.nome }))} value={localId}
          onChange={(v) => { setLocalId(v); setPage(1) }}
        />
        <Switch label="Só abaixo do mínimo" checked={abaixo} onChange={(e) => { setAbaixo(e.currentTarget.checked); setPage(1) }} mb={6} />
        <Button variant="default" onClick={() => { setPage(1); setBuscaAplicada(busca) }}>Filtrar</Button>
      </Group>

      <Paper withBorder radius="md">
        {carregando && !dados ? <Center py="xl"><Loader /></Center> : (
          <Table highlightOnHover verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Material</Table.Th><Table.Th>Local</Table.Th>
                <Table.Th ta="right">Saldo</Table.Th><Table.Th ta="right">Reservado</Table.Th><Table.Th ta="right">Disponível</Table.Th>
                <Table.Th ta="right">Custo médio</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th style={{ width: 150 }}>Mínimo</Table.Th><Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {(dados?.dados ?? []).map((l) => (
                <Table.Tr key={l.id} style={{ cursor: 'pointer' }} onClick={() => setRaioX(l.produtoId)}>
                  <Table.Td>
                    <Text size="sm" fw={600} lineClamp={1}>{l.produto?.nome ?? '—'}</Text>
                    <Text size="xs" c="dimmed">{l.produto?.codigo}</Text>
                  </Table.Td>
                  <Table.Td><Badge variant="light" color="gray">{l.local?.nome}</Badge></Table.Td>
                  <Table.Td ta="right"><Text size="sm" fw={600} c={l.quantidade < 0 ? 'red' : undefined}>{qtd(l.quantidade)} {l.produto?.unidade}</Text></Table.Td>
                  <Table.Td ta="right"><Text size="sm" c={l.reservado > 0 ? 'blue' : 'dimmed'}>{qtd(l.reservado)}</Text></Table.Td>
                  <Table.Td ta="right"><Text size="sm" fw={600} c={l.disponivel <= 0 ? 'red' : 'teal'}>{qtd(l.disponivel)}</Text></Table.Td>
                  <Table.Td ta="right"><Text size="sm">{brl4(l.custoMedio)}</Text></Table.Td>
                  <Table.Td ta="right"><Text size="sm">{brl(l.valorMedio)}</Text></Table.Td>
                  <Table.Td>
                    {l.estoqueMinimo == null ? <Text size="xs" c="dimmed">—</Text> : (
                      <div>
                        <Text size="xs" c={l.abaixoMinimo ? 'red' : 'dimmed'}>{qtd(l.quantidade)} / {qtd(l.estoqueMinimo)}</Text>
                        <Progress size="xs" color={l.abaixoMinimo ? 'red' : 'teal'} value={l.estoqueMinimo > 0 ? Math.min(100, (l.quantidade / l.estoqueMinimo) * 100) : 100} />
                      </div>
                    )}
                  </Table.Td>
                  <Table.Td onClick={(e) => e.stopPropagation()}>
                    <Group gap={2} wrap="nowrap">
                      <MinimoEditor linha={l} onSalvo={carregar} />
                      <Tooltip label="Raio-X"><ActionIcon variant="subtle" onClick={() => setRaioX(l.produtoId)}><IconRadar2 size={16} /></ActionIcon></Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {dados && dados.dados.length === 0 && (
                <Table.Tr><Table.Td colSpan={9}><Text ta="center" c="dimmed" py="lg">Nenhum saldo encontrado. Faça uma entrada para começar.</Text></Table.Td></Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        )}
      </Paper>

      {dados && dados.total > dados.limit && (
        <Group justify="center"><Pagination total={Math.ceil(dados.total / dados.limit)} value={page} onChange={setPage} /></Group>
      )}

      <LancamentoModal opened={!!lanc} onClose={() => setLanc(null)} onDone={carregar} locais={ativos} abaInicial={lanc?.aba} produtoInicial={lanc?.produto} />
      <RaioXDrawer produtoId={raioX} onClose={() => setRaioX(null)} onLancar={(aba, produto) => { setRaioX(null); setLanc({ aba, produto }) }} onAbrirOp={(id) => { setRaioX(null); setOpId(id) }} />
      <OpConsumoDrawer opId={opId} onClose={() => setOpId(null)} />
    </Stack>
  )
}
