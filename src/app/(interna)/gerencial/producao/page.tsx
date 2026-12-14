'use client'

import { useEffect } from 'react'
import { Badge, Progress, SimpleGrid, Stack, Table, Text } from '@mantine/core'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  baixarCsv, tt, brl, brlCurto, Carregando, CartaoIndicador, CartaoSecao, dataBr, ErroCarga, GerencialCabecalho, num, perc,
  SemAcesso, useAcessoTela, useDadosGerencial, usePeriodoGerencial, Vazio,
} from '../_componentes/gerencial-ui'

interface ResumoProc { tipoProcessoId: string | null; tipoProcessoCodigo: string | null; base: 'UNIDADE' | 'TIRAGEM'; produzido: number; valorRs: number; metaQuantidade: number | null; percentualAtingido: number | null }
interface SerieDia { data: string; produzido: number; valorRs: number }
interface Producao {
  ano: number
  mes: number
  resumoPorProcesso: ResumoProc[]
  serieDiaria: { serie: SerieDia[]; pico: SerieDia | null; mediaDiaria: number; menorDia: SerieDia | null }
  paretoParadas: Array<{ codigo: string; descricao: string; minutos: number; ocorrencias: number }>
  entrega: { concluidas: number; noPrazo: number; percentual: number | null }
  opsAtrasadas: Array<{ id: string; numero: number; referencia: string | null; cliente: string | null; status: string; entregaPrevista: string; diasAtraso: number }>
  totalAtrasadas: number
  cargaPorMaquina: Array<{ centroId: string; codigo: string; descricao: string; etapasAbertas: number; horasPlanejadas: number }>
  perdas: { produzida: number; rejeitada: number; perdaPerc: number | null }
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export default function GerencialProducaoPage() {
  useEffect(() => { document.title = 'Vizor - Gerencial - Produção' }, [])
  const acesso = useAcessoTela('producao')
  const periodoCtl = usePeriodoGerencial()
  const { dados, carregando, erro, recarregar } = useDadosGerencial<Producao>('/gerencial/producao', periodoCtl.periodo, acesso.estado === 'liberado')

  if (acesso.estado === 'carregando') return <Carregando />
  if (acesso.estado === 'negado') return <SemAcesso />

  function exportar() {
    if (!dados) return
    baixarCsv(
      `gerencial-producao-${dados.ano}-${dados.mes}`,
      ['Seção', 'Item', 'Valor 1', 'Valor 2', 'Valor 3'],
      [
        ...dados.resumoPorProcesso.map((p) => ['Processo', p.tipoProcessoCodigo ?? 'Sem processo', p.produzido, p.valorRs, p.percentualAtingido ?? '']),
        ...dados.opsAtrasadas.map((o) => ['OP atrasada', o.numero, o.cliente ?? '', o.entregaPrevista, o.diasAtraso]),
        ...dados.cargaPorMaquina.map((c) => ['Carga', `${c.codigo} ${c.descricao}`, c.etapasAbertas, c.horasPlanejadas, '']),
        ...dados.paretoParadas.map((p) => ['Parada', `${p.codigo} ${p.descricao}`, p.minutos, p.ocorrencias, '']),
      ],
    )
  }

  const totalProd = dados?.resumoPorProcesso.reduce((s, r) => s + r.valorRs, 0) ?? 0
  const maxHoras = Math.max(1, ...(dados?.cargaPorMaquina.map((c) => c.horasPlanejadas) ?? [1]))

  return (
    <Stack gap="md">
      <GerencialCabecalho
        titulo="Produção"
        subtitulo={dados ? `Fábrica em ${MESES[dados.mes - 1]}/${dados.ano}: produção, metas, prazos, paradas e carga.` : 'Produção, metas, prazos, paradas e carga das máquinas.'}
        periodoCtl={periodoCtl}
        tela="producao"
        aoExportarCsv={dados ? exportar : undefined}
      />

      {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} aoTentar={recarregar} /> : dados ? (
        <>
          <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 6 }} spacing="md">
            <CartaoIndicador rotulo="Produção valorizada (custo)" valor={brlCurto(totalProd)} detalhe={`Mês ${dados.mes}/${dados.ano}`} icone={<span />} />
            <CartaoIndicador rotulo="Média diária" valor={num(dados.serieDiaria.mediaDiaria)} detalhe={dados.serieDiaria.pico ? `Pico ${num(dados.serieDiaria.pico.produzido)} em ${dataBr(dados.serieDiaria.pico.data)}` : null} icone={<span />} />
            <CartaoIndicador rotulo="Entrega no prazo" valor={perc(dados.entrega.percentual)} detalhe={`${dados.entrega.noPrazo} de ${dados.entrega.concluidas} OPs concluídas`} semaforo={dados.entrega.percentual == null ? 'neutro' : dados.entrega.percentual >= 90 ? 'verde' : dados.entrega.percentual >= 75 ? 'ambar' : 'vermelho'} />
            <CartaoIndicador rotulo="OPs atrasadas" valor={num(dados.totalAtrasadas)} semaforo={dados.totalAtrasadas > 0 ? 'vermelho' : 'verde'} detalhe="Em aberto com entrega vencida" icone={<span />} />
            <CartaoIndicador rotulo="Perda (refugo)" valor={perc(dados.perdas.perdaPerc)} detalhe={`${num(dados.perdas.rejeitada)} rejeitadas`} icone={<span />} />
            <CartaoIndicador rotulo="Máquinas com fila" valor={num(dados.cargaPorMaquina.length)} detalhe={`${num(dados.cargaPorMaquina.reduce((s, c) => s + c.etapasAbertas, 0))} etapas abertas`} icone={<span />} />
          </SimpleGrid>
          <Text size="xs" c="dimmed">Os quadros de produção usam o mês do fim do período selecionado. Entrega no prazo e perdas usam o período inteiro.</Text>

          <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
            <CartaoSecao titulo="Produção por processo × meta" descricao="Valor pelo custo-hora do centro.">
              {dados.resumoPorProcesso.length === 0 ? <Vazio texto="Sem apontamentos no mês." /> : (
                <Table verticalSpacing={6}>
                  <Table.Thead><Table.Tr><Table.Th>Processo</Table.Th><Table.Th ta="right">Produzido</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th w="32%">Meta</Table.Th></Table.Tr></Table.Thead>
                  <Table.Tbody>
                    {dados.resumoPorProcesso.map((p) => (
                      <Table.Tr key={p.tipoProcessoId ?? 'x'}>
                        <Table.Td>{p.tipoProcessoCodigo ?? 'Sem processo'} <Badge size="xs" variant="light" color="gray">{p.base === 'UNIDADE' ? 'un' : 'folhas'}</Badge></Table.Td>
                        <Table.Td ta="right">{num(p.produzido)}</Table.Td>
                        <Table.Td ta="right">{brl(p.valorRs)}</Table.Td>
                        <Table.Td>
                          {p.percentualAtingido == null ? <Text size="xs" c="dimmed">Sem meta</Text> : (
                            <>
                              <Progress value={Math.min(100, p.percentualAtingido)} color={p.percentualAtingido >= 100 ? 'teal' : p.percentualAtingido >= 90 ? 'yellow' : 'red'} size="sm" />
                              <Text size="xs" c="dimmed">{perc(p.percentualAtingido)}</Text>
                            </>
                          )}
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              )}
            </CartaoSecao>

            <CartaoSecao titulo="Produção diária" descricao="Quantidade apontada por dia e média do mês.">
              {dados.serieDiaria.serie.length === 0 ? <Vazio /> : (
                <ResponsiveContainer width="100%" height={260}>
                  <ComposedChart data={dados.serieDiaria.serie.map((d) => ({ ...d, dia: d.data.slice(8, 10) }))}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                    <XAxis dataKey="dia" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip formatter={tt((v, n) => [n === 'Valor' ? brl(v) : num(v), n])} />
                    <Bar dataKey="produzido" name="Produzido" fill="#2563EB" radius={[3, 3, 0, 0]} />
                    <ReferenceLine y={dados.serieDiaria.mediaDiaria} stroke="#F59E0B" strokeDasharray="6 4" label={{ value: 'Média', fontSize: 11, position: 'insideTopRight' }} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </CartaoSecao>
          </SimpleGrid>

          <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
            <CartaoSecao titulo="Carga das máquinas" descricao="Horas planejadas nas etapas ainda abertas.">
              {dados.cargaPorMaquina.length === 0 ? <Vazio texto="Nenhuma etapa aberta." /> : (
                <Stack gap={8}>
                  {dados.cargaPorMaquina.slice(0, 15).map((c) => (
                    <div key={c.centroId}>
                      <Text size="xs" fw={600}>{c.codigo} · {c.descricao}</Text>
                      <Progress.Root size="lg">
                        <Progress.Section value={(c.horasPlanejadas / maxHoras) * 100} color="indigo">
                          <Progress.Label>{num(c.horasPlanejadas)} h · {c.etapasAbertas} etapa(s)</Progress.Label>
                        </Progress.Section>
                      </Progress.Root>
                    </div>
                  ))}
                </Stack>
              )}
            </CartaoSecao>

            <CartaoSecao titulo="Paradas (Pareto)" descricao="Minutos parados por motivo no mês.">
              {dados.paretoParadas.length === 0 ? <Vazio texto="Nenhuma parada apontada no mês." /> : (
                <ResponsiveContainer width="100%" height={Math.max(220, Math.min(10, dados.paretoParadas.length) * 30)}>
                  <BarChart data={dados.paretoParadas.slice(0, 10)} layout="vertical" margin={{ left: 10, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.4} horizontal={false} />
                    <XAxis type="number" fontSize={11} unit=" min" />
                    <YAxis type="category" dataKey="descricao" width={150} fontSize={11} />
                    <Tooltip formatter={tt((v) => `${num(v)} min`)} />
                    <Bar dataKey="minutos" name="Minutos" radius={[0, 4, 4, 0]}>
                      {dados.paretoParadas.slice(0, 10).map((_, i) => <Cell key={i} fill={i < 3 ? '#DC2626' : '#94A3B8'} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CartaoSecao>
          </SimpleGrid>

          <CartaoSecao titulo="OPs atrasadas" descricao={dados.totalAtrasadas > dados.opsAtrasadas.length ? `As ${dados.opsAtrasadas.length} mais atrasadas de ${dados.totalAtrasadas}.` : undefined}>
            {dados.opsAtrasadas.length === 0 ? <Vazio texto="Nenhuma OP atrasada." /> : (
              <Table striped verticalSpacing={5}>
                <Table.Thead><Table.Tr><Table.Th>OP</Table.Th><Table.Th>Cliente</Table.Th><Table.Th>Status</Table.Th><Table.Th>Entrega prevista</Table.Th><Table.Th ta="right">Dias de atraso</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {dados.opsAtrasadas.map((o) => (
                    <Table.Tr key={o.id}>
                      <Table.Td>{o.referencia ?? o.numero}</Table.Td>
                      <Table.Td><Text size="sm" lineClamp={1}>{o.cliente ?? '—'}</Text></Table.Td>
                      <Table.Td><Badge size="sm" variant="light">{o.status.replace('_', ' ').toLowerCase()}</Badge></Table.Td>
                      <Table.Td>{dataBr(o.entregaPrevista)}</Table.Td>
                      <Table.Td ta="right"><Badge color={o.diasAtraso > 15 ? 'red' : 'yellow'} variant="light">{o.diasAtraso}</Badge></Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </CartaoSecao>
        </>
      ) : null}
    </Stack>
  )
}
