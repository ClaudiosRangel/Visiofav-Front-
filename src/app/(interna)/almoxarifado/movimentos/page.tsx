'use client'

import { useCallback, useEffect, useState } from 'react'
import { Title, Text, Stack, Group, Button, TextInput, Select, Table, Badge, Paper, Pagination, Loader, Center, Modal, Textarea, ActionIcon, Tooltip, SegmentedControl } from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { notifications } from '@mantine/notifications'
import { IconPlus, IconSearch, IconArrowBackUp, IconDownload } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { api } from '@/lib/api'
import { TIPOS, brl, brl4, dataHora, msgErro, opLabel, qtd, type LocalRef, type Movimento } from '../_lib'
import { LancamentoModal } from '../_components/LancamentoModal'
import { OpConsumoDrawer } from '../_components/OpConsumoDrawer'
import { RaioXDrawer } from '../_components/RaioXDrawer'

interface Resp { total: number; page: number; limit: number; dados: Movimento[] }

export default function MovimentosPage() {
  useEffect(() => { document.title = 'Almoxarifado - Histórico' }, [])
  const [dados, setDados] = useState<Resp | null>(null)
  const [locais, setLocais] = useState<(LocalRef & { status: boolean })[]>([])
  const [busca, setBusca] = useState('')
  const [buscaAp, setBuscaAp] = useState('')
  const [tipo, setTipo] = useState<string | null>(null)
  const [localId, setLocalId] = useState<string | null>(null)
  const [sentido, setSentido] = useState('TODOS')
  const [periodo, setPeriodo] = useState<[Date | null, Date | null]>([dayjs().subtract(30, 'day').toDate(), null])
  const [page, setPage] = useState(1)
  const [carregando, setCarregando] = useState(true)
  const [lanc, setLanc] = useState(false)
  const [opId, setOpId] = useState<string | null>(null)
  const [raioX, setRaioX] = useState<string | null>(null)
  const [estornar, setEstornar] = useState<Movimento | null>(null)
  const [motivo, setMotivo] = useState('')
  const [estornando, setEstornando] = useState(false)

  useEffect(() => { api.get('/almoxarifado/locais').then(({ data }) => setLocais(data)) }, [])

  const params = useCallback((limit: number, pg: number) => ({
    busca: buscaAp || undefined,
    tipo: tipo || undefined,
    localId: localId || undefined,
    sentido: sentido === 'TODOS' ? undefined : sentido,
    dataInicio: periodo[0] ? dayjs(periodo[0]).format('YYYY-MM-DD') : undefined,
    dataFim: periodo[1] ? dayjs(periodo[1]).format('YYYY-MM-DD') : undefined,
    page: pg,
    limit,
  }), [buscaAp, tipo, localId, sentido, periodo])

  const carregar = useCallback(() => {
    setCarregando(true)
    api.get('/almoxarifado/movimentos', { params: params(50, page) })
      .then(({ data }) => setDados(data))
      .catch((e) => notifications.show({ title: 'Erro', message: msgErro(e), color: 'red' }))
      .finally(() => setCarregando(false))
  }, [params, page])
  useEffect(() => { carregar() }, [carregar])

  async function exportarCsv() {
    const { data } = await api.get<Resp>('/almoxarifado/movimentos', { params: params(200, 1) })
    const cab = ['Nº', 'Data/hora', 'Tipo', 'Código', 'Material', 'Local', 'Quantidade', 'Custo médio', 'Valor (médio)', 'Valor (PEPS)', 'Saldo após', 'OP', 'Setor', 'Retirado por', 'Lançado por', 'Documento', 'Observação']
    const linhas = data.dados.map((m) => [
      m.numero, dataHora(m.criadoEm), TIPOS[m.tipo]?.label ?? m.tipo, m.produto?.codigo ?? '', m.produto?.nome ?? '', m.local?.nome ?? '',
      m.quantidade, m.custoMedio, m.valorMedio, m.valorPeps, m.saldoApos, opLabel(m) ?? '', m.setor ?? '', m.solicitanteNome ?? '', m.usuarioNome, m.documento ?? '', (m.observacao ?? '').replace(/\s+/g, ' '),
    ])
    const csv = [cab, ...linhas].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `almoxarifado-movimentos-${dayjs().format('YYYYMMDD-HHmm')}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
    if (data.total > 200) notifications.show({ title: 'Exportação parcial', message: `Foram exportados os 200 primeiros de ${data.total}. Refine o período para o restante.`, color: 'yellow' })
  }

  async function confirmarEstorno() {
    if (!estornar) return
    setEstornando(true)
    try {
      await api.post(`/almoxarifado/movimentos/${estornar.id}/estornar`, { motivo })
      notifications.show({ title: 'Movimento estornado', message: 'Foi criado um lançamento de estorno no histórico.', color: 'teal' })
      setEstornar(null); setMotivo(''); carregar()
    } catch (e) {
      notifications.show({ title: 'Não foi possível estornar', message: msgErro(e), color: 'red' })
    } finally {
      setEstornando(false)
    }
  }

  const ativos = locais.filter((l) => l.status)

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Histórico de movimentos</Title>
          <Text size="sm" c="dimmed">Livro imutável: nada é apagado. Correções entram como estorno, com motivo e autor.</Text>
        </div>
        <Group>
          <Button variant="default" leftSection={<IconDownload size={16} />} onClick={exportarCsv}>Exportar CSV</Button>
          <Button leftSection={<IconPlus size={16} />} onClick={() => setLanc(true)} disabled={!ativos.length}>Novo lançamento</Button>
        </Group>
      </Group>

      <Group align="flex-end" gap="sm">
        <TextInput label="Buscar" placeholder="Material, OP, documento, solicitante, nº" leftSection={<IconSearch size={14} />} w={300}
          value={busca} onChange={(e) => setBusca(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { setPage(1); setBuscaAp(busca) } }} />
        <DatePickerInput type="range" label="Período" valueFormat="DD/MM/YYYY" clearable w={250} value={periodo} onChange={(v) => { setPeriodo(v as [Date | null, Date | null]); setPage(1) }} />
        <Select label="Local" clearable w={200} data={ativos.map((l) => ({ value: l.id, label: l.nome }))} value={localId} onChange={(v) => { setLocalId(v); setPage(1) }} />
        <Select label="Tipo" clearable w={190} data={Object.entries(TIPOS).map(([value, t]) => ({ value, label: t.label }))} value={tipo} onChange={(v) => { setTipo(v); setPage(1) }} />
        <SegmentedControl value={sentido} onChange={(v) => { setSentido(v); setPage(1) }} data={[{ value: 'TODOS', label: 'Todos' }, { value: 'ENTRADA', label: 'Entradas' }, { value: 'SAIDA', label: 'Saídas' }]} />
        <Button variant="default" onClick={() => { setPage(1); setBuscaAp(busca) }}>Filtrar</Button>
      </Group>

      <Paper withBorder radius="md" style={{ overflowX: 'auto' }}>
        {carregando && !dados ? <Center py="xl"><Loader /></Center> : (
          <Table highlightOnHover verticalSpacing="xs" miw={1100}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>#</Table.Th><Table.Th>Data/hora</Table.Th><Table.Th>Tipo</Table.Th><Table.Th>Material</Table.Th><Table.Th>Local</Table.Th>
                <Table.Th ta="right">Qtde</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th ta="right">Saldo</Table.Th>
                <Table.Th>OP</Table.Th><Table.Th>Quem</Table.Th><Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {(dados?.dados ?? []).map((m) => (
                <Table.Tr key={m.id} opacity={m.estornado ? 0.55 : 1}>
                  <Table.Td><Text size="xs" c="dimmed">{m.numero}</Text></Table.Td>
                  <Table.Td><Text size="xs">{dataHora(m.criadoEm)}</Text></Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={TIPOS[m.tipo]?.cor ?? 'gray'}>{TIPOS[m.tipo]?.label ?? m.tipo}</Badge>
                    {m.estornado && <Badge ml={4} size="xs" color="gray" variant="outline">estornado</Badge>}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={600} lineClamp={1} style={{ cursor: 'pointer' }} onClick={() => m.produto && setRaioX(m.produto.id)}>{m.produto?.nome ?? '—'}</Text>
                    <Text size="xs" c="dimmed">{m.produto?.codigo}{m.lote ? ` · lote ${m.lote}` : ''}{m.documento ? ` · doc. ${m.documento}` : ''}</Text>
                  </Table.Td>
                  <Table.Td><Text size="xs">{m.local?.nome}</Text></Table.Td>
                  <Table.Td ta="right"><Text size="sm" fw={700} c={m.quantidade > 0 ? 'teal' : 'orange'}>{m.quantidade > 0 ? '+' : ''}{qtd(m.quantidade, 4)}</Text></Table.Td>
                  <Table.Td ta="right">
                    <Text size="sm">{brl(Math.abs(m.valorMedio))}</Text>
                    <Text size="xs" c="dimmed">{brl4(m.custoMedio)}/un</Text>
                  </Table.Td>
                  <Table.Td ta="right"><Text size="sm">{qtd(m.saldoApos)}</Text></Table.Td>
                  <Table.Td>
                    {opLabel(m) && m.ordemProducaoId
                      ? <Badge style={{ cursor: 'pointer' }} variant="outline" onClick={() => setOpId(m.ordemProducaoId)}>{opLabel(m)}</Badge>
                      : <Text size="xs" c="dimmed">{m.setor ?? '—'}</Text>}
                  </Table.Td>
                  <Table.Td>
                    <Text size="xs">{m.usuarioNome}</Text>
                    {m.solicitanteNome && <Text size="xs" c="dimmed">retirou: {m.solicitanteNome}</Text>}
                  </Table.Td>
                  <Table.Td>
                    {!m.estornado && m.tipo !== 'ESTORNO' && (
                      <Tooltip label="Estornar"><ActionIcon variant="subtle" color="gray" onClick={() => { setEstornar(m); setMotivo('') }}><IconArrowBackUp size={16} /></ActionIcon></Tooltip>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
              {dados && dados.dados.length === 0 && <Table.Tr><Table.Td colSpan={11}><Text ta="center" c="dimmed" py="lg">Nenhum movimento no filtro.</Text></Table.Td></Table.Tr>}
            </Table.Tbody>
          </Table>
        )}
      </Paper>

      {dados && dados.total > dados.limit && (
        <Group justify="space-between">
          <Text size="xs" c="dimmed">{dados.total} movimentos</Text>
          <Pagination total={Math.ceil(dados.total / dados.limit)} value={page} onChange={setPage} />
        </Group>
      )}

      <Modal opened={!!estornar} onClose={() => setEstornar(null)} title={`Estornar movimento #${estornar?.numero}`} centered>
        <Stack>
          <Text size="sm">
            {estornar && `${TIPOS[estornar.tipo]?.label}: ${qtd(Math.abs(estornar.quantidade), 4)} de ${estornar.produto?.nome}. `}
            Será criado um lançamento inverso. Em transferências, as duas pontas são estornadas juntas.
          </Text>
          <Textarea label="Motivo do estorno" required minRows={2} autosize value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setEstornar(null)}>Cancelar</Button>
            <Button color="red" loading={estornando} disabled={motivo.trim().length < 5} onClick={confirmarEstorno}>Estornar</Button>
          </Group>
        </Stack>
      </Modal>

      <LancamentoModal opened={lanc} onClose={() => setLanc(false)} onDone={carregar} locais={ativos} />
      <OpConsumoDrawer opId={opId} onClose={() => setOpId(null)} />
      <RaioXDrawer produtoId={raioX} onClose={() => setRaioX(null)} onLancar={() => { setRaioX(null); setLanc(true) }} onAbrirOp={(id) => { setRaioX(null); setOpId(id) }} />
    </Stack>
  )
}
