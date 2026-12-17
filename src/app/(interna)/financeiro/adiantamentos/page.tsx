'use client'

/**
 * Adiantamentos de clientes (devemos a mercadoria até entregar) e a
 * fornecedores (temos direito à mercadoria até a nota chegar). Compensação com
 * o título da nota, devolução do saldo e alertas de adiantamento esquecido.
 */
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Badge, Button, Card, Group, Modal, NumberInput, SegmentedControl, Select, SimpleGrid, Stack, Table, Text, TextInput, Title } from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { notifications } from '@mantine/notifications'
import { IconAlertTriangle, IconPlus } from '@tabler/icons-react'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { api } from '@/lib/api'

const brl = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const erroMsg = (e: any) => e?.response?.data?.message ?? 'Falha'

export default function AdiantamentosPage() {
  useModuloGuard('FINANCEIRO')
  useEffect(() => { document.title = 'Vizor - Financeiro - Adiantamentos' }, [])
  const qc = useQueryClient()
  const [tipo, setTipo] = useState<'CLIENTE' | 'FORNECEDOR'>('CLIENTE')
  const [status, setStatus] = useState<string | null>('ABERTO')
  const [novo, setNovo] = useState(false)
  const [compensar, setCompensar] = useState<any | null>(null)

  const lista = useQuery<any[]>({ queryKey: ['adiantamentos', tipo, status], queryFn: async () => (await api.get('/financeiro/controle/adiantamentos', { params: { tipo, status: status ?? undefined } })).data })
  const resumo = useQuery<any>({ queryKey: ['adiantamentos-resumo'], queryFn: async () => (await api.get('/financeiro/controle/adiantamentos/resumo')).data })
  const alertas = useQuery<any[]>({ queryKey: ['adiantamentos-alertas'], queryFn: async () => (await api.get('/financeiro/controle/adiantamentos/alertas')).data })
  const recarregar = () => qc.invalidateQueries({ queryKey: ['adiantamentos'] }).then(() => { qc.invalidateQueries({ queryKey: ['adiantamentos-resumo'] }); qc.invalidateQueries({ queryKey: ['adiantamentos-alertas'] }) })

  const devolver = async (a: any) => {
    try {
      await api.post(`/financeiro/controle/adiantamentos/${a.id}/devolver`, { contaFinanceiraId: a.contaFinanceiraId ?? null })
      notifications.show({ color: 'green', message: 'Saldo devolvido' })
      recarregar()
    } catch (e) { notifications.show({ color: 'red', message: erroMsg(e) }) }
  }

  return (
    <Stack>
      <Group justify="space-between">
        <div>
          <Text size="sm" c="dimmed">Início / Financeiro / Adiantamentos</Text>
          <Title order={3}>Adiantamentos</Title>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setNovo(true)}>Novo adiantamento</Button>
      </Group>

      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Card withBorder><Text size="sm" c="dimmed">Recebido de clientes (a entregar)</Text><Text fw={700} size="xl">{brl(resumo.data?.totalClientes ?? 0)}</Text></Card>
        <Card withBorder><Text size="sm" c="dimmed">Pago a fornecedores (nota a chegar)</Text><Text fw={700} size="xl">{brl(resumo.data?.totalFornecedores ?? 0)}</Text></Card>
      </SimpleGrid>

      {(alertas.data ?? []).length > 0 && (
        <Alert color="orange" icon={<IconAlertTriangle size={18} />} title="Adiantamentos que precisam de atenção">
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {(alertas.data ?? []).map((a, i) => <li key={i}>{a.parceiro ?? 'Parceiro'} — {brl(a.saldo)}: {a.motivo}</li>)}
          </ul>
        </Alert>
      )}

      <Card withBorder>
        <Group mb="sm">
          <SegmentedControl value={tipo} onChange={(v) => setTipo(v as any)} data={[{ value: 'CLIENTE', label: 'De clientes' }, { value: 'FORNECEDOR', label: 'A fornecedores' }]} />
          <Select value={status} onChange={setStatus} clearable placeholder="Todos" data={['ABERTO', 'COMPENSADO', 'DEVOLVIDO']} w={180} />
        </Group>
        <Table striped>
          <Table.Thead>
            <Table.Tr><Table.Th>Data</Table.Th><Table.Th>Parceiro</Table.Th><Table.Th>Descrição</Table.Th><Table.Th>Previsto</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th ta="right">Saldo</Table.Th><Table.Th>Status</Table.Th><Table.Th /></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {(lista.data ?? []).map((a) => (
              <Table.Tr key={a.id}>
                <Table.Td>{new Date(a.data).toLocaleDateString('pt-BR')}</Table.Td>
                <Table.Td>{a.parceiro}</Table.Td>
                <Table.Td>{a.descricao}{a.referencia && <Text span size="xs" c="dimmed"> · {a.referencia}</Text>}</Table.Td>
                <Table.Td>{a.dataPrevista ? new Date(a.dataPrevista).toLocaleDateString('pt-BR') : '—'}</Table.Td>
                <Table.Td ta="right">{brl(a.valor)}</Table.Td>
                <Table.Td ta="right">{brl(a.saldo)}</Table.Td>
                <Table.Td><Badge color={a.status === 'ABERTO' ? 'blue' : 'gray'}>{a.status}</Badge></Table.Td>
                <Table.Td>
                  {a.status === 'ABERTO' && (
                    <Group gap={4}>
                      <Button size="xs" variant="light" onClick={() => setCompensar(a)}>Compensar</Button>
                      <Button size="xs" variant="subtle" color="orange" onClick={() => devolver(a)}>Devolver saldo</Button>
                    </Group>
                  )}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Card>

      <NovoAdiantamentoModal opened={novo} onClose={() => setNovo(false)} onSaved={recarregar} />
      <CompensarModal adiantamento={compensar} onClose={() => setCompensar(null)} onSaved={recarregar} />
    </Stack>
  )
}

function NovoAdiantamentoModal({ opened, onClose, onSaved }: { opened: boolean; onClose: () => void; onSaved: () => void }) {
  const [tipo, setTipo] = useState<'CLIENTE' | 'FORNECEDOR'>('CLIENTE')
  const [parceiroId, setParceiroId] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [valor, setValor] = useState<number | ''>('')
  const [descricao, setDescricao] = useState('')
  const [referencia, setReferencia] = useState('')
  const [data, setData] = useState<Date | null>(new Date())
  const [prevista, setPrevista] = useState<Date | null>(null)
  const [conta, setConta] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const contas = useQuery<any>({ queryKey: ['fin-contas-adiant'], queryFn: async () => (await api.get('/financeiro/contas')).data, enabled: opened })
  const parceiros = useQuery<any>({
    queryKey: ['adiant-parceiros', tipo, busca],
    queryFn: async () => (await api.get(tipo === 'CLIENTE' ? '/clientes' : '/fornecedores', { params: { limit: 50, search: busca || undefined, busca: busca || undefined } })).data,
    enabled: opened,
  })
  const listaContas: any[] = Array.isArray(contas.data) ? contas.data : contas.data?.data ?? []
  const listaParceiros: any[] = Array.isArray(parceiros.data) ? parceiros.data : parceiros.data?.data ?? []

  const salvar = async () => {
    setSalvando(true)
    try {
      await api.post('/financeiro/controle/adiantamentos', {
        tipo,
        ...(tipo === 'CLIENTE' ? { clienteId: parceiroId } : { fornecedorId: parceiroId }),
        valor: Number(valor),
        descricao,
        referencia: referencia || null,
        data: (data ?? new Date()).toISOString(),
        dataPrevista: prevista ? prevista.toISOString() : null,
        contaFinanceiraId: conta,
      })
      notifications.show({ color: 'green', message: 'Adiantamento registrado' })
      onSaved(); onClose()
    } catch (e) { notifications.show({ color: 'red', message: erroMsg(e) }) } finally { setSalvando(false) }
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Novo adiantamento" size="lg">
      <Stack>
        <SegmentedControl value={tipo} onChange={(v) => { setTipo(v as any); setParceiroId(null) }} data={[{ value: 'CLIENTE', label: 'Recebido de cliente' }, { value: 'FORNECEDOR', label: 'Pago a fornecedor' }]} />
        <Select
          label={tipo === 'CLIENTE' ? 'Cliente' : 'Fornecedor'}
          searchable
          onSearchChange={setBusca}
          data={listaParceiros.map((p) => ({ value: p.id, label: p.razaoSocial ?? p.nome }))}
          value={parceiroId}
          onChange={setParceiroId}
          required
        />
        <SimpleGrid cols={2}>
          <NumberInput label="Valor" required value={valor} onChange={(v) => setValor(v === '' ? '' : Number(v))} decimalScale={2} min={0} prefix="R$ " />
          <Select label="Conta (entrada/saída do dinheiro)" clearable data={listaContas.map((c) => ({ value: c.id, label: c.nome }))} value={conta} onChange={setConta} />
          <DateInput label="Data" value={data} onChange={setData} valueFormat="DD/MM/YYYY" />
          <DateInput label={tipo === 'CLIENTE' ? 'Entrega prevista' : 'Chegada prevista da nota'} value={prevista} onChange={setPrevista} valueFormat="DD/MM/YYYY" clearable />
        </SimpleGrid>
        <TextInput label="Descrição" required value={descricao} onChange={(e) => setDescricao(e.currentTarget.value)} />
        <TextInput label="Referência (pedido, proposta, contrato)" value={referencia} onChange={(e) => setReferencia(e.currentTarget.value)} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button loading={salvando} disabled={!parceiroId || !valor || !descricao} onClick={salvar}>Salvar</Button>
        </Group>
      </Stack>
    </Modal>
  )
}

function CompensarModal({ adiantamento, onClose, onSaved }: { adiantamento: any | null; onClose: () => void; onSaved: () => void }) {
  const [tituloId, setTituloId] = useState<string | null>(null)
  const [valor, setValor] = useState<number | ''>('')
  const [salvando, setSalvando] = useState(false)
  const ehCliente = adiantamento?.tipo === 'CLIENTE'
  const parceiroId = adiantamento?.clienteId ?? adiantamento?.fornecedorId
  const titulos = useQuery<any>({
    queryKey: ['adiant-titulos', adiantamento?.id],
    queryFn: async () => (await api.get(ehCliente ? '/contas-receber' : '/contas-pagar', { params: { limit: 100, ...(ehCliente ? { clienteId: parceiroId } : { fornecedorId: parceiroId }) } })).data,
    enabled: !!adiantamento && !!parceiroId,
  })
  useEffect(() => { setTituloId(null); setValor('') }, [adiantamento])
  const abertos = (titulos.data?.data ?? []).filter((t: any) => t.status === 'ABERTA')

  const salvar = async () => {
    setSalvando(true)
    try {
      const { data } = await api.post(`/financeiro/controle/adiantamentos/${adiantamento.id}/compensar`, { tituloId, ...(valor ? { valor: Number(valor) } : {}) })
      notifications.show({ color: 'green', message: `Compensado ${brl(data.compensado)}; saldo ${brl(data.saldoRestante)}` })
      onSaved(); onClose()
    } catch (e) { notifications.show({ color: 'red', message: erroMsg(e) }) } finally { setSalvando(false) }
  }

  return (
    <Modal opened={!!adiantamento} onClose={onClose} title="Compensar adiantamento">
      {adiantamento && (
        <Stack>
          <Text size="sm">{adiantamento.parceiro} — saldo {brl(adiantamento.saldo)}</Text>
          <Select
            label={ehCliente ? 'Título a receber da nota' : 'Título a pagar da nota'}
            data={abertos.map((t: any) => ({ value: t.id, label: `${t.descricao} — ${brl(t.valor)} (venc. ${new Date(t.dataVencimento).toLocaleDateString('pt-BR')})` }))}
            value={tituloId}
            onChange={setTituloId}
            searchable
          />
          {!abertos.length && !titulos.isLoading && <Text size="sm" c="dimmed">Nenhum título em aberto deste parceiro.</Text>}
          <NumberInput label="Valor a compensar (vazio = o máximo possível)" value={valor} onChange={(v) => setValor(v === '' ? '' : Number(v))} decimalScale={2} min={0} prefix="R$ " />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>Cancelar</Button>
            <Button loading={salvando} disabled={!tituloId} onClick={salvar}>Compensar</Button>
          </Group>
        </Stack>
      )}
    </Modal>
  )
}
