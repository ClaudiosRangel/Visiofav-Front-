'use client'

import { useEffect } from 'react'
import { Group, Progress, SimpleGrid, Stack, Table, Tabs, Text } from '@mantine/core'
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  baixarCsv, tt, brl, brlCurto, Carregando, CartaoIndicador, CartaoSecao, CORES_GRAFICO, ErroCarga, GerencialCabecalho, num, perc,
  SemAcesso, useAcessoTela, useDadosGerencial, usePeriodoGerencial, Vazio,
} from '../_componentes/gerencial-ui'

interface Motivo { motivo: string; quantidade: number; valor: number; percentual: number }
interface Ranking { chave: string; rotulo: string; quantidade: number; valor: number }
interface VendedorConv { chave: string; rotulo: string; enviados: number; aprovados: number; conversaoPerc: number; valorAprovado: number }
interface Comercial {
  funil: {
    criados: number; enviados: number; aprovados: number; recusados: number; vencidos: number
    valorCriados: number; valorEnviados: number; valorAprovados: number; valorRecusados: number
    conversaoQtdPerc: number; conversaoValorPerc: number
  }
  motivosRecusa: Motivo[]
  motivosPropostasPerdidas: Motivo[]
  rankings: { vendedor: VendedorConv[]; cliente: Ranking[]; linha: Ranking[]; produto: Ranking[] }
  tempoMedioDecisaoDias: number | null
  porMes: Array<{ mes: string; criados: number; aprovados: number; valorAprovado: number }>
  propostas: { total: number; aceitas: number; perdidas: number; canceladas: number }
}

