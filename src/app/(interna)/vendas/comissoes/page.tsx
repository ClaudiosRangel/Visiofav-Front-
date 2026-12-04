'use client'

/**
 * Comissões de agentes (vendedores/representantes):
 *  - Extrato: saldo em aberto por agente, lançamentos (liberações e estornos) e fechamento, que gera
 *    a conta a pagar do agente;
 *  - Regras de pagamento: quando a comissão é liberada (faturamento, entrega, liquidação por parcela
 *    ou total, aprovação do pedido) e a base (com/sem IPI, frete, ST...). Padrão da empresa + exceções
 *    por agente. A regra vigente fica congelada no pedido no momento da venda.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Badge, Button, Card, Checkbox, Group, LoadingOverlay, Modal, NumberInput, Paper, ScrollArea, Select,
  SegmentedControl, Stack, Table, Tabs, Text, Title, Tooltip,
} from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { notifications } from '@mantine/notifications'
import { IconCash, IconInfoCircle, IconPlus, IconRefresh, IconTrash } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { MOMENTOS_COMISSAO, carregarVendedores, formatarMoedaBR, formatarPercBR, type VendedorOpcao } from '@/lib/comissoes'

interface Regra {
  id?: string | null
  vendedorId?: string | null
  vendedorNome?: string | null
  momento: string
  percentualAntecipado: number
  incluiIpi: boolean
  incluiIcmsSt: boolean
  incluiFrete: boolean
  incluiSeguroOutras: boolean
  descontaDesconto: boolean
  incluiJurosRecebidos: boolean
  estornaDevolucao: boolean
  diasPagamento: number
}

const REGRA_VAZIA: Regra = {
  momento: 'LIQUIDACAO_PARCELA', percentualAntecipado: 0, incluiIpi: false, incluiIcmsSt: false, incluiFrete: false,
  incluiSeguroOutras: false, descontaDesconto: true, incluiJurosRecebidos: false, estornaDevolucao: true, diasPagamento: 10,
}

const rotuloMomento = (m: string) => MOMENTOS_COMISSAO.find((x) => x.value === m)?.label ?? m
const dataBR = (d: string | Date | null | undefined) => (d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—')

export default function ComissoesPage() {
  useModuloGuard('VENDAS')
  useEffect(() => { document.title = 'Vizor - Vendas - Comissões' }, [])
  return (
    <div className="p-4">
      <Group justify="space-between" mb="md">
        <div>
          <Title order={3}>Comissões</Title>
          <Text size="sm" c="dimmed">Extrato dos agentes, fechamento com conta a pagar e regras de pagamento.</Text>
        </div>
      </Group>
      <Tabs defaultValue="extrato">
        <Tabs.List mb="md">
          <Tabs.Tab value="extrato">Extrato e fechamento</Tabs.Tab>
          <Tabs.Tab value="regras">Regras de pagamento</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="extrato"><Extrato /></Tabs.Panel>
        <Tabs.Panel value="regras"><Regras /></Tabs.Panel>
      </Tabs>
    </div>
  )
}

// ─── Extrato ──────────────────────────────────────────────────────────────────────

function Extrato() {
  const [resumo, setResumo] = useState<any[]>([])
  const [carregando, setCarregando] = useState(false)
  const [agente, setAgente] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<'ABERTO' | 'FECHADO' | 'TODOS'>('ABERTO')
  const [extrato, setExtrato] = useState<{ lancamentos: any[]; fechamentos: any[] } | null>(null)
  const [fechar, setFechar] = useState<{ ate: Date | null; gerarContaPagar: boolean } | null>(null)
  const [processando, setProcessando] = useState(false)

  async function carregarResumo() {
    setCarregando(true)
    try {
      const { data } = await api.get('/comissoes-agentes/resumo')
      setResumo(data)
    } finally {
      setCarregando(false)
    }
  }
  async function carregarExtrato(id: string, sit = situacao) {
    const { data } = await api.get(`/comissoes-agentes/agentes/${id}/extrato`, { params: { situacao: sit } })
    setExtrato(data)
  }
  useEffect(() => { void carregarResumo() }, [])
  useEffect(() => { if (agente) void carregarExtrato(agente) }, [agente, situacao])

  const agenteSel = resumo.find((r) => r.vendedorId === agente)
  const abertos = useMemo(() => (extrato?.lancamentos ?? []).filter((l) => !l.fechamentoId), [extrato])
  const totalAberto = abertos.reduce((s, l) => s + l.valor, 0)

  async function confirmarFechamento() {
    if (!agente || !fechar?.ate) return
    setProcessando(true)
    try {
      const { data } = await api.post(`/comissoes-agentes/agentes/${agente}/fechar`, { ate: fechar.ate.toISOString(), gerarContaPagar: fechar.gerarContaPagar })
      notifications.show({ color: 'green', title: 'Comissão fechada', message: `${formatarMoedaBR(data.valorTotal)} em ${data.quantidade} lançamento(s)${data.contaPagarId ? '; conta a pagar gerada' : ''}.` })
      setFechar(null)
      await Promise.all([carregarResumo(), carregarExtrato(agente)])
    } catch (e: any) {
      notifications.show({ color: 'red', title: 'Não foi possível fechar', message: e?.response?.data?.message || 'Falha ao fechar' })
    } finally {
      setProcessando(false)
    }
  }

  async function cancelarFechamento(id: string) {
    if (!agente) return
    setProcessando(true)
    try {
      await api.post(`/comissoes-agentes/fechamentos/${id}/cancelar`)
      notifications.show({ color: 'green', title: 'Fechamento cancelado', message: 'Os lançamentos voltaram para o saldo em aberto.' })
      await Promise.all([carregarResumo(), carregarExtrato(agente)])
    } catch (e: any) {
      notifications.show({ color: 'red', title: 'Não foi possível cancelar', message: e?.response?.data?.message || 'Falha ao cancelar' })
    } finally {
      setProcessando(false)
    }
  }

  async function reprocessar() {
    setProcessando(true)
    try {
      const { data } = await api.post('/comissoes-agentes/reprocessar')
      notifications.show({ color: 'green', title: 'Extrato reprocessado', message: `${data.pedidos} pedido(s) conferido(s), ${data.lancamentos} lançamento(s) novo(s).` })
      await carregarResumo()
      if (agente) await carregarExtrato(agente)
    } finally {
      setProcessando(false)
    }
  }

  return (
    <div className="grid grid-cols-12 gap-4">
      <Card withBorder className="col-span-4" pos="relative" p="sm">
        <LoadingOverlay visible={carregando} />
        <Group justify="space-between" mb="xs">
          <Text fw={600}>Agentes</Text>
          <Tooltip label="Confere todos os pedidos com comissão e lança o que faltar (liberações e estornos)">
            <Button size="xs" variant="default" leftSection={<IconRefresh size={14} />} onClick={reprocessar} loading={processando}>Reprocessar</Button>
          </Tooltip>
        </Group>
        <ScrollArea h={560}>
          <Table highlightOnHover verticalSpacing={4} fz="sm">
            <Table.Thead>
              <Table.Tr><Table.Th>Agente</Table.Th><Table.Th ta="right">Em aberto</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {resumo.map((r) => (
                <Table.Tr key={r.vendedorId} onClick={() => setAgente(r.vendedorId)} style={{ cursor: 'pointer' }}
                  bg={agente === r.vendedorId ? 'var(--mantine-color-blue-light)' : undefined}>
                  <Table.Td>
                    <Text size="sm">{r.nome}</Text>
                    <Text size="xs" c="dimmed">padrão {formatarPercBR(r.percentualPadrao)}</Text>
                  </Table.Td>
                  <Table.Td ta="right">
                    <Text size="sm" fw={r.saldoAberto > 0 ? 600 : 400}>{formatarMoedaBR(r.saldoAberto)}</Text>
                    {r.lancamentosAbertos > 0 && <Text size="xs" c="dimmed">{r.lancamentosAbertos} lanç.</Text>}
                  </Table.Td>
                </Table.Tr>
              ))}
              {resumo.length === 0 && !carregando && (
                <Table.Tr><Table.Td colSpan={2}><Text size="sm" c="dimmed" ta="center">Nenhum agente cadastrado.</Text></Table.Td></Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </ScrollArea>
      </Card>

      <Card withBorder className="col-span-8" p="sm">
        {!agente ? (
          <Text size="sm" c="dimmed" ta="center" py="xl">Escolha um agente para ver o extrato.</Text>
        ) : (
          <Stack gap="sm">
            <Group justify="space-between">
              <div>
                <Text fw={600}>{agenteSel?.nome}</Text>
                <Text size="xs" c="dimmed">Saldo em aberto: <b>{formatarMoedaBR(agenteSel?.saldoAberto ?? 0)}</b></Text>
              </div>
              <Group gap="xs">
                <SegmentedControl size="xs" value={situacao} onChange={(v) => setSituacao(v as any)}
                  data={[{ value: 'ABERTO', label: 'Em aberto' }, { value: 'FECHADO', label: 'Fechados' }, { value: 'TODOS', label: 'Todos' }]} />
                <Button size="xs" leftSection={<IconCash size={14} />} disabled={(agenteSel?.saldoAberto ?? 0) <= 0}
                  onClick={() => setFechar({ ate: new Date(), gerarContaPagar: true })}>
                  Fechar comissão
                </Button>
              </Group>
            </Group>

            <ScrollArea h={330}>
              <Table striped verticalSpacing={4} fz="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Data</Table.Th><Table.Th>Pedido</Table.Th><Table.Th>Cliente</Table.Th><Table.Th>Evento</Table.Th>
                    <Table.Th ta="right">Base</Table.Th><Table.Th ta="right">%</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th>Situação</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {(extrato?.lancamentos ?? []).map((l) => (
                    <Table.Tr key={l.id}>
                      <Table.Td>{dataBR(l.data)}</Table.Td>
                      <Table.Td>{l.pedidoNumero ?? '—'}</Table.Td>
                      <Table.Td><Text size="sm" lineClamp={1}>{l.cliente ?? '—'}</Text></Table.Td>
                      <Table.Td><Text size="sm" lineClamp={1}>{l.descricao}</Text></Table.Td>
                      <Table.Td ta="right">{formatarMoedaBR(l.base)}</Table.Td>
                      <Table.Td ta="right">{formatarPercBR(l.percentual)}</Table.Td>
                      <Table.Td ta="right"><Text size="sm" fw={600} c={l.valor < 0 ? 'red' : undefined}>{formatarMoedaBR(l.valor)}</Text></Table.Td>
                      <Table.Td>{l.fechamentoId ? <Badge size="xs" variant="light" color="gray">Fechado</Badge> : <Badge size="xs" variant="light" color="blue">Aberto</Badge>}</Table.Td>
                    </Table.Tr>
                  ))}
                  {(extrato?.lancamentos ?? []).length === 0 && (
                    <Table.Tr><Table.Td colSpan={8}><Text size="sm" c="dimmed" ta="center">Sem lançamentos.</Text></Table.Td></Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </ScrollArea>

            <Text fw={600} size="sm">Fechamentos</Text>
            <ScrollArea h={150}>
              <Table verticalSpacing={4} fz="sm">
                <Table.Thead>
                  <Table.Tr><Table.Th>Feito em</Table.Th><Table.Th>Até</Table.Th><Table.Th ta="right">Lançamentos</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th>Situação</Table.Th><Table.Th /></Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {(extrato?.fechamentos ?? []).map((f) => (
                    <Table.Tr key={f.id}>
                      <Table.Td>{dataBR(f.criadoEm)}</Table.Td>
                      <Table.Td>{dataBR(f.periodoFim)}</Table.Td>
                      <Table.Td ta="right">{f.quantidade}</Table.Td>
                      <Table.Td ta="right">{formatarMoedaBR(f.valorTotal)}</Table.Td>
                      <Table.Td>
                        <Badge size="xs" variant="light" color={f.status === 'CANCELADO' ? 'gray' : 'green'}>{f.status === 'CANCELADO' ? 'Cancelado' : 'Fechado'}</Badge>
                        {f.contaPagarId && f.status !== 'CANCELADO' && <Text size="xs" c="dimmed">conta a pagar gerada</Text>}
                      </Table.Td>
                      <Table.Td>
                        {f.status !== 'CANCELADO' && (
                          <Button size="compact-xs" variant="subtle" color="red" onClick={() => cancelarFechamento(f.id)} loading={processando}>Cancelar</Button>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                  {(extrato?.fechamentos ?? []).length === 0 && (
                    <Table.Tr><Table.Td colSpan={6}><Text size="sm" c="dimmed" ta="center">Nenhum fechamento.</Text></Table.Td></Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          </Stack>
        )}
      </Card>

      <Modal opened={!!fechar} onClose={() => setFechar(null)} title="Fechar comissão" centered>
        {fechar && (
          <Stack gap="sm">
            <DatePickerInput label="Fechar lançamentos até" value={fechar.ate} onChange={(d) => setFechar({ ...fechar, ate: d as Date | null })} valueFormat="DD/MM/YYYY" />
            <Text size="sm">Em aberto no extrato exibido: <b>{formatarMoedaBR(totalAberto)}</b> ({abertos.length} lançamento(s)).</Text>
            <Checkbox label="Gerar conta a pagar para o agente" checked={fechar.gerarContaPagar} onChange={(e) => setFechar({ ...fechar, gerarContaPagar: e.currentTarget.checked })} />
            <Alert variant="light" icon={<IconInfoCircle size={16} />}>
              Estornos posteriores (devolução, estorno de baixa) entram no próximo fechamento, descontando do saldo.
            </Alert>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setFechar(null)}>Voltar</Button>
              <Button onClick={confirmarFechamento} loading={processando} disabled={!fechar.ate}>Fechar</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </div>
  )
}

// ─── Regras de pagamento ──────────────────────────────────────────────────────────

function FormRegra({ valor, onChange }: { valor: Regra; onChange: (r: Regra) => void }) {
  const set = (c: Partial<Regra>) => onChange({ ...valor, ...c })
  const liquidacao = valor.momento !== 'FATURAMENTO' && valor.momento !== 'PEDIDO_APROVADO'
  return (
    <div className="grid grid-cols-2 gap-4">
      <Stack gap="sm">
        <Select label="Quando a comissão é liberada" data={MOMENTOS_COMISSAO} value={valor.momento} allowDeselect={false} onChange={(v) => set({ momento: v || 'LIQUIDACAO_PARCELA' })} />
        {liquidacao && (
          <NumberInput label="Antecipar no faturamento (%)" description="Parte da comissão liberada já na NF-e; o restante segue a regra acima." min={0} max={100} decimalScale={2} value={valor.percentualAntecipado}
            onChange={(v) => set({ percentualAntecipado: typeof v === 'number' ? v : 0 })} />
        )}
        <NumberInput label="Vencimento da conta a pagar (dias após o fechamento)" min={0} max={365} value={valor.diasPagamento}
          onChange={(v) => set({ diasPagamento: typeof v === 'number' ? v : 0 })} />
      </Stack>
      <Stack gap={8}>
        <Text size="sm" fw={500}>Base de cálculo</Text>
        <Text size="xs" c="dimmed">Valor dos produtos da NF-e, mais:</Text>
        <Checkbox label="IPI" checked={valor.incluiIpi} onChange={(e) => set({ incluiIpi: e.currentTarget.checked })} />
        <Checkbox label="ICMS substituição tributária" checked={valor.incluiIcmsSt} onChange={(e) => set({ incluiIcmsSt: e.currentTarget.checked })} />
        <Checkbox label="Frete" checked={valor.incluiFrete} onChange={(e) => set({ incluiFrete: e.currentTarget.checked })} />
        <Checkbox label="Seguro e outras despesas" checked={valor.incluiSeguroOutras} onChange={(e) => set({ incluiSeguroOutras: e.currentTarget.checked })} />
        <Checkbox label="Descontar o desconto da nota" checked={valor.descontaDesconto} onChange={(e) => set({ descontaDesconto: e.currentTarget.checked })} />
        {valor.momento === 'LIQUIDACAO_PARCELA' && (
          <Checkbox label="Juros e multa recebidos também geram comissão" checked={valor.incluiJurosRecebidos} onChange={(e) => set({ incluiJurosRecebidos: e.currentTarget.checked })} />
        )}
        <Checkbox label="Devolução estorna a comissão proporcional" checked={valor.estornaDevolucao} onChange={(e) => set({ estornaDevolucao: e.currentTarget.checked })} />
      </Stack>
    </div>
  )
}

function Regras() {
  const [padrao, setPadrao] = useState<Regra>(REGRA_VAZIA)
  const [excecoes, setExcecoes] = useState<Regra[]>([])
  const [vendedores, setVendedores] = useState<VendedorOpcao[]>([])
  const [editando, setEditando] = useState<Regra | null>(null)
  const [salvando, setSalvando] = useState(false)

  async function carregar() {
    const { data } = await api.get('/comissoes-agentes/regras')
    setPadrao({ ...REGRA_VAZIA, ...data.padrao })
    setExcecoes(data.excecoes)
  }
  useEffect(() => {
    void carregar()
    carregarVendedores().then(setVendedores).catch(() => setVendedores([]))
  }, [])

  const corpo = (r: Regra) => ({
    momento: r.momento, percentualAntecipado: r.percentualAntecipado, incluiIpi: r.incluiIpi, incluiIcmsSt: r.incluiIcmsSt,
    incluiFrete: r.incluiFrete, incluiSeguroOutras: r.incluiSeguroOutras, descontaDesconto: r.descontaDesconto,
    incluiJurosRecebidos: r.incluiJurosRecebidos, estornaDevolucao: r.estornaDevolucao, diasPagamento: r.diasPagamento,
  })

  async function salvarPadrao() {
    setSalvando(true)
    try {
      await api.put('/comissoes-agentes/regras/padrao', corpo(padrao))
      notifications.show({ color: 'green', title: 'Regra salva', message: 'Vale para os próximos pedidos (os já confirmados mantêm a regra da venda).' })
      await carregar()
    } catch (e: any) {
      notifications.show({ color: 'red', title: 'Erro', message: e?.response?.data?.message || 'Falha ao salvar' })
    } finally {
      setSalvando(false)
    }
  }

  async function salvarExcecao() {
    if (!editando?.vendedorId) return
    setSalvando(true)
    try {
      await api.put(`/comissoes-agentes/regras/agente/${editando.vendedorId}`, corpo(editando))
      setEditando(null)
      await carregar()
    } catch (e: any) {
      notifications.show({ color: 'red', title: 'Erro', message: e?.response?.data?.message || 'Falha ao salvar' })
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(id: string) {
    await api.delete(`/comissoes-agentes/regras/${id}`)
    await carregar()
  }

  return (
    <Stack gap="md">
      <Paper withBorder p="md" radius="md">
        <Group justify="space-between" mb="sm">
          <div>
            <Text fw={600}>Regra padrão da empresa</Text>
            <Text size="xs" c="dimmed">Usada por todos os agentes que não têm regra própria. A regra fica gravada no pedido na venda.</Text>
          </div>
          <Button onClick={salvarPadrao} loading={salvando}>Salvar regra padrão</Button>
        </Group>
        <FormRegra valor={padrao} onChange={setPadrao} />
      </Paper>

      <Paper withBorder p="md" radius="md">
        <Group justify="space-between" mb="sm">
          <div>
            <Text fw={600}>Regras por agente</Text>
            <Text size="xs" c="dimmed">Exceções à regra padrão para agentes específicos.</Text>
          </div>
          <Button variant="light" leftSection={<IconPlus size={14} />} onClick={() => setEditando({ ...padrao, id: null, vendedorId: null })}>Nova regra de agente</Button>
        </Group>
        <Table striped verticalSpacing={4} fz="sm">
          <Table.Thead>
            <Table.Tr><Table.Th>Agente</Table.Th><Table.Th>Quando libera</Table.Th><Table.Th>Base</Table.Th><Table.Th w={130} /></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {excecoes.map((r) => (
              <Table.Tr key={r.id ?? r.vendedorId}>
                <Table.Td>{r.vendedorNome ?? '—'}</Table.Td>
                <Table.Td>{rotuloMomento(r.momento)}{r.percentualAntecipado > 0 ? ` (${r.percentualAntecipado}% antecipado)` : ''}</Table.Td>
                <Table.Td>
                  Produtos{r.incluiIpi ? ' + IPI' : ''}{r.incluiIcmsSt ? ' + ST' : ''}{r.incluiFrete ? ' + frete' : ''}{r.incluiSeguroOutras ? ' + seguro/outras' : ''}
                </Table.Td>
                <Table.Td>
                  <Group gap={4} justify="flex-end">
                    <Button size="compact-xs" variant="subtle" onClick={() => setEditando(r)}>Editar</Button>
                    <Button size="compact-xs" variant="subtle" color="red" leftSection={<IconTrash size={12} />} onClick={() => r.id && excluir(r.id)}>Excluir</Button>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
            {excecoes.length === 0 && (
              <Table.Tr><Table.Td colSpan={4}><Text size="sm" c="dimmed" ta="center">Todos os agentes seguem a regra padrão.</Text></Table.Td></Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Paper>

      <Modal opened={!!editando} onClose={() => setEditando(null)} title="Regra de pagamento do agente" size="xl" centered>
        {editando && (
          <Stack gap="md">
            <Select label="Agente" data={vendedores} value={editando.vendedorId ?? null} searchable disabled={!!editando.id}
              onChange={(v) => setEditando({ ...editando, vendedorId: v })} />
            <FormRegra valor={editando} onChange={setEditando} />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setEditando(null)}>Cancelar</Button>
              <Button onClick={salvarExcecao} loading={salvando} disabled={!editando.vendedorId}>Salvar</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  )
}
