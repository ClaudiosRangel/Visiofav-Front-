'use client'
/**
 * PCP > Pedidos em Andamento.
 * Pedidos cujo orçamento foi concluído: o PCP vê em que ponto cada um está (comercial, pré-impressão,
 * aguardando o cliente, aprovado, OP gerada...), abre a Ficha Master e o orçamento e registra
 * observações. Só altera dados depois da aprovação do cliente e da geração da OP.
 * Consome /pcp/pedidos-andamento. Acesso por menu do PCP ("pedidos-andamento").
 */
import { useCallback, useEffect, useState } from 'react'
import {
  Alert, Badge, Button, Center, Drawer, Group, Loader, Pagination, Paper, Select, SimpleGrid, Stack, Table,
  Tabs, Text, TextInput, Textarea, Title, Accordion,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconExternalLink, IconRefresh, IconSearch } from '@tabler/icons-react'
import { api } from '@/lib/api'
import FichaMasterPedidoPanel from '@/components/comercial/FichaMasterPedidoPanel'
import MateriaisPedidoPanel from '@/components/comercial/MateriaisPedidoPanel'
import ItensOpPedido from '@/components/pcp/ItensOpPedido'
import ModoProducaoPanel from '@/components/pcp/ModoProducaoPanel'
import VariacoesProducaoPanel from '@/components/pcp/VariacoesProducaoPanel'
import PreImpressaoAcompanhamento, { type PreImpressaoDetalhe } from '@/components/pcp/PreImpressaoAcompanhamento'

interface Linha {
  id: string
  numero: number
  cliente: string | null
  produto: string | null
  quantidade: number | null
  tiragens: string | null
  siglaAcabado: string | null
  rotuloOperacao: string
  operacao: string
  situacao: string
  rotuloSituacao: string
  clienteAprovou: boolean
  opGerada: boolean
  ops: Array<{ id: string; numero: number; status: string }>
  orcamentoId: string | null
  orcamentoNumero: number | null
  valor: number | null
  paradoHaDias: number | null
  podeAlterar: boolean
}

interface Lista { data: Linha[]; total: number; page: number; totalPages: number; resumo: Record<string, number> }

interface Observacao { id: string; texto: string; criadoEm: string; autor: string | null }
interface Detalhe extends Linha {
  orcamento: { id: string; numero: number | null; status: string; valor: number | null } | null
  observacoes: Observacao[]
  preImpressao?: PreImpressaoDetalhe
  eventos: Array<{ id: string; tipoEvento: string | null; setorOrigem: string | null; setorDestino: string | null; motivo: string | null; criadoEm: string }>
}

const SITUACOES = [
  { value: 'NO_COMERCIAL', label: 'No Comercial' },
  { value: 'EM_ORCAMENTO', label: 'Em Orçamento' },
  { value: 'NA_PRE_IMPRESSAO', label: 'Na Pré-impressão' },
  { value: 'AGUARDANDO_CLIENTE', label: 'Aguardando aprovação do cliente' },
  { value: 'APROVADO_CLIENTE', label: 'Aprovado pelo cliente' },
  { value: 'AGUARDANDO_OP', label: 'Aguardando geração da OP' },
  { value: 'OP_GERADA', label: 'OP gerada' },
  { value: 'PRODUCAO_CONCLUIDA', label: 'Produção concluída' },
  { value: 'EM_FATURAMENTO', label: 'Em faturamento' },
  { value: 'CONCLUIDO', label: 'Concluído' },
  { value: 'ENCERRADO', label: 'Cancelado / perdido' },
]
const OPERACOES = [
  { value: 'NOVO', label: 'Novo' },
  { value: 'REPETICAO', label: 'Repetição' },
  { value: 'MOSTRUARIO', label: 'Mostruário' },
  { value: 'ALTERACAO', label: 'Alteração' },
]
const COR_SITUACAO: Record<string, string> = {
  NO_COMERCIAL: 'gray',
  EM_ORCAMENTO: 'indigo',
  NA_PRE_IMPRESSAO: 'grape',
  AGUARDANDO_CLIENTE: 'orange',
  APROVADO_CLIENTE: 'teal',
  AGUARDANDO_OP: 'yellow',
  OP_GERADA: 'blue',
  PRODUCAO_CONCLUIDA: 'green',
  EM_FATURAMENTO: 'cyan',
  CONCLUIDO: 'green',
  ENCERRADO: 'red',
}

