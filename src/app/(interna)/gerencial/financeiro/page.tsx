'use client'

import { useEffect } from 'react'
import { Alert, SimpleGrid, Stack, Table, Text } from '@mantine/core'
import { IconScale } from '@tabler/icons-react'
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  baixarCsv, tt, brl, brlCurto, Carregando, CartaoIndicador, CartaoSecao, dataBr, ErroCarga, GerencialCabecalho, num, perc,
  SemAcesso, useAcessoTela, useDadosGerencial, usePeriodoGerencial, Vazio,
} from '../_componentes/gerencial-ui'

interface Financeiro {
  faturamento: { total: number; documentos: number; serieDiaria: Array<{ data: string; valor: number; acumulado: number }> }
  receber: { aberto: number; vencido: number; aVencer30: number; recebidoNoPeriodo: number; quantidadeVencida: number }
  pagar: { aberto: number; vencido: number; aVencer30: number; pagoNoPeriodo: number; quantidadeVencida: number }
  posicaoLiquida: number
  inadimplenciaPerc: number | null
  inadimplenciaPorFaixa: Array<{ faixa: string; quantidade: number; valor: number }>
  maioresDevedores: Array<{ clienteId: string; cliente: string; valor: number; titulos: number }>
  fluxoSemanal: Array<{ semana: string; receber: number; pagar: number; saldo: number; saldoAcumulado: number }>
  pontoEquilibrio: { custoFixo: number | null; competencia: string | null; cmPerc: number | null; faturamentoNecessario: number | null }
}

const COR_FAIXA = ['#F59E0B', '#EA580C', '#DC2626', '#7F1D1D']

