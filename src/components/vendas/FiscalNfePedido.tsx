'use client'

/**
 * NF-e do pedido antes de emitir.
 *  - PainelFiscalPedido: aba do pedido com o que a nota vai conter (itens com CFOP, CST, bases e impostos,
 *    totais) e os produtos sem configuração fiscal, com botão para abrir o cadastro do produto ali mesmo.
 *  - ConferirNfeModal: janela antes de emitir, com abas Resumo, Itens e impostos, Totais, Transporte e
 *    pagamento, Informações, XML e DANFE (pré-visualização sem valor fiscal, sem certificado).
 * Os valores vêm do back (POST /vendas/pre-visualizar), calculados como na emissão: a tela não recalcula.
 */
import { Alert, Badge, Button, Code, Group, Loader, Modal, Paper, ScrollArea, SimpleGrid, Stack, Table, Tabs, Text, Tooltip } from '@mantine/core'
import { IconAlertTriangle, IconCheck, IconChevronDown, IconChevronRight, IconEdit, IconFileInvoice, IconRefresh } from '@tabler/icons-react'
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { api } from '@/lib/api'
import ProdutoModal from '@/app/(interna)/configurador/produtos/ProdutoModal'

export interface PreVisualizacaoNfe {
  montada: boolean
  erro?: string
  numero?: number
  serie?: number
  ambiente?: number
  naturezaOp?: string
  destinatario?: any
  itens?: any[]
  totais?: Record<string, number>
  transporte?: any
  pagamento?: any[]
  cobranca?: any
  informacoesAdicionais?: string | null
  pendencias: Array<{ campo: string; mensagem: string }>
  errosXsd?: string[]
  produtos: Array<{ produtoId: string; codigo: string; nome: string; problemas: Array<{ campo: string; mensagem: string; severidade: 'erro' | 'aviso' }> }>
  podeEmitir?: boolean
  xml?: string | null
}

const moeda = (v: unknown) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const perc = (v: unknown) => (v == null ? '—' : `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`)
const num = (v: unknown) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 4 })

export function usePreVisualizacaoNfe(pedidoId: string, ativo: boolean) {
  const [dados, setDados] = useState<PreVisualizacaoNfe | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.post('/vendas/pre-visualizar', { pedidoVendaId: pedidoId })
      setDados(data)
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível montar a NF-e')
    } finally {
      setCarregando(false)
    }
  }, [pedidoId])
  useEffect(() => { if (ativo) void carregar() }, [ativo, carregar])
  return { dados, carregando, erro, recarregar: carregar }
}

// ─── Pendências dos produtos ──────────────────────────────────────────────────────

function PendenciasProdutos({ dados, onEditar }: { dados: PreVisualizacaoNfe; onEditar: (produtoId: string) => void }) {
  const comProblema = dados.produtos.filter((p) => p.problemas.length > 0)
  const gerais = [...(dados.pendencias ?? []), ...(dados.errosXsd ?? []).map((m) => ({ campo: 'xml', mensagem: m }))]
  if (!comProblema.length && !gerais.length) {
    return (
      <Alert color="green" variant="light" icon={<IconCheck size={16} />}>
        Cadastro pronto para emitir: produtos, cliente e dados da nota sem pendências.
      </Alert>
    )
  }
  return (
    <Stack gap="xs">
      {comProblema.map((p) => {
        const temErro = p.problemas.some((x) => x.severidade === 'erro')
        return (
          <Alert key={p.produtoId} color={temErro ? 'red' : 'yellow'} variant="light" icon={<IconAlertTriangle size={16} />}
            title={`${p.codigo} · ${p.nome}`}>
            <Group justify="space-between" align="flex-start" wrap="nowrap">
              <Stack gap={2}>
                {p.problemas.map((x, i) => <Text key={i} size="sm">• {x.mensagem}</Text>)}
              </Stack>
              <Button size="xs" variant="light" leftSection={<IconEdit size={14} />} onClick={() => onEditar(p.produtoId)}>
                Configurar produto
              </Button>
            </Group>
          </Alert>
        )
      })}
      {gerais.length > 0 && (
        <Alert color="red" variant="light" icon={<IconAlertTriangle size={16} />} title="Corrigir antes de emitir">
          <Stack gap={2}>{gerais.map((g, i) => <Text key={i} size="sm">• {g.mensagem}</Text>)}</Stack>
        </Alert>
      )}
    </Stack>
  )
}