function moeda(v: number | null) {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export default function PedidosAndamentoPage() {
  useEffect(() => { document.title = 'PCP - Pedidos em Andamento' }, [])
  const [lista, setLista] = useState<Lista | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [pagina, setPagina] = useState(1)
  const [situacao, setSituacao] = useState<string | null>(null)
  const [operacao, setOperacao] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [buscaAplicada, setBuscaAplicada] = useState('')

  const [abertoId, setAbertoId] = useState<string | null>(null)
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null)
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false)
  const [novaObs, setNovaObs] = useState('')
  const [salvandoObs, setSalvandoObs] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.get<Lista>('/pcp/pedidos-andamento', {
        params: { page: pagina, limit: 20, situacao: situacao ?? undefined, operacao: operacao ?? undefined, busca: buscaAplicada || undefined },
      })
      setLista(data)
    } catch (e) {
      setLista(null)
      setErro((e as { response?: { data?: { message?: string } } }).response?.data?.message || 'Não foi possível carregar os pedidos.')
    } finally {
      setCarregando(false)
    }
  }, [pagina, situacao, operacao, buscaAplicada])

  useEffect(() => { void carregar() }, [carregar])

  const abrir = useCallback(async (id: string) => {
    setAbertoId(id)
    setDetalhe(null)
    setCarregandoDetalhe(true)
    try {
      const { data } = await api.get<Detalhe>(`/pcp/pedidos-andamento/${id}`)
      setDetalhe(data)
    } catch (e) {
      notifications.show({ color: 'red', message: (e as { response?: { data?: { message?: string } } }).response?.data?.message || 'Não foi possível abrir o pedido.' })
      setAbertoId(null)
    } finally {
      setCarregandoDetalhe(false)
    }
  }, [])

  async function registrarObs() {
    if (!abertoId || !novaObs.trim()) return
    setSalvandoObs(true)
    try {
      const { data } = await api.post<Observacao[]>(`/pcp/pedidos-andamento/${abertoId}/observacoes`, { texto: novaObs.trim() })
      setDetalhe((d) => (d ? { ...d, observacoes: data } : d))
      setNovaObs('')
    } catch (e) {
      notifications.show({ color: 'red', message: (e as { response?: { data?: { message?: string } } }).response?.data?.message || 'Não foi possível registrar a observação.' })
    } finally {
      setSalvandoObs(false)
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-start">
        <div>
          <Title order={3}>Pedidos em Andamento</Title>
          <Text size="sm" c="dimmed">
            Pedidos com orçamento concluído. Acompanhe onde cada um está até a OP. Dados só são alterados depois da aprovação do cliente e da OP gerada.
          </Text>
        </div>
        <Button variant="light" leftSection={<IconRefresh size={16} />} onClick={() => void carregar()}>Atualizar</Button>
      </Group>

      <Group align="flex-end" wrap="wrap">
        <TextInput
          style={{ minWidth: 260 }}
          label="Buscar"
          placeholder="Nº, cliente, produto ou sigla"
          leftSection={<IconSearch size={14} />}
          value={busca}
          onChange={(e) => setBusca(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { setPagina(1); setBuscaAplicada(busca.trim()) } }}
        />
        <Select label="Situação" placeholder="Todas" clearable data={SITUACOES} value={situacao} onChange={(v) => { setSituacao(v); setPagina(1) }} />
        <Select label="Operação" placeholder="Todas" clearable data={OPERACOES} value={operacao} onChange={(v) => { setOperacao(v); setPagina(1) }} />
        <Button variant="default" onClick={() => { setPagina(1); setBuscaAplicada(busca.trim()) }}>Filtrar</Button>
      </Group>

      {lista && Object.keys(lista.resumo).length > 0 && (
        <Group gap="xs" wrap="wrap">
          {SITUACOES.filter((s) => lista.resumo[s.value]).map((s) => (
            <Badge key={s.value} variant={situacao === s.value ? 'filled' : 'light'} color={COR_SITUACAO[s.value]} style={{ cursor: 'pointer' }}
              onClick={() => { setSituacao(situacao === s.value ? null : s.value); setPagina(1) }}>
              {s.label}: {lista.resumo[s.value]}
            </Badge>
          ))}
        </Group>
      )}

      {carregando ? (
        <Center py="xl"><Loader /></Center>
      ) : erro ? (
        <Alert color="red">{erro}</Alert>
      ) : !lista || lista.data.length === 0 ? (
        <Paper withBorder p="xl"><Text c="dimmed" ta="center">Nenhum pedido em andamento com os filtros atuais.</Text></Paper>
      ) : (
        <>
          <Table.ScrollContainer minWidth={900}>
            <Table highlightOnHover withTableBorder>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Pedido</Table.Th>
                  <Table.Th>Cliente</Table.Th>
                  <Table.Th>Produto</Table.Th>
                  <Table.Th>Operação</Table.Th>
                  <Table.Th>Situação</Table.Th>
                  <Table.Th>Cliente aprovou</Table.Th>
                  <Table.Th>OP</Table.Th>
                  <Table.Th ta="right">Parado</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {lista.data.map((l) => (
                  <Table.Tr key={l.id} style={{ cursor: 'pointer' }} onClick={() => void abrir(l.id)}>
                    <Table.Td><Text fw={600}>{l.numero}</Text></Table.Td>
                    <Table.Td>{l.cliente || '—'}</Table.Td>
                    <Table.Td>
                      <Text size="sm">{l.produto || '—'}</Text>
                      {l.siglaAcabado && <Text size="xs" c="dimmed">Sigla {l.siglaAcabado}</Text>}
                    </Table.Td>
                    <Table.Td>{l.rotuloOperacao}</Table.Td>
                    <Table.Td><Badge color={COR_SITUACAO[l.situacao] ?? 'gray'} variant="light">{l.rotuloSituacao}</Badge></Table.Td>
                    <Table.Td>{l.clienteAprovou ? <Badge color="teal" variant="light">Sim</Badge> : <Badge color="gray" variant="light">Não</Badge>}</Table.Td>
                    <Table.Td>{l.ops.length > 0 ? l.ops.map((o) => o.numero).join(', ') : '—'}</Table.Td>
                    <Table.Td ta="right">{l.paradoHaDias == null ? '—' : `${l.paradoHaDias} d`}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {lista.totalPages > 1 && (
            <Group justify="center"><Pagination total={lista.totalPages} value={pagina} onChange={setPagina} /></Group>
          )}
        </>
      )}

      <Drawer opened={!!abertoId} onClose={() => setAbertoId(null)} position="right" size="xl"
        title={detalhe ? `Pedido ${detalhe.numero} — ${detalhe.cliente ?? ''}` : 'Pedido'}>
        {carregandoDetalhe || !detalhe ? (
          <Center py="xl"><Loader /></Center>
        ) : (
          <Stack gap="md">
            <Group gap="xs" wrap="wrap">
              <Badge size="lg" color={COR_SITUACAO[detalhe.situacao] ?? 'gray'}>{detalhe.rotuloSituacao}</Badge>
              <Badge variant="light">{detalhe.rotuloOperacao}</Badge>
              {detalhe.siglaAcabado && <Badge variant="light" color="indigo">Sigla {detalhe.siglaAcabado}</Badge>}
              {detalhe.orcamento && (
                <Button size="compact-sm" variant="light" leftSection={<IconExternalLink size={14} />}
                  component="a" href={`/orcamento-grafico/${detalhe.orcamento.id}`} target="_blank" rel="noreferrer">
                  Abrir orçamento{detalhe.orcamento.numero != null ? ` ${detalhe.orcamento.numero}` : ''}
                </Button>
              )}
            </Group>

            <Tabs defaultValue="resumo" keepMounted={false}>
              <Tabs.List mb="md">
                <Tabs.Tab value="resumo">Resumo</Tabs.Tab>
                <Tabs.Tab value="op">Gerar OP</Tabs.Tab>
                <Tabs.Tab value="producao">Orçamento de produção</Tabs.Tab>
                <Tabs.Tab value="pre">Pré-impressão</Tabs.Tab>
                <Tabs.Tab value="ficha">Ficha Master</Tabs.Tab>
                <Tabs.Tab value="materiais">Imagens e envios</Tabs.Tab>
                <Tabs.Tab value="obs">Observações ({detalhe.observacoes.length})</Tabs.Tab>
                <Tabs.Tab value="historico">Histórico</Tabs.Tab>
              </Tabs.List>

              <Tabs.Panel value="resumo">
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                  {([
                    ['Produto', detalhe.produto], ['Quantidade', detalhe.quantidade], ['Tiragens', detalhe.tiragens],
                    ['Valor do orçamento', moeda(detalhe.orcamento?.valor ?? null)],
                    ['Cliente aprovou', detalhe.clienteAprovou ? 'Sim' : 'Não'],
                    ['OP(s)', detalhe.ops.length > 0 ? detalhe.ops.map((o) => `${o.numero} (${o.status})`).join(', ') : '—'],
                  ] as Array<[string, unknown]>).map(([r, v]) => (
                    <div key={r}>
                      <Text size="xs" c="dimmed">{r}</Text>
                      <Text size="sm">{v != null && v !== '' ? String(v) : '—'}</Text>
                    </div>
                  ))}
                </SimpleGrid>
              </Tabs.Panel>

              <Tabs.Panel value="op">
                <ItensOpPedido pedidoId={detalhe.id} onMudou={() => { void carregar(); void abrir(detalhe.id) }} />
              </Tabs.Panel>

              <Tabs.Panel value="producao">
                <ModoProducaoPanel pedidoId={detalhe.id} onMudou={() => { void carregar(); void abrir(detalhe.id) }} />
                <Accordion variant="contained" mt="md">
                  <Accordion.Item value="variacoes">
                    <Accordion.Control>Variações (outra quantidade, outro acabado ou plano, cada uma com a sua OP)</Accordion.Control>
                    <Accordion.Panel>
                      <VariacoesProducaoPanel pedidoId={detalhe.id} onMudou={() => { void carregar(); void abrir(detalhe.id) }} />
                    </Accordion.Panel>
                  </Accordion.Item>
                </Accordion>
              </Tabs.Panel>
              <Tabs.Panel value="pre">
                <PreImpressaoAcompanhamento dados={detalhe.preImpressao} />
              </Tabs.Panel>
              <Tabs.Panel value="ficha">
                <FichaMasterPedidoPanel
                  pedidoId={detalhe.id}
                  setor="PCP"
                  somenteLeitura={!detalhe.podeAlterar}
                  salvarEm={`/pcp/pedidos-andamento/${detalhe.id}/ficha`}
                />
              </Tabs.Panel>

              <Tabs.Panel value="materiais"><MateriaisPedidoPanel pedidoId={detalhe.id} /></Tabs.Panel>

              <Tabs.Panel value="obs">
                <Stack gap="sm">
                  <Textarea placeholder="Escreva uma observação para o pedido" autosize minRows={2} maxLength={1000}
                    value={novaObs} onChange={(e) => setNovaObs(e.currentTarget.value)} />
                  <Group justify="flex-end">
                    <Button loading={salvandoObs} disabled={!novaObs.trim()} onClick={registrarObs}>Registrar observação</Button>
                  </Group>
                  {detalhe.observacoes.length === 0 ? (
                    <Text size="sm" c="dimmed">Nenhuma observação registrada.</Text>
                  ) : detalhe.observacoes.map((o) => (
                    <Paper key={o.id} withBorder p="sm" radius="md">
                      <Group justify="space-between" mb={2}>
                        <Text size="sm" fw={500}>{o.autor || 'Usuário'}</Text>
                        <Text size="xs" c="dimmed">{new Date(o.criadoEm).toLocaleString('pt-BR')}</Text>
                      </Group>
                      <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{o.texto}</Text>
                    </Paper>
                  ))}
                </Stack>
              </Tabs.Panel>

              <Tabs.Panel value="historico">
                {detalhe.eventos.length === 0 ? (
                  <Text size="sm" c="dimmed">Sem eventos registrados.</Text>
                ) : (
                  <Stack gap={6}>
                    {detalhe.eventos.map((e) => (
                      <Group key={e.id} justify="space-between" wrap="nowrap" align="flex-start">
                        <div>
                          <Text size="sm">{e.tipoEvento || 'Evento'}{e.setorOrigem || e.setorDestino ? ` (${e.setorOrigem ?? '—'} → ${e.setorDestino ?? '—'})` : ''}</Text>
                          {e.motivo && <Text size="xs" c="dimmed">{e.motivo}</Text>}
                        </div>
                        <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>{new Date(e.criadoEm).toLocaleString('pt-BR')}</Text>
                      </Group>
                    ))}
                  </Stack>
                )}
              </Tabs.Panel>
            </Tabs>
          </Stack>
        )}
      </Drawer>
    </Stack>
  )
}
