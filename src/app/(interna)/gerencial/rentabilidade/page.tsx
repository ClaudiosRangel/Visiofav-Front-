'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Anchor, Badge, Group, Pagination, SegmentedControl, SimpleGrid, Stack, Table, Tabs, Text, TextInput, Tooltip as MTooltip } from '@mantine/core'
import { IconSearch } from '@tabler/icons-react'
import {
  Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts'
import {
  baixarCsv, tt, brl, brlCurto, Carregando, CartaoIndicador, CartaoSecao, dataBr, ErroCarga, GerencialCabecalho, num, perc,
  SemAcesso, useAcessoTela, useDadosGerencial, usePeriodoGerencial, Vazio,
} from '../_componentes/gerencial-ui'

interface Calculo {
  id: string; numero: number; data: string; cliente: string; produto: string; linha: string; vendedor: string
  situacao: 'APROVADO' | 'RECUSADO' | 'VENCIDO'
  valor: number; custo: number; lucroBruto: number
  margemBrutaPerc: number | null; margemRealPerc: number | null; cmPerc: number | null
  abaixoDaMargemMinima: boolean; motivoRecusa: string | null
}
interface Grupo { chave: string; rotulo: string; quantidade: number; valor: number; custo: number; lucroBruto: number; margemBrutaPerc: number | null }
interface Rentabilidade {
  resumo: {
    valorAprovado: number; custoAprovado: number; lucroBrutoAprovado: number; margemBrutaAprovadaPerc: number | null
    margemRealMediaPerc: number | null; cmMediaPerc: number | null; lucroPotencialPerdido: number; valorRecusado: number
    abaixoDaMargemMinima: number; margemMinimaPerc: number | null
  }
  calculos: Calculo[]
  totalCalculos: number
  porProduto: Grupo[]
  porCliente: Grupo[]
  porLinha: Grupo[]
}

const COR_SITUACAO: Record<Calculo['situacao'], string> = { APROVADO: 'teal', RECUSADO: 'red', VENCIDO: 'gray' }
const ROTULO_SITUACAO: Record<Calculo['situacao'], string> = { APROVADO: 'Aprovado', RECUSADO: 'Recusado', VENCIDO: 'Vencido' }
const POR_PAGINA = 25

function GraficoGrupos({ grupos }: { grupos: Grupo[] }) {
  if (grupos.length === 0) return <Vazio texto="Nenhum orçamento aprovado no período." />
  const dados = grupos.slice(0, 12)
  return (
    <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
      <ResponsiveContainer width="100%" height={Math.max(220, dados.length * 30)}>
        <BarChart data={dados} layout="vertical" margin={{ left: 10, right: 20 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.4} horizontal={false} />
          <XAxis type="number" fontSize={11} tickFormatter={(v) => brlCurto(Number(v))} />
          <YAxis type="category" dataKey="rotulo" width={140} fontSize={11} />
          <Tooltip formatter={tt((v) => brl(v))} />
          <Bar dataKey="lucroBruto" name="Lucro bruto" radius={[0, 4, 4, 0]}>
            {dados.map((g, i) => <Cell key={i} fill={(g.margemBrutaPerc ?? 0) < 0 ? '#DC2626' : '#0D9488'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <Table striped verticalSpacing={5}>
        <Table.Thead><Table.Tr><Table.Th>Item</Table.Th><Table.Th ta="right">Qtd</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th ta="right">Lucro bruto</Table.Th><Table.Th ta="right">Margem</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {grupos.map((g) => (
            <Table.Tr key={g.chave}>
              <Table.Td><Text size="sm" lineClamp={1}>{g.rotulo}</Text></Table.Td>
              <Table.Td ta="right">{num(g.quantidade)}</Table.Td>
              <Table.Td ta="right">{brl(g.valor)}</Table.Td>
              <Table.Td ta="right" c={g.lucroBruto < 0 ? 'red' : undefined}>{brl(g.lucroBruto)}</Table.Td>
              <Table.Td ta="right">{perc(g.margemBrutaPerc)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </SimpleGrid>
  )
}

export default function GerencialRentabilidadePage() {
  useEffect(() => { document.title = 'Vizor - Gerencial - Rentabilidade' }, [])
  const acesso = useAcessoTela('rentabilidade')
  const periodoCtl = usePeriodoGerencial()
  const { dados, carregando, erro, recarregar } = useDadosGerencial<Rentabilidade>('/gerencial/rentabilidade', periodoCtl.periodo, acesso.estado === 'liberado')
  const [filtro, setFiltro] = useState<'TODOS' | 'APROVADO' | 'RECUSADO' | 'ABAIXO'>('TODOS')
  const [busca, setBusca] = useState('')
  const [pagina, setPagina] = useState(1)

  const lista = useMemo(() => {
    if (!dados) return []
    const termo = busca.trim().toLowerCase()
    return dados.calculos.filter((c) => {
      if (filtro === 'APROVADO' && c.situacao !== 'APROVADO') return false
      if (filtro === 'RECUSADO' && c.situacao === 'APROVADO') return false
      if (filtro === 'ABAIXO' && !c.abaixoDaMargemMinima) return false
      if (!termo) return true
      return [c.cliente, c.produto, c.linha, c.vendedor, String(c.numero)].some((t) => t.toLowerCase().includes(termo))
    })
  }, [dados, filtro, busca])

  useEffect(() => { setPagina(1) }, [filtro, busca, dados])

  if (acesso.estado === 'carregando') return <Carregando />
  if (acesso.estado === 'negado') return <SemAcesso />

  function exportar() {
    if (!dados) return
    baixarCsv(
      `gerencial-rentabilidade-${periodoCtl.periodo.inicio}`,
      ['Nº', 'Data', 'Cliente', 'Produto', 'Linha', 'Vendedor', 'Situação', 'Valor', 'Custo', 'Lucro bruto', 'Margem bruta %', 'Margem real %', 'CM %', 'Abaixo da mínima', 'Motivo recusa'],
      lista.map((c) => [c.numero, c.data, c.cliente, c.produto, c.linha, c.vendedor, ROTULO_SITUACAO[c.situacao], c.valor, c.custo, c.lucroBruto, c.margemBrutaPerc ?? '', c.margemRealPerc ?? '', c.cmPerc ?? '', c.abaixoDaMargemMinima ? 'Sim' : 'Não', c.motivoRecusa ?? '']),
    )
  }

  const r = dados?.resumo
  const dispersao = (dados?.calculos ?? [])
    .filter((c) => c.margemBrutaPerc != null && c.valor > 0)
    .map((c) => ({ x: c.valor, y: c.margemBrutaPerc as number, z: 1, numero: c.numero, cliente: c.cliente, situacao: c.situacao }))
  const pagina_ = lista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)

  return (
    <Stack gap="md">
      <GerencialCabecalho
        titulo="Rentabilidade"
        subtitulo="Lucro de cada cálculo aceito e recusado, e quem gera ou consome margem."
        periodoCtl={periodoCtl}
        tela="rentabilidade"
        aoExportarCsv={dados ? exportar : undefined}
      />

      {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} aoTentar={recarregar} /> : dados && r ? (
        <>
          <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 6 }} spacing="md">
            <CartaoIndicador rotulo="Valor aprovado" valor={brlCurto(r.valorAprovado)} detalhe={`Custo: ${brlCurto(r.custoAprovado)}`} icone={<span />} />
            <CartaoIndicador rotulo="Lucro bruto aprovado" valor={brlCurto(r.lucroBrutoAprovado)} semaforo={r.lucroBrutoAprovado >= 0 ? 'verde' : 'vermelho'} icone={<span />} />
            <CartaoIndicador
              rotulo="Margem bruta"
              valor={perc(r.margemBrutaAprovadaPerc)}
              semaforo={r.margemMinimaPerc == null || r.margemBrutaAprovadaPerc == null ? 'neutro' : r.margemBrutaAprovadaPerc >= r.margemMinimaPerc ? 'verde' : 'vermelho'}
              meta={r.margemMinimaPerc == null ? null : perc(r.margemMinimaPerc)}
              detalhe={`Margem do motor (média): ${perc(r.margemRealMediaPerc)}`}
            />
            <CartaoIndicador rotulo="CM média" valor={perc(r.cmMediaPerc)} detalhe="Contribuição marginal ponderada" icone={<span />} />
            <CartaoIndicador rotulo="Lucro que deixamos de ganhar" valor={brlCurto(r.lucroPotencialPerdido)} semaforo={r.lucroPotencialPerdido > 0 ? 'ambar' : 'neutro'} detalhe={`Em ${brlCurto(r.valorRecusado)} recusados`} icone={<span />} />
            <CartaoIndicador
              rotulo="Aprovados abaixo da margem"
              valor={r.margemMinimaPerc == null ? '—' : num(r.abaixoDaMargemMinima)}
              semaforo={r.margemMinimaPerc == null ? 'neutro' : r.abaixoDaMargemMinima > 0 ? 'vermelho' : 'verde'}
              detalhe={r.margemMinimaPerc == null ? 'Cadastre a margem mínima em Metas' : `Mínima de ${perc(r.margemMinimaPerc)}`}
              icone={<span />}
            />
          </SimpleGrid>

          <CartaoSecao titulo="Valor × margem de cada cálculo" descricao="Cada ponto é um orçamento decidido no período. Pontos abaixo da linha estão abaixo da margem mínima.">
            {dispersao.length === 0 ? <Vazio /> : (
              <ResponsiveContainer width="100%" height={300}>
                <ScatterChart margin={{ left: 10, right: 20, top: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                  <XAxis type="number" dataKey="x" name="Valor" fontSize={11} tickFormatter={(v) => brlCurto(Number(v))} />
                  <YAxis type="number" dataKey="y" name="Margem" unit="%" fontSize={11} />
                  <ZAxis type="number" dataKey="z" range={[60, 60]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ payload }) => {
                      const p = payload?.[0]?.payload as (typeof dispersao)[number] | undefined
                      if (!p) return null
                      return (
                        <div style={{ background: 'var(--mantine-color-body)', border: '1px solid var(--mantine-color-default-border)', padding: 8, borderRadius: 6 }}>
                          <Text size="xs" fw={700}>Orçamento {p.numero} · {ROTULO_SITUACAO[p.situacao]}</Text>
                          <Text size="xs">{p.cliente}</Text>
                          <Text size="xs">{brl(p.x)} · margem {perc(p.y)}</Text>
                        </div>
                      )
                    }}
                  />
                  {r.margemMinimaPerc != null && <ReferenceLine y={r.margemMinimaPerc} stroke="#F59E0B" strokeDasharray="6 4" label={{ value: 'Margem mínima', fontSize: 11, position: 'insideTopRight' }} />}
                  <Scatter name="Aprovados" data={dispersao.filter((d) => d.situacao === 'APROVADO')} fill="#0D9488" />
                  <Scatter name="Recusados" data={dispersao.filter((d) => d.situacao !== 'APROVADO')} fill="#DC2626" />
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </CartaoSecao>

          <CartaoSecao titulo="Quem gera margem" descricao="Lucro bruto dos aprovados (vermelho = prejuízo).">
            <Tabs defaultValue="produto">
              <Tabs.List mb="sm">
                <Tabs.Tab value="produto">Por produto</Tabs.Tab>
                <Tabs.Tab value="cliente">Por cliente</Tabs.Tab>
                <Tabs.Tab value="linha">Por linha</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="produto"><GraficoGrupos grupos={dados.porProduto} /></Tabs.Panel>
              <Tabs.Panel value="cliente"><GraficoGrupos grupos={dados.porCliente} /></Tabs.Panel>
              <Tabs.Panel value="linha"><GraficoGrupos grupos={dados.porLinha} /></Tabs.Panel>
            </Tabs>
          </CartaoSecao>

          <CartaoSecao
            titulo="Cálculos do período"
            descricao={dados.totalCalculos > dados.calculos.length ? `Mostrando os ${dados.calculos.length} mais recentes de ${dados.totalCalculos}.` : `${dados.totalCalculos} cálculo(s) decidido(s).`}
          >
            <Group mb="sm" gap="sm" wrap="wrap">
              <SegmentedControl
                size="xs"
                value={filtro}
                onChange={(v) => setFiltro(v as typeof filtro)}
                data={[
                  { value: 'TODOS', label: 'Todos' },
                  { value: 'APROVADO', label: 'Aprovados' },
                  { value: 'RECUSADO', label: 'Recusados/vencidos' },
                  { value: 'ABAIXO', label: 'Abaixo da margem' },
                ]}
              />
              <TextInput size="xs" w={260} placeholder="Cliente, produto, vendedor ou nº" leftSection={<IconSearch size={14} />} value={busca} onChange={(e) => setBusca(e.currentTarget.value)} />
            </Group>
            {lista.length === 0 ? <Vazio texto="Nenhum cálculo com esse filtro." /> : (
              <>
                <Table.ScrollContainer minWidth={980}>
                  <Table striped highlightOnHover verticalSpacing={6}>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Nº</Table.Th><Table.Th>Data</Table.Th><Table.Th>Cliente</Table.Th><Table.Th>Produto</Table.Th>
                        <Table.Th>Situação</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th ta="right">Custo</Table.Th>
                        <Table.Th ta="right">Lucro bruto</Table.Th><Table.Th ta="right">Margem</Table.Th><Table.Th ta="right">CM</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {pagina_.map((c) => (
                        <Table.Tr key={c.id}>
                          <Table.Td><Anchor component={Link} href={`/orcamento-grafico/${c.id}`} size="sm">{c.numero}</Anchor></Table.Td>
                          <Table.Td>{dataBr(c.data)}</Table.Td>
                          <Table.Td><Text size="sm" lineClamp={1}>{c.cliente}</Text></Table.Td>
                          <Table.Td><Text size="sm" lineClamp={1}>{c.produto}</Text></Table.Td>
                          <Table.Td>
                            <MTooltip label={c.motivoRecusa ?? ''} disabled={!c.motivoRecusa} multiline w={260}>
                              <Badge size="sm" variant="light" color={COR_SITUACAO[c.situacao]}>{ROTULO_SITUACAO[c.situacao]}</Badge>
                            </MTooltip>
                          </Table.Td>
                          <Table.Td ta="right">{brl(c.valor)}</Table.Td>
                          <Table.Td ta="right">{brl(c.custo)}</Table.Td>
                          <Table.Td ta="right" c={c.lucroBruto < 0 ? 'red' : undefined}>{brl(c.lucroBruto)}</Table.Td>
                          <Table.Td ta="right">
                            <Group gap={4} justify="flex-end" wrap="nowrap">
                              {c.abaixoDaMargemMinima && <Badge size="xs" color="red" variant="filled">baixa</Badge>}
                              {perc(c.margemBrutaPerc)}
                            </Group>
                          </Table.Td>
                          <Table.Td ta="right">{perc(c.cmPerc)}</Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
                {lista.length > POR_PAGINA && (
                  <Group justify="flex-end" mt="sm">
                    <Pagination size="sm" total={Math.ceil(lista.length / POR_PAGINA)} value={pagina} onChange={setPagina} />
                  </Group>
                )}
              </>
            )}
          </CartaoSecao>

          <Text size="xs" c="dimmed">
            Margem bruta = (preço − custo de produção) ÷ preço. Cálculos puxados do sistema anterior mantêm o custo original.
          </Text>
        </>
      ) : null}
    </Stack>
  )
}
