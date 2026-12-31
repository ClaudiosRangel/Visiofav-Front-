'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { Alert, Anchor, Badge, Group, SimpleGrid, Stack, Table, Text, Tooltip as MTooltip } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  baixarCsv, tt, brl, brlCurto, Carregando, CartaoIndicador, CartaoSecao, COR_SEMAFORO, ErroCarga, GerencialCabecalho, num, perc,
  SemAcesso, useAcessoTela, useDadosGerencial, usePeriodoGerencial, Vazio, type Semaforo,
} from '../_componentes/gerencial-ui'

interface Linha {
  orcamentoId: string; orcamentoNumero: number; cliente: string; produto: string; ops: number[]
  quantidadeOrcada: number; quantidadeProduzida: number; quantidadeRejeitada: number; perdaPerc: number | null
  valorVenda: number; custoProducaoOrcado: number; transformacaoOrcada: number | null; transformacaoRealEstimada: number
  horasReaisEstimadas: number; desvioTransformacaoPerc: number | null
  margemOrcadaPerc: number | null; margemRealizadaEstimadaPerc: number | null; semaforo: Semaforo; avisos: string[]
  custoAjustado: number; temVersaoProducao: boolean; margemAjustadaPerc: number | null
  lucroOrcado: number; lucroAjustado: number; lucroRealizadoEstimado: number | null
}
interface ProducaoOrcado {
  linhas: Linha[]
  resumo: {
    ops: number; opsSemOrcamento: number; transformacaoOrcada: number; transformacaoRealEstimada: number
    desvioMedioPerc: number | null; foraDoLimite: number; limiteDesvioPerc: number | null
  }
  aviso: string
}