export default function GerencialFinanceiroPage() {
  useEffect(() => { document.title = 'Vizor - Gerencial - Faturamento e Financeiro' }, [])
  const acesso = useAcessoTela('financeiro')
  const periodoCtl = usePeriodoGerencial()
  const { dados, carregando, erro, recarregar } = useDadosGerencial<Financeiro>('/gerencial/financeiro', periodoCtl.periodo, acesso.estado === 'liberado')

  if (acesso.estado === 'carregando') return <Carregando />
  if (acesso.estado === 'negado') return <SemAcesso />

  function exportar() {
    if (!dados) return
    baixarCsv(
      `gerencial-financeiro-${periodoCtl.periodo.inicio}`,
      ['Semana', 'A receber', 'A pagar', 'Saldo', 'Saldo acumulado'],
      dados.fluxoSemanal.map((s) => [s.semana, s.receber, s.pagar, s.saldo, s.saldoAcumulado]),
    )
  }

  const pe = dados?.pontoEquilibrio
  const coberturaPE = pe?.faturamentoNecessario && dados ? (dados.faturamento.total / pe.faturamentoNecessario) * 100 : null

  return (
    <Stack gap="md">
      <GerencialCabecalho
        titulo="Faturamento e Financeiro"
        subtitulo="Quanto faturou, quanto tem a receber e a pagar, inadimplência e caixa projetado."
        periodoCtl={periodoCtl}
        tela="financeiro"
        aoExportarCsv={dados ? exportar : undefined}
      />

      {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} aoTentar={recarregar} /> : dados ? (
        <>
          <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="md">
            <CartaoIndicador rotulo="Faturamento no período" valor={brlCurto(dados.faturamento.total)} detalhe={`${num(dados.faturamento.documentos)} nota(s) de saída autorizada(s)`} icone={<span />} />
            <CartaoIndicador rotulo="Recebido no período" valor={brlCurto(dados.receber.recebidoNoPeriodo)} detalhe={`Pago: ${brlCurto(dados.pagar.pagoNoPeriodo)}`} icone={<span />} />
            <CartaoIndicador rotulo="A receber − a pagar" valor={brlCurto(dados.posicaoLiquida)} semaforo={dados.posicaoLiquida >= 0 ? 'verde' : 'vermelho'} detalhe="Títulos em aberto" icone={<span />} />
            <CartaoIndicador rotulo="Inadimplência" valor={perc(dados.inadimplenciaPerc)} semaforo={dados.inadimplenciaPerc == null ? 'neutro' : dados.inadimplenciaPerc <= 5 ? 'verde' : dados.inadimplenciaPerc <= 10 ? 'ambar' : 'vermelho'} detalhe={`${brlCurto(dados.receber.vencido)} vencidos`} inverso icone={<span />} />
            <CartaoIndicador rotulo="A receber (aberto)" valor={brlCurto(dados.receber.aberto)} detalhe={`Próximos 30 dias: ${brlCurto(dados.receber.aVencer30)}`} icone={<span />} />
            <CartaoIndicador rotulo="A receber vencido" valor={brlCurto(dados.receber.vencido)} detalhe={`${num(dados.receber.quantidadeVencida)} título(s)`} semaforo={dados.receber.vencido > 0 ? 'vermelho' : 'verde'} icone={<span />} />
            <CartaoIndicador rotulo="A pagar (aberto)" valor={brlCurto(dados.pagar.aberto)} detalhe={`Próximos 30 dias: ${brlCurto(dados.pagar.aVencer30)}`} icone={<span />} />
            <CartaoIndicador rotulo="A pagar vencido" valor={brlCurto(dados.pagar.vencido)} detalhe={`${num(dados.pagar.quantidadeVencida)} título(s)`} semaforo={dados.pagar.vencido > 0 ? 'ambar' : 'verde'} icone={<span />} />
          </SimpleGrid>

          {pe && (
            <Alert variant="light" color={pe.faturamentoNecessario == null ? 'gray' : (coberturaPE ?? 0) >= 100 ? 'teal' : 'orange'} icon={<IconScale size={18} />} title="Ponto de equilíbrio">
              {pe.faturamentoNecessario == null ? (
                <Text size="sm">
                  {pe.custoFixo == null ? 'Sem Mapa de Custos cadastrado' : 'Sem contribuição marginal nos orçamentos aprovados do período'}: não dá para calcular o faturamento que cobre o custo fixo.
                </Text>
              ) : (
                <Text size="sm">
                  Para cobrir o custo fixo de {brl(pe.custoFixo)} (mapa {pe.competencia}) com CM média de {perc(pe.cmPerc)}, é preciso faturar {brl(pe.faturamentoNecessario)} por mês.
                  {' '}No período: {brl(dados.faturamento.total)} ({perc(coberturaPE)} do necessário).
                </Text>
              )}
            </Alert>
          )}

          <CartaoSecao titulo="Faturamento diário" descricao="Notas de saída autorizadas (NF-e, NFS-e, NFC-e de finalidade normal).">
            {dados.faturamento.serieDiaria.every((d) => d.valor === 0) ? <Vazio texto="Nenhuma nota de saída autorizada no período." /> : (
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart data={dados.faturamento.serieDiaria.map((d) => ({ ...d, dia: `${d.data.slice(8, 10)}/${d.data.slice(5, 7)}` }))}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                  <XAxis dataKey="dia" fontSize={11} interval="preserveStartEnd" />
                  <YAxis yAxisId="d" fontSize={11} tickFormatter={(v) => brlCurto(Number(v))} width={80} />
                  <YAxis yAxisId="a" orientation="right" fontSize={11} tickFormatter={(v) => brlCurto(Number(v))} width={80} />
                  <Tooltip formatter={tt((v, n) => [brl(v), n])} />
                  <Legend />
                  <Bar yAxisId="d" dataKey="valor" name="No dia" fill="#0D9488" radius={[3, 3, 0, 0]} />
                  <Line yAxisId="a" type="monotone" dataKey="acumulado" name="Acumulado" stroke="#2563EB" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CartaoSecao>

          <CartaoSecao titulo="Fluxo de caixa projetado (8 semanas)" descricao="Títulos em aberto por vencimento. Os já vencidos entram na primeira semana.">
            <ResponsiveContainer width="100%" height={280}>
              <ComposedChart data={dados.fluxoSemanal.map((s) => ({ ...s, rotulo: dataBr(s.semana).slice(0, 5), pagarNeg: -s.pagar }))}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                <XAxis dataKey="rotulo" fontSize={11} />
                <YAxis fontSize={11} tickFormatter={(v) => brlCurto(Number(v))} width={80} />
                <Tooltip formatter={tt((v, n) => [brl(Math.abs(v)), n])} />
                <Legend />
                <Bar dataKey="receber" name="A receber" fill="#0D9488" radius={[3, 3, 0, 0]} />
                <Bar dataKey="pagarNeg" name="A pagar" fill="#DC2626" radius={[0, 0, 3, 3]} />
                <Line type="monotone" dataKey="saldoAcumulado" name="Saldo acumulado" stroke="#2563EB" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </CartaoSecao>

          <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
            <CartaoSecao titulo="Inadimplência por faixa de atraso">
              {dados.inadimplenciaPorFaixa.every((f) => f.valor === 0) ? <Vazio texto="Nenhum título vencido." /> : (
                <ResponsiveContainer width="100%" height={230}>
                  <BarChart data={dados.inadimplenciaPorFaixa.map((f) => ({ ...f, rotulo: `${f.faixa} dias` }))}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                    <XAxis dataKey="rotulo" fontSize={11} />
                    <YAxis fontSize={11} tickFormatter={(v) => brlCurto(Number(v))} width={80} />
                    <Tooltip formatter={tt((v, _n, p) => [`${brl(v)} · ${(p.payload.quantidade as number)} título(s)`, 'Vencido'])} />
                    <Bar dataKey="valor" radius={[4, 4, 0, 0]}>
                      {dados.inadimplenciaPorFaixa.map((_, i) => <Cell key={i} fill={COR_FAIXA[i]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CartaoSecao>

            <CartaoSecao titulo="Maiores devedores">
              {dados.maioresDevedores.length === 0 ? <Vazio texto="Nenhum cliente com título vencido." /> : (
                <Table striped verticalSpacing={6}>
                  <Table.Thead><Table.Tr><Table.Th>Cliente</Table.Th><Table.Th ta="right">Títulos</Table.Th><Table.Th ta="right">Vencido</Table.Th></Table.Tr></Table.Thead>
                  <Table.Tbody>
                    {dados.maioresDevedores.map((c) => (
                      <Table.Tr key={c.clienteId}>
                        <Table.Td><Text size="sm" lineClamp={1}>{c.cliente}</Text></Table.Td>
                        <Table.Td ta="right">{num(c.titulos)}</Table.Td>
                        <Table.Td ta="right" c="red">{brl(c.valor)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              )}
            </CartaoSecao>
          </SimpleGrid>

          <Text size="xs" c="dimmed">
            Faturamento considera todas as notas de saída autorizadas de finalidade normal; remessas sem venda também entram.
          </Text>
        </>
      ) : null}
    </Stack>
  )
}
