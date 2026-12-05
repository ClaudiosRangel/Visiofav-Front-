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
import { IconAlertTriangle, IconCheck, IconEdit, IconFileInvoice, IconRefresh } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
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

function TabelaItensImpostos({ itens }: { itens: any[] }) {
  return (
    <ScrollArea type="auto">
      <Table striped withTableBorder verticalSpacing={4} fz="xs" style={{ minWidth: 1250 }}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>#</Table.Th><Table.Th>Código</Table.Th><Table.Th>Descrição</Table.Th><Table.Th>NCM</Table.Th><Table.Th>CFOP</Table.Th>
            <Table.Th>Un</Table.Th><Table.Th ta="right">Qtd</Table.Th><Table.Th ta="right">Valor</Table.Th>
            <Table.Th>CST ICMS</Table.Th><Table.Th ta="right">Base ICMS</Table.Th><Table.Th ta="right">% ICMS</Table.Th><Table.Th ta="right">ICMS</Table.Th>
            <Table.Th ta="right">FCP</Table.Th><Table.Th ta="right">ICMS-ST</Table.Th>
            <Table.Th>CST IPI</Table.Th><Table.Th ta="right">% IPI</Table.Th><Table.Th ta="right">IPI</Table.Th>
            <Table.Th>CST PIS</Table.Th><Table.Th ta="right">PIS</Table.Th><Table.Th>CST COF</Table.Th><Table.Th ta="right">COFINS</Table.Th>
            <Table.Th ta="right">IBS/CBS</Table.Th><Table.Th ta="right">Aprox.</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {itens.map((i) => (
            <Table.Tr key={i.nItem}>
              <Table.Td>{i.nItem}</Table.Td>
              <Table.Td>{i.codigo}</Table.Td>
              <Table.Td><Text size="xs" lineClamp={2}>{i.descricao}</Text></Table.Td>
              <Table.Td>{i.ncm}</Table.Td>
              <Table.Td>{i.cfop}</Table.Td>
              <Table.Td>{i.unidade}</Table.Td>
              <Table.Td ta="right">{num(i.quantidade)}</Table.Td>
              <Table.Td ta="right">{moeda(i.valorTotal)}</Table.Td>
              <Table.Td>{i.icms?.csosn || i.icms?.cst || '—'}</Table.Td>
              <Table.Td ta="right">{moeda(i.icms?.baseCalculo)}</Table.Td>
              <Table.Td ta="right">{perc(i.icms?.aliquota)}</Table.Td>
              <Table.Td ta="right">{moeda(i.icms?.valor)}</Table.Td>
              <Table.Td ta="right">{moeda(i.icms?.fcpValor)}</Table.Td>
              <Table.Td ta="right">{moeda(i.icms?.valorST)}</Table.Td>
              <Table.Td>{i.ipi?.cst || '—'}</Table.Td>
              <Table.Td ta="right">{perc(i.ipi?.aliquota)}</Table.Td>
              <Table.Td ta="right">{moeda(i.ipi?.valor)}</Table.Td>
              <Table.Td>{i.pis?.cst || '—'}</Table.Td>
              <Table.Td ta="right">{moeda(i.pis?.valor)}</Table.Td>
              <Table.Td>{i.cofins?.cst || '—'}</Table.Td>
              <Table.Td ta="right">{moeda(i.cofins?.valor)}</Table.Td>
              <Table.Td ta="right">{i.ibsCbs ? moeda(Number(i.ibsCbs?.vIBS ?? i.ibsCbs?.valorIbs ?? 0) + Number(i.ibsCbs?.vCBS ?? i.ibsCbs?.valorCbs ?? 0)) : '—'}</Table.Td>
              <Table.Td ta="right">{moeda(i.vTotTrib)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </ScrollArea>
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
    <Modal opened={opened} onClose={onClose} title="Conferir NF-e antes de emitir" size={1300} centered closeOnClickOutside={false}>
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
          <ScrollArea h={540} offsetScrollbars>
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
              {danfeUrl && <iframe src={danfeUrl} title="DANFE de pré-visualização" style={{ width: '100%', height: 520, border: 0 }} />}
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