// ─── Tabelas ─────────────────────────────────────────────────────────────────────

const ORIGEM: Record<number, string> = {
  0: '0 - Nacional', 1: '1 - Estrangeira (importação direta)', 2: '2 - Estrangeira (mercado interno)',
  3: '3 - Nacional, importação > 40%', 4: '4 - Nacional (processo produtivo básico)', 5: '5 - Nacional, importação ≤ 40%',
  6: '6 - Estrangeira sem similar (importação direta)', 7: '7 - Estrangeira sem similar (mercado interno)', 8: '8 - Nacional, importação > 70%',
}

/** Linha "rótulo: valor" dos quadros de tributo. */
function Campo({ rotulo, valor, forte }: { rotulo: string; valor: ReactNode; forte?: boolean }) {
  return (
    <Group justify="space-between" gap="xs" wrap="nowrap">
      <Text size="xs" c="dimmed">{rotulo}</Text>
      <Text size="xs" fw={forte ? 700 : 500} ta="right">{valor}</Text>
    </Group>
  )
}

function QuadroTributo({ titulo, cor, cst, children }: { titulo: string; cor: string; cst?: string | null; children: ReactNode }) {
  return (
    <Paper withBorder p="xs" radius="sm" style={{ borderTop: `3px solid var(--mantine-color-${cor}-6)` }}>
      <Group justify="space-between" mb={4}>
        <Text size="xs" fw={700}>{titulo}</Text>
        {cst && <Badge size="xs" variant="light" color={cor}>CST {cst}</Badge>}
      </Group>
      <Stack gap={2}>{children}</Stack>
    </Paper>
  )
}