function TabelaRanking({ linhas, rotuloChave }: { linhas: Ranking[]; rotuloChave: string }) {
  if (linhas.length === 0) return <Vazio texto="Nenhum orçamento aprovado no período." />
  const max = Math.max(...linhas.map((l) => l.valor), 1)
  return (
    <Table striped highlightOnHover verticalSpacing={6}>
      <Table.Thead>
        <Table.Tr><Table.Th>#</Table.Th><Table.Th>{rotuloChave}</Table.Th><Table.Th ta="right">Orçamentos</Table.Th><Table.Th ta="right">Valor aprovado</Table.Th><Table.Th w="30%">Participação</Table.Th></Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {linhas.map((l, i) => (
          <Table.Tr key={l.chave}>
            <Table.Td>{i + 1}</Table.Td>
            <Table.Td>{l.rotulo}</Table.Td>
            <Table.Td ta="right">{num(l.quantidade)}</Table.Td>
            <Table.Td ta="right">{brl(l.valor)}</Table.Td>
            <Table.Td><Progress value={(l.valor / max) * 100} color="teal" size="sm" /></Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}

function GraficoMotivos({ motivos }: { motivos: Motivo[] }) {
  if (motivos.length === 0) return <Vazio texto="Nenhuma recusa no período." />
  const top = motivos.slice(0, 8)
  return (
    <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
      <ResponsiveContainer width="100%" height={260}>
        <PieChart>
          <Pie data={top} dataKey="quantidade" nameKey="motivo" innerRadius={55} outerRadius={95} paddingAngle={2}>
            {top.map((_, i) => <Cell key={i} fill={CORES_GRAFICO[i % CORES_GRAFICO.length]} />)}
          </Pie>
          <Tooltip formatter={tt((v, n) => [`${num(v)} recusa(s)`, n])} />
        </PieChart>
      </ResponsiveContainer>
      <Table verticalSpacing={4}>
        <Table.Thead><Table.Tr><Table.Th>Motivo</Table.Th><Table.Th ta="right">Qtd</Table.Th><Table.Th ta="right">%</Table.Th><Table.Th ta="right">Valor</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {motivos.map((m, i) => (
            <Table.Tr key={m.motivo}>
              <Table.Td>
                <Group gap={6} wrap="nowrap">
                  <span style={{ width: 10, height: 10, borderRadius: 2, flex: 'none', background: CORES_GRAFICO[i % CORES_GRAFICO.length] }} />
                  <Text size="sm" lineClamp={2}>{m.motivo}</Text>
                </Group>
              </Table.Td>
              <Table.Td ta="right">{num(m.quantidade)}</Table.Td>
              <Table.Td ta="right">{perc(m.percentual)}</Table.Td>
              <Table.Td ta="right">{m.valor > 0 ? brl(m.valor) : '—'}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </SimpleGrid>
  )
}

export default function GerencialComercialPage() {
  useEffect(() => { document.title = 'Vizor - Gerencial - Comercial' }, [])
  const acesso = useAcessoTela('comercial')
  const periodoCtl = usePeriodoGerencial()
  const { dados, carregando, erro, recarregar } = useDadosGerencial<Comercial>('/gerencial/comercial', periodoCtl.periodo, acesso.estado === 'liberado')

  if (acesso.estado === 'carregando') return <Carregando />
  if (acesso.estado === 'negado') return <SemAcesso />

  function exportar() {
    if (!dados) return
    baixarCsv(
      `gerencial-comercial-${periodoCtl.periodo.inicio}`,
      ['Tipo', 'Item', 'Quantidade', 'Valor', 'Percentual/Conversão'],
      [
        ...dados.motivosRecusa.map((m) => ['Motivo de recusa', m.motivo, m.quantidade, m.valor, m.percentual]),
        ...dados.rankings.vendedor.map((v) => ['Vendedor', v.rotulo, v.aprovados, v.valorAprovado, v.conversaoPerc]),
        ...dados.rankings.cliente.map((c) => ['Cliente', c.rotulo, c.quantidade, c.valor, '']),
        ...dados.rankings.linha.map((c) => ['Linha de produto', c.rotulo, c.quantidade, c.valor, '']),
        ...dados.rankings.produto.map((c) => ['Produto', c.rotulo, c.quantidade, c.valor, '']),
      ],
    )
  }

  const f = dados?.funil
  return (
    <Stack gap="md">
      <GerencialCabecalho
        titulo="Comercial"
        subtitulo="Orçamentos efetivados e recusados, motivos de perda e quem vende mais."
        periodoCtl={periodoCtl}
        tela="comercial"
        aoExportarCsv={dados ? exportar : undefined}
      />

      {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} aoTentar={recarregar} /> : dados && f ? (
        <>
          <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 6 }} spacing="md">
            <CartaoIndicador rotulo="Orçamentos criados" valor={num(f.criados)} detalhe={brlCurto(f.valorCriados)} icone={<span />} />
            <CartaoIndicador rotulo="Enviados ao cliente" valor={num(f.enviados)} detalhe={brlCurto(f.valorEnviados)} icone={<span />} />
            <CartaoIndicador rotulo="Aprovados" valor={num(f.aprovados)} detalhe={brlCurto(f.valorAprovados)} semaforo="verde" icone={<span />} />
            <CartaoIndicador rotulo="Recusados" valor={num(f.recusados)} detalhe={brlCurto(f.valorRecusados)} semaforo={f.recusados > 0 ? 'vermelho' : 'neutro'} icone={<span />} />
            <CartaoIndicador rotulo="Conversão (qtd / valor)" valor={perc(f.conversaoQtdPerc)} detalhe={`Em valor: ${perc(f.conversaoValorPerc)}`} icone={<span />} />
            <CartaoIndicador rotulo="Tempo médio de decisão" valor={dados.tempoMedioDecisaoDias == null ? '—' : `${dados.tempoMedioDecisaoDias} dias`} detalhe={`${f.vencidos} vencido(s) sem resposta`} icone={<span />} />
          </SimpleGrid>

          <CartaoSecao titulo="Evolução mensal" descricao="Orçamentos criados e aprovados por mês, com o valor aprovado.">
            {dados.porMes.length === 0 ? <Vazio /> : (
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart data={dados.porMes.map((m) => ({ ...m, rotulo: `${m.mes.slice(5, 7)}/${m.mes.slice(2, 4)}` }))}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                  <XAxis dataKey="rotulo" fontSize={11} />
                  <YAxis yAxisId="q" fontSize={11} />
                  <YAxis yAxisId="v" orientation="right" fontSize={11} tickFormatter={(v) => brlCurto(Number(v))} width={80} />
                  <Tooltip formatter={tt((v, n) => [n === 'Valor aprovado' ? brl(v) : num(v), n])} />
                  <Legend />
                  <Bar yAxisId="q" dataKey="criados" name="Criados" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="q" dataKey="aprovados" name="Aprovados" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="v" type="monotone" dataKey="valorAprovado" name="Valor aprovado" stroke="#F59E0B" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CartaoSecao>

          <CartaoSecao titulo="Motivos de recusa" descricao="Por que os clientes recusaram os orçamentos (campo informado ao recusar).">
            <Tabs defaultValue="orcamentos">
              <Tabs.List mb="sm">
                <Tabs.Tab value="orcamentos">Orçamentos recusados</Tabs.Tab>
                <Tabs.Tab value="propostas">Propostas perdidas ({dados.propostas.perdidas})</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="orcamentos"><GraficoMotivos motivos={dados.motivosRecusa} /></Tabs.Panel>
              <Tabs.Panel value="propostas"><GraficoMotivos motivos={dados.motivosPropostasPerdidas} /></Tabs.Panel>
            </Tabs>
          </CartaoSecao>

          <CartaoSecao titulo="Desempenho por vendedor" descricao="Conversão = aprovados ÷ enviados ao cliente.">
            {dados.rankings.vendedor.length === 0 ? <Vazio texto="Nenhum orçamento enviado no período." /> : (
              <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
                <ResponsiveContainer width="100%" height={Math.max(200, dados.rankings.vendedor.length * 34)}>
                  <BarChart data={dados.rankings.vendedor} layout="vertical" margin={{ left: 10, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.4} horizontal={false} />
                    <XAxis type="number" fontSize={11} tickFormatter={(v) => brlCurto(Number(v))} />
                    <YAxis type="category" dataKey="rotulo" width={130} fontSize={11} />
                    <Tooltip formatter={tt((v) => brl(v))} />
                    <Bar dataKey="valorAprovado" name="Valor aprovado" fill="#2563EB" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <Table striped verticalSpacing={5}>
                  <Table.Thead><Table.Tr><Table.Th>Vendedor</Table.Th><Table.Th ta="right">Enviados</Table.Th><Table.Th ta="right">Aprovados</Table.Th><Table.Th ta="right">Conversão</Table.Th><Table.Th ta="right">Valor</Table.Th></Table.Tr></Table.Thead>
                  <Table.Tbody>
                    {dados.rankings.vendedor.map((v) => (
                      <Table.Tr key={v.chave}>
                        <Table.Td>{v.rotulo}</Table.Td>
                        <Table.Td ta="right">{num(v.enviados)}</Table.Td>
                        <Table.Td ta="right">{num(v.aprovados)}</Table.Td>
                        <Table.Td ta="right">{perc(v.conversaoPerc)}</Table.Td>
                        <Table.Td ta="right">{brl(v.valorAprovado)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </SimpleGrid>
            )}
          </CartaoSecao>

          <CartaoSecao titulo="Quem mais compra" descricao="Ranking por valor aprovado no período.">
            <Tabs defaultValue="cliente">
              <Tabs.List mb="sm">
                <Tabs.Tab value="cliente">Clientes</Tabs.Tab>
                <Tabs.Tab value="linha">Linhas de produto</Tabs.Tab>
                <Tabs.Tab value="produto">Tipos de produto</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="cliente"><TabelaRanking linhas={dados.rankings.cliente} rotuloChave="Cliente" /></Tabs.Panel>
              <Tabs.Panel value="linha"><TabelaRanking linhas={dados.rankings.linha} rotuloChave="Linha" /></Tabs.Panel>
              <Tabs.Panel value="produto"><TabelaRanking linhas={dados.rankings.produto} rotuloChave="Produto" /></Tabs.Panel>
            </Tabs>
          </CartaoSecao>

          <Text size="xs" c="dimmed">
            Período considera a data de criação do orçamento. Pedidos/propostas no período: {num(dados.propostas.total)} ({num(dados.propostas.aceitas)} aceitas, {num(dados.propostas.perdidas)} perdidas, {num(dados.propostas.canceladas)} canceladas).
          </Text>
        </>
      ) : null}
    </Stack>
  )
}