export default function GerencialProducaoOrcadoPage() {
  useEffect(() => { document.title = 'Vizor - Gerencial - Produção × Orçado' }, [])
  const acesso = useAcessoTela('producao-orcado')
  const periodoCtl = usePeriodoGerencial()
  const { dados, carregando, erro, recarregar } = useDadosGerencial<ProducaoOrcado>('/gerencial/producao-orcado', periodoCtl.periodo, acesso.estado === 'liberado')

  if (acesso.estado === 'carregando') return <Carregando />
  if (acesso.estado === 'negado') return <SemAcesso />

  function exportar() {
    if (!dados) return
    baixarCsv(
      `gerencial-producao-orcado-${periodoCtl.periodo.inicio}`,
      ['Orçamento', 'Cliente', 'Produto', 'OPs', 'Qtd orçada', 'Qtd produzida', 'Qtd rejeitada', 'Perda %', 'Valor venda', 'Custo produção orçado', 'Transformação orçada', 'Transformação real (est.)', 'Horas (est.)', 'Desvio %', 'Margem orçada %', 'Margem realizada (est.) %', 'Custo ajustado', 'Margem ajustada %', 'Lucro orçado', 'Lucro ajustado', 'Lucro realizado (est.)', 'Avisos'],
      dados.linhas.map((l) => [l.orcamentoNumero, l.cliente, l.produto, l.ops.join(' '), l.quantidadeOrcada, l.quantidadeProduzida, l.quantidadeRejeitada, l.perdaPerc ?? '', l.valorVenda, l.custoProducaoOrcado, l.transformacaoOrcada ?? '', l.transformacaoRealEstimada, l.horasReaisEstimadas, l.desvioTransformacaoPerc ?? '', l.margemOrcadaPerc ?? '', l.margemRealizadaEstimadaPerc ?? '', l.custoAjustado, l.margemAjustadaPerc ?? '', l.lucroOrcado, l.lucroAjustado, l.lucroRealizadoEstimado ?? '', l.avisos.join(' | ')]),
    )
  }

  const r = dados?.resumo
  const grafico = (dados?.linhas ?? []).filter((l) => l.desvioTransformacaoPerc != null).slice(0, 20)

  return (
    <Stack gap="md">
      <GerencialCabecalho
        titulo="Produção × Orçado"
        subtitulo="Se o que a produção gastou está dentro do que foi orçado, e quanto isso mexeu no lucro."
        periodoCtl={periodoCtl}
        tela="producao-orcado"
        aoExportarCsv={dados ? exportar : undefined}
      />

      {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} aoTentar={recarregar} /> : dados && r ? (
        <>
          <Alert variant="light" color="blue" icon={<IconInfoCircle size={16} />}>
            <Text size="sm">{dados.aviso} Base: OPs concluídas no período ligadas a um orçamento (pelo item do orçamento, pela versão de produção ou pelo pedido de venda).</Text>
          </Alert>

          <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 6 }} spacing="md">
            <CartaoIndicador rotulo="OPs concluídas" valor={num(r.ops)} detalhe={`${num(r.opsSemOrcamento)} sem orçamento vinculado`} icone={<span />} />
            <CartaoIndicador rotulo="Orçamentos analisados" valor={num(dados.linhas.length)} icone={<span />} />
            <CartaoIndicador rotulo="Transformação orçada" valor={brlCurto(r.transformacaoOrcada)} icone={<span />} />
            <CartaoIndicador rotulo="Transformação real (est.)" valor={brlCurto(r.transformacaoRealEstimada)} icone={<span />} />
            <CartaoIndicador
              rotulo="Desvio médio"
              valor={perc(r.desvioMedioPerc)}
              semaforo={r.desvioMedioPerc == null || r.limiteDesvioPerc == null ? 'neutro' : r.desvioMedioPerc <= r.limiteDesvioPerc ? 'verde' : 'vermelho'}
              meta={r.limiteDesvioPerc == null ? null : `até ${perc(r.limiteDesvioPerc)}`}
            />
            <CartaoIndicador
              rotulo="Fora do limite"
              valor={r.limiteDesvioPerc == null ? '—' : num(r.foraDoLimite)}
              semaforo={r.limiteDesvioPerc == null ? 'neutro' : r.foraDoLimite > 0 ? 'vermelho' : 'verde'}
              detalhe={r.limiteDesvioPerc == null ? 'Cadastre o limite de desvio em Metas' : null}
              icone={<span />}
            />
          </SimpleGrid>

          <CartaoSecao titulo="Desvio por orçamento" descricao="Acima de zero: a produção custou mais que o orçado. Mostra os 20 maiores desvios.">
            {grafico.length === 0 ? <Vazio texto="Sem OPs com custo real estimado no período." /> : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={grafico.map((l) => ({ nome: `Orç ${l.orcamentoNumero}`, desvio: l.desvioTransformacaoPerc, cliente: l.cliente }))}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                  <XAxis dataKey="nome" fontSize={11} />
                  <YAxis fontSize={11} unit="%" />
                  <Tooltip formatter={tt((v) => perc(v))} labelFormatter={(l, p) => `${l} · ${(p?.[0]?.payload as { cliente?: string } | undefined)?.cliente ?? ''}`} />
                  <ReferenceLine y={0} stroke="#64748B" />
                  {r.limiteDesvioPerc != null && <ReferenceLine y={r.limiteDesvioPerc} stroke="#F59E0B" strokeDasharray="6 4" label={{ value: 'Limite', fontSize: 11, position: 'insideTopRight' }} />}
                  <Bar dataKey="desvio" name="Desvio" radius={[4, 4, 0, 0]}>
                    {grafico.map((l, i) => (
                      <Cell key={i} fill={(l.desvioTransformacaoPerc ?? 0) <= 0 ? '#0D9488' : r.limiteDesvioPerc != null && (l.desvioTransformacaoPerc ?? 0) > r.limiteDesvioPerc ? '#DC2626' : '#F59E0B'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CartaoSecao>

          <CartaoSecao titulo="Orçado × ajustado × realizado por orçamento" descricao="Lucro = valor de venda − custo. Ajustado = versão de produção (modo produção); sem versão, igual ao orçado.">
            {dados.linhas.length === 0 ? <Vazio texto="Nenhuma OP concluída com orçamento vinculado no período." /> : (
              <Table.ScrollContainer minWidth={1500}>
                <Table striped highlightOnHover verticalSpacing={6}>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Orçamento</Table.Th><Table.Th>Cliente</Table.Th><Table.Th>OPs</Table.Th>
                      <Table.Th ta="right">Qtd orçada</Table.Th><Table.Th ta="right">Produzida</Table.Th><Table.Th ta="right">Perda</Table.Th>
                      <Table.Th ta="right">Transf. orçada</Table.Th><Table.Th ta="right">Transf. real (est.)</Table.Th><Table.Th ta="right">Desvio</Table.Th>
                      <Table.Th ta="right">Margem orçada</Table.Th><Table.Th ta="right">Margem ajustada</Table.Th><Table.Th ta="right">Margem real (est.)</Table.Th>
                      <Table.Th ta="right">Lucro orçado</Table.Th><Table.Th ta="right">Lucro ajustado</Table.Th><Table.Th ta="right">Lucro real (est.)</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {dados.linhas.map((l) => (
                      <Table.Tr key={l.orcamentoId}>
                        <Table.Td><Anchor component={Link} href={`/orcamento-grafico/${l.orcamentoId}`} size="sm">{l.orcamentoNumero}</Anchor></Table.Td>
                        <Table.Td><Text size="sm" lineClamp={1}>{l.cliente}</Text><Text size="xs" c="dimmed" lineClamp={1}>{l.produto}</Text></Table.Td>
                        <Table.Td><Text size="sm">{l.ops.join(', ')}</Text></Table.Td>
                        <Table.Td ta="right">{num(l.quantidadeOrcada)}</Table.Td>
                        <Table.Td ta="right">{num(l.quantidadeProduzida)}</Table.Td>
                        <Table.Td ta="right">{perc(l.perdaPerc)}</Table.Td>
                        <Table.Td ta="right">{brl(l.transformacaoOrcada)}</Table.Td>
                        <Table.Td ta="right">
                          <MTooltip label={l.avisos.join(' ')} disabled={l.avisos.length === 0} multiline w={260}>
                            <span>{brl(l.transformacaoRealEstimada)}{l.avisos.length > 0 ? ' *' : ''}</span>
                          </MTooltip>
                        </Table.Td>
                        <Table.Td ta="right">
                          <Badge variant="light" color={COR_SEMAFORO[l.semaforo]}>{perc(l.desvioTransformacaoPerc)}</Badge>
                        </Table.Td>
                        <Table.Td ta="right">{perc(l.margemOrcadaPerc)}</Table.Td>
                        <Table.Td ta="right" c={l.temVersaoProducao ? ((l.margemAjustadaPerc ?? 0) < (l.margemOrcadaPerc ?? 0) ? 'red' : 'teal') : undefined}>
                          {perc(l.margemAjustadaPerc)}{l.temVersaoProducao ? '' : ' ='}
                        </Table.Td>
                        <Table.Td ta="right" c={(l.margemRealizadaEstimadaPerc ?? 0) < (l.margemOrcadaPerc ?? 0) ? 'red' : 'teal'}>
                          {perc(l.margemRealizadaEstimadaPerc)}
                        </Table.Td>
                        <Table.Td ta="right">{brl(l.lucroOrcado)}</Table.Td>
                        <Table.Td ta="right" c={l.lucroAjustado < 0 ? 'red' : undefined}>{brl(l.lucroAjustado)}</Table.Td>
                        <Table.Td ta="right" c={(l.lucroRealizadoEstimado ?? 0) < 0 ? 'red' : undefined}>{l.lucroRealizadoEstimado == null ? '—' : brl(l.lucroRealizadoEstimado)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
            <Group mt="xs"><Text size="xs" c="dimmed">* Estimativa parcial: passe o mouse para ver o motivo. &quot;=&quot; na margem ajustada: sem versão de produção (igual ao orçado).</Text></Group>
          </CartaoSecao>
        </>
      ) : null}
    </Stack>
  )
}