function DetalheItem({ i }: { i: any }) {
  const icms = i.icms ?? {}
  const st = Number(icms.valorST || 0) > 0
  const difal = i.icmsUfDest && Number(i.icmsUfDest.vICMSUFDest || 0) + Number(i.icmsUfDest.vFCPUFDest || 0) > 0
  const ibs = i.ibsCbs ? Number(i.ibsCbs?.vIBS ?? i.ibsCbs?.valorIbs ?? 0) : 0
  const cbs = i.ibsCbs ? Number(i.ibsCbs?.vCBS ?? i.ibsCbs?.valorCbs ?? 0) : 0
  return (
    <Stack gap="xs" p="xs">
      <Group gap="lg">
        <Text size="xs"><Text span c="dimmed">Origem: </Text>{ORIGEM[Number(i.origem ?? 0)] ?? i.origem}</Text>
        {i.cest && <Text size="xs"><Text span c="dimmed">CEST: </Text>{i.cest}</Text>}
        <Text size="xs"><Text span c="dimmed">Valor unitário: </Text>{moeda(i.valorUnitario)}</Text>
        {Number(i.valorFrete) > 0 && <Text size="xs"><Text span c="dimmed">Frete: </Text>{moeda(i.valorFrete)}</Text>}
        {Number(i.valorDesconto) > 0 && <Text size="xs"><Text span c="dimmed">Desconto: </Text>{moeda(i.valorDesconto)}</Text>}
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="xs">
        <QuadroTributo titulo="ICMS" cor="blue" cst={icms.csosn || icms.cst}>
          <Campo rotulo="Base de cálculo" valor={moeda(icms.baseCalculo)} />
          {Number(icms.percentualReducao) > 0 && <Campo rotulo="Redução da base" valor={perc(icms.percentualReducao)} />}
          <Campo rotulo="Alíquota" valor={perc(icms.aliquota)} />
          <Campo rotulo="Valor" valor={moeda(icms.valor)} forte />
          {Number(icms.fcpValor) > 0 && <Campo rotulo={`FCP (${perc(icms.fcpAliquota)})`} valor={moeda(icms.fcpValor)} />}
          {st && (
            <>
              <Campo rotulo="Base ST" valor={moeda(icms.baseCalcST)} />
              <Campo rotulo={`ICMS-ST (${perc(icms.aliquotaST)})`} valor={moeda(icms.valorST)} forte />
            </>
          )}
          {difal && (
            <>
              <Campo rotulo="DIFAL UF destino" valor={moeda(i.icmsUfDest.vICMSUFDest)} />
              <Campo rotulo="FCP UF destino" valor={moeda(i.icmsUfDest.vFCPUFDest)} />
            </>
          )}
        </QuadroTributo>
        <QuadroTributo titulo="IPI" cor="grape" cst={i.ipi?.cst}>
          {i.ipi ? (
            <>
              {i.ipi.cEnq && <Campo rotulo="Enquadramento" valor={i.ipi.cEnq} />}
              <Campo rotulo="Base de cálculo" valor={moeda(i.ipi.baseCalculo)} />
              <Campo rotulo="Alíquota" valor={perc(i.ipi.aliquota)} />
              <Campo rotulo="Valor" valor={moeda(i.ipi.valor)} forte />
            </>
          ) : <Text size="xs" c="dimmed">Sem IPI</Text>}
        </QuadroTributo>
        <QuadroTributo titulo="PIS" cor="teal" cst={i.pis?.cst}>
          <Campo rotulo="Base de cálculo" valor={moeda(i.pis?.baseCalculo)} />
          <Campo rotulo="Alíquota" valor={perc(i.pis?.aliquota)} />
          <Campo rotulo="Valor" valor={moeda(i.pis?.valor)} forte />
        </QuadroTributo>
        <QuadroTributo titulo="COFINS" cor="cyan" cst={i.cofins?.cst}>
          <Campo rotulo="Base de cálculo" valor={moeda(i.cofins?.baseCalculo)} />
          <Campo rotulo="Alíquota" valor={perc(i.cofins?.aliquota)} />
          <Campo rotulo="Valor" valor={moeda(i.cofins?.valor)} forte />
        </QuadroTributo>
      </SimpleGrid>
      {(i.ibsCbs || i.cstIbsCbs) && (
        <Paper withBorder p="xs" radius="sm" style={{ borderTop: '3px solid var(--mantine-color-orange-6)' }}>
          <Group gap="lg">
            <Text size="xs" fw={700}>IBS/CBS</Text>
            {i.cstIbsCbs && <Badge size="xs" variant="light" color="orange">CST {i.cstIbsCbs}</Badge>}
            {i.cClassTrib && <Text size="xs"><Text span c="dimmed">cClassTrib: </Text>{i.cClassTrib}</Text>}
            <Text size="xs"><Text span c="dimmed">IBS: </Text>{moeda(ibs)}</Text>
            <Text size="xs"><Text span c="dimmed">CBS: </Text>{moeda(cbs)}</Text>
          </Group>
        </Paper>
      )}
      <Text size="xs" c="dimmed">Tributos aproximados (Lei 12.741): {moeda(i.vTotTrib)}</Text>
    </Stack>
  )
}

function TabelaItensImpostos({ itens }: { itens: any[] }) {
  const [aberto, setAberto] = useState<Record<number, boolean>>(() => (itens.length === 1 ? { [itens[0].nItem]: true } : {}))
  const soma = (fn: (i: any) => number) => itens.reduce((t, i) => t + Number(fn(i) || 0), 0)
  const tot = {
    valor: soma((i) => i.valorTotal),
    icms: soma((i) => Number(i.icms?.valor || 0) + Number(i.icms?.fcpValor || 0)),
    st: soma((i) => i.icms?.valorST),
    ipi: soma((i) => i.ipi?.valor),
    pisCofins: soma((i) => Number(i.pis?.valor || 0) + Number(i.cofins?.valor || 0)),
    aprox: soma((i) => i.vTotTrib),
  }
  const todosAbertos = itens.every((i) => aberto[i.nItem])
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">{itens.length} {itens.length === 1 ? 'item' : 'itens'} · clique no item para ver o cálculo de cada tributo</Text>
        <Button size="xs" variant="subtle" onClick={() => setAberto(todosAbertos ? {} : Object.fromEntries(itens.map((i) => [i.nItem, true])))}>
          {todosAbertos ? 'Recolher todos' : 'Expandir todos'}
        </Button>
      </Group>
      <ScrollArea type="auto">
        <Table withTableBorder highlightOnHover verticalSpacing={6} fz="xs" style={{ minWidth: 980 }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={28} />
              <Table.Th>#</Table.Th>
              <Table.Th>Produto</Table.Th>
              <Table.Th>NCM</Table.Th>
              <Table.Th>CFOP</Table.Th>
              <Table.Th ta="right">Qtd</Table.Th>
              <Table.Th ta="right">Valor</Table.Th>
              <Table.Th ta="right">ICMS</Table.Th>
              <Table.Th ta="right">ICMS-ST</Table.Th>
              <Table.Th ta="right">IPI</Table.Th>
              <Table.Th ta="right">PIS + COFINS</Table.Th>
              <Table.Th ta="right">Aprox.</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {itens.map((i) => {
              const ab = !!aberto[i.nItem]
              return (
                <Fragment key={i.nItem}>
                  <Table.Tr style={{ cursor: 'pointer' }} onClick={() => setAberto((a) => ({ ...a, [i.nItem]: !ab }))}>
                    <Table.Td>{ab ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}</Table.Td>
                    <Table.Td>{i.nItem}</Table.Td>
                    <Table.Td>
                      <Text size="xs" fw={600}>{i.codigo}</Text>
                      <Text size="xs" c="dimmed" lineClamp={1}>{i.descricao}</Text>
                    </Table.Td>
                    <Table.Td>{i.ncm}</Table.Td>
                    <Table.Td><Badge size="sm" variant="light">{i.cfop}</Badge></Table.Td>
                    <Table.Td ta="right">{num(i.quantidade)} {i.unidade}</Table.Td>
                    <Table.Td ta="right" fw={600}>{moeda(i.valorTotal)}</Table.Td>
                    <Table.Td ta="right">
                      <Text size="xs">{moeda(Number(i.icms?.valor || 0) + Number(i.icms?.fcpValor || 0))}</Text>
                      <Text size="10px" c="dimmed">CST {i.icms?.csosn || i.icms?.cst || '—'} · {perc(i.icms?.aliquota)}</Text>
                    </Table.Td>
                    <Table.Td ta="right">{Number(i.icms?.valorST || 0) > 0 ? moeda(i.icms?.valorST) : '—'}</Table.Td>
                    <Table.Td ta="right">
                      <Text size="xs">{moeda(i.ipi?.valor)}</Text>
                      <Text size="10px" c="dimmed">{i.ipi ? `CST ${i.ipi.cst} · ${perc(i.ipi.aliquota)}` : 'sem IPI'}</Text>
                    </Table.Td>
                    <Table.Td ta="right">{moeda(Number(i.pis?.valor || 0) + Number(i.cofins?.valor || 0))}</Table.Td>
                    <Table.Td ta="right">{moeda(i.vTotTrib)}</Table.Td>
                  </Table.Tr>
                  {ab && (
                    <Table.Tr>
                      <Table.Td colSpan={12} style={{ background: 'var(--mantine-color-default-hover)' }}>
                        <DetalheItem i={i} />
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Fragment>
              )
            })}
          </Table.Tbody>
          <Table.Tfoot>
            <Table.Tr style={{ fontWeight: 700 }}>
              <Table.Td colSpan={6}>Total</Table.Td>
              <Table.Td ta="right">{moeda(tot.valor)}</Table.Td>
              <Table.Td ta="right">{moeda(tot.icms)}</Table.Td>
              <Table.Td ta="right">{tot.st > 0 ? moeda(tot.st) : '—'}</Table.Td>
              <Table.Td ta="right">{moeda(tot.ipi)}</Table.Td>
              <Table.Td ta="right">{moeda(tot.pisCofins)}</Table.Td>
              <Table.Td ta="right">{moeda(tot.aprox)}</Table.Td>
            </Table.Tr>
          </Table.Tfoot>
        </Table>
      </ScrollArea>
    </Stack>
  )
}

const ROTULOS_TOTAIS: Array<[string, string]> = [
  ['vProd', 'Valor dos produtos'], ['vFrete', 'Frete'], ['vSeg', 'Seguro'], ['vDesc', 'Desconto'], ['vOutro', 'Outras despesas'],
  ['vBC', 'Base do ICMS'], ['vICMS', 'ICMS'], ['vFCP', 'FCP'], ['vBCST', 'Base do ICMS-ST'], ['vST', 'ICMS-ST'],
  ['vICMSUFDest', 'DIFAL (UF destino)'], ['vFCPUFDest', 'FCP (UF destino)'], ['vIPI', 'IPI'], ['vPIS', 'PIS'], ['vCOFINS', 'COFINS'],
  ['vTotTrib', 'Valor aproximado dos tributos'], ['vNF', 'Valor total da nota'],
]

function Totais({ totais }: { totais: Record<string, number> }) {
  return (
    <SimpleGrid cols={{ base: 2, md: 4 }} spacing="xs">
      {ROTULOS_TOTAIS.map(([k, rotulo]) => (
        <Paper key={k} withBorder p="xs" radius="sm">
          <Text size="xs" c="dimmed">{rotulo}</Text>
          <Text size="sm" fw={k === 'vNF' ? 700 : 500}>{moeda(totais[k])}</Text>
        </Paper>
      ))}
    </SimpleGrid>
  )
}

// ─── Painel (aba do pedido) ──────────────────────────────────────────────────────

export function PainelFiscalPedido({ pedidoId, ativo }: { pedidoId: string; ativo: boolean }) {
  const { dados, carregando, erro, recarregar } = usePreVisualizacaoNfe(pedidoId, ativo)
  const [produtoEditar, setProdutoEditar] = useState<string | null>(null)

  if (erro) return <Alert color="red" variant="light">{erro}</Alert>
  if (!dados) return <Group gap="xs" py="md"><Loader size="sm" /><Text size="sm" c="dimmed">Montando a NF-e…</Text></Group>

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          {dados.montada
            ? `Prévia da NF-e ${dados.numero ?? ''} · série ${dados.serie ?? ''} · ${dados.naturezaOp ?? ''}${dados.ambiente === 2 ? ' · homologação' : ''}`
            : 'A NF-e ainda não pode ser montada.'}
        </Text>
        <Button size="xs" variant="default" leftSection={<IconRefresh size={14} />} onClick={recarregar} loading={carregando}>Recalcular</Button>
      </Group>
      <PendenciasProdutos dados={dados} onEditar={setProdutoEditar} />
      {dados.montada && dados.itens && <TabelaItensImpostos itens={dados.itens} />}
      {dados.montada && dados.totais && <Totais totais={dados.totais} />}
      <ProdutoModal
        opened={!!produtoEditar}
        editData={produtoEditar ? { id: produtoEditar, codigo: dados?.produtos.find((p) => p.produtoId === produtoEditar)?.codigo } : null}
        onClose={() => { setProdutoEditar(null); void recarregar() }}
      />
    </Stack>
  )
}

// ─── Janela de conferência antes de emitir ───────────────────────────────────────

export function ConferirNfeModal({
  pedidoId, opened, onClose, onEmitir, emitindo,
}: { pedidoId: string; opened: boolean; onClose: () => void; onEmitir: () => void; emitindo?: boolean }) {
  const { dados, carregando, erro, recarregar } = usePreVisualizacaoNfe(pedidoId, opened)
  const [produtoEditar, setProdutoEditar] = useState<string | null>(null)
  const [danfeUrl, setDanfeUrl] = useState<string | null>(null)
  const [carregandoDanfe, setCarregandoDanfe] = useState(false)
  const [erroDanfe, setErroDanfe] = useState<string | null>(null)

  useEffect(() => {
    if (!opened) {
      if (danfeUrl) URL.revokeObjectURL(danfeUrl)
      setDanfeUrl(null)
      setErroDanfe(null)
    }
  }, [opened])

  async function carregarDanfe() {
    setCarregandoDanfe(true)
    setErroDanfe(null)
    try {
      const { data } = await api.post('/vendas/pre-visualizar/danfe', { pedidoVendaId: pedidoId }, { responseType: 'blob' })
      if (danfeUrl) URL.revokeObjectURL(danfeUrl)
      setDanfeUrl(URL.createObjectURL(new Blob([data], { type: 'application/pdf' })))
    } catch (e: any) {
      let msg = 'Não foi possível gerar a DANFE de pré-visualização'
      try { msg = JSON.parse(await (e?.response?.data as Blob).text()).message || msg } catch { /* corpo não é JSON */ }
      setErroDanfe(msg)
    } finally {
      setCarregandoDanfe(false)
    }
  }

  const d = dados
  return (
    <Modal opened={opened} onClose={onClose} title="Conferir NF-e antes de emitir" size={1300} yOffset="2vh" closeOnClickOutside={false}>
      {erro && <Alert color="red" variant="light" mb="sm">{erro}</Alert>}
      {!d ? (
        <Group gap="xs" py="xl" justify="center"><Loader size="sm" /><Text size="sm" c="dimmed">Montando a NF-e…</Text></Group>
      ) : (
        <Tabs defaultValue="resumo" onChange={(v) => { if (v === 'danfe' && !danfeUrl && !carregandoDanfe) void carregarDanfe() }}>
          <Tabs.List mb="sm">
            <Tabs.Tab value="resumo">Resumo</Tabs.Tab>
            <Tabs.Tab value="itens" disabled={!d.montada}>Itens e impostos</Tabs.Tab>
            <Tabs.Tab value="totais" disabled={!d.montada}>Totais</Tabs.Tab>
            <Tabs.Tab value="transporte" disabled={!d.montada}>Transporte e pagamento</Tabs.Tab>
            <Tabs.Tab value="info" disabled={!d.montada}>Informações</Tabs.Tab>
            <Tabs.Tab value="xml" disabled={!d.xml}>XML</Tabs.Tab>
            <Tabs.Tab value="danfe" disabled={!d.montada}>DANFE</Tabs.Tab>
          </Tabs.List>
          <ScrollArea h="calc(100vh - 210px)" offsetScrollbars>
            <Tabs.Panel value="resumo">
              <Stack gap="md">
                <PendenciasProdutos dados={d} onEditar={setProdutoEditar} />
                {d.montada && (
                  <SimpleGrid cols={{ base: 1, md: 2 }}>
                    <Paper withBorder p="sm" radius="md">
                      <Text size="xs" fw={600} c="dimmed" tt="uppercase" mb={6}>Nota</Text>
                      <Text size="sm">Número {d.numero} · Série {d.serie} {d.ambiente === 2 && <Badge size="xs" color="yellow" ml={4}>homologação</Badge>}</Text>
                      <Text size="sm">Natureza: {d.naturezaOp}</Text>
                      <Text size="sm" fw={600}>Valor total: {moeda(d.totais?.vNF)}</Text>
                    </Paper>
                    <Paper withBorder p="sm" radius="md">
                      <Text size="xs" fw={600} c="dimmed" tt="uppercase" mb={6}>Destinatário</Text>
                      <Text size="sm" fw={500}>{d.destinatario?.razaoSocial}</Text>
                      <Text size="sm">{d.destinatario?.cpfCnpj} · IE {d.destinatario?.ie || '—'} · {d.destinatario?.uf}</Text>
                      <Text size="xs" c="dimmed">
                        {[d.destinatario?.endereco?.logradouro, d.destinatario?.endereco?.numero, d.destinatario?.endereco?.bairro,
                          d.destinatario?.endereco?.municipio, d.destinatario?.endereco?.cep].filter(Boolean).join(', ')}
                        {d.destinatario?.endereco?.codigoMunicipio ? ` · IBGE ${d.destinatario.endereco.codigoMunicipio}` : ' · sem código IBGE'}
                      </Text>
                    </Paper>
                  </SimpleGrid>
                )}
              </Stack>
            </Tabs.Panel>
            <Tabs.Panel value="itens">{d.itens && <TabelaItensImpostos itens={d.itens} />}</Tabs.Panel>
            <Tabs.Panel value="totais">{d.totais && <Totais totais={d.totais} />}</Tabs.Panel>
            <Tabs.Panel value="transporte">
              <SimpleGrid cols={{ base: 1, md: 2 }}>
                <Paper withBorder p="sm" radius="md">
                  <Text size="xs" fw={600} c="dimmed" tt="uppercase" mb={6}>Transporte</Text>
                  <Text size="sm">Modalidade do frete: {d.transporte?.modalidadeFrete ?? '—'}</Text>
                  <Text size="sm">Transportadora: {d.transporte?.transportadoraRazao || '—'} {d.transporte?.transportadoraCnpj ? `(${d.transporte.transportadoraCnpj})` : ''}</Text>
                  {(d.transporte?.volumes ?? []).map((v: any, i: number) => (
                    <Text key={i} size="sm">Volumes: {v.quantidade ?? '—'} {v.especie ?? ''} · peso líq. {num(v.pesoLiquido)} · bruto {num(v.pesoBruto)}</Text>
                  ))}
                </Paper>
                <Paper withBorder p="sm" radius="md">
                  <Text size="xs" fw={600} c="dimmed" tt="uppercase" mb={6}>Pagamento e duplicatas</Text>
                  {(d.pagamento ?? []).map((p: any, i: number) => <Text key={i} size="sm">Forma {p.formaPagamento}: {moeda(p.valor)}</Text>)}
                  {(d.cobranca?.duplicatas ?? []).map((dup: any, i: number) => (
                    <Text key={i} size="sm">Duplicata {dup.numero}: {moeda(dup.valor)} · vence {dup.vencimento ? new Date(dup.vencimento).toLocaleDateString('pt-BR') : '—'}</Text>
                  ))}
                </Paper>
              </SimpleGrid>
            </Tabs.Panel>
            <Tabs.Panel value="info">
              <Paper withBorder p="sm" radius="md"><Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{d.informacoesAdicionais || 'Sem informações complementares.'}</Text></Paper>
            </Tabs.Panel>
            <Tabs.Panel value="xml">
              <Code block style={{ whiteSpace: 'pre-wrap', fontSize: 11 }}>{(d.xml ?? '').replace(/></g, '>\n<')}</Code>
            </Tabs.Panel>
            <Tabs.Panel value="danfe">
              {erroDanfe && <Alert color="red" variant="light" mb="sm">{erroDanfe}</Alert>}
              {carregandoDanfe && <Group gap="xs"><Loader size="sm" /><Text size="sm" c="dimmed">Gerando a DANFE…</Text></Group>}
              {danfeUrl && <iframe src={`${danfeUrl}#view=Fit`} title="DANFE de pré-visualização" style={{ width: '100%', height: 'calc(100vh - 225px)', border: 0 }} />}
            </Tabs.Panel>
          </ScrollArea>
        </Tabs>
      )}
      <Group justify="space-between" mt="md">
        <Button variant="default" leftSection={<IconRefresh size={14} />} onClick={() => { void recarregar(); if (danfeUrl) void carregarDanfe() }} loading={carregando}>Recalcular</Button>
        <Group gap="xs">
          <Button variant="default" onClick={onClose}>Voltar</Button>
          <Tooltip label="Corrija as pendências para emitir" disabled={!!d?.podeEmitir}>
            <Button color="green" leftSection={<IconFileInvoice size={16} />} onClick={onEmitir} loading={emitindo} disabled={!d?.podeEmitir}>
              Emitir NF-e
            </Button>
          </Tooltip>
        </Group>
      </Group>
      <ProdutoModal
        opened={!!produtoEditar}
        editData={produtoEditar ? { id: produtoEditar, codigo: dados?.produtos.find((p) => p.produtoId === produtoEditar)?.codigo } : null}
        onClose={() => { setProdutoEditar(null); void recarregar() }}
      />
    </Modal>
  )
}
