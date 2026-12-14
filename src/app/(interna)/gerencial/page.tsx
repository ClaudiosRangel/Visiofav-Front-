'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { Alert, Anchor, Badge, Button, Group, SimpleGrid, Stack, Text, ThemeIcon } from '@mantine/core'
import { IconAlertTriangle, IconChevronRight, IconDatabase, IconReportAnalytics } from '@tabler/icons-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  brl, tt, brlCurto, Carregando, CartaoIndicador, CartaoSecao, COR_GRAVIDADE, ErroCarga, GerencialCabecalho, num, perc, rotaDaTela,
  SemAcesso, useAcessoTela, useDadosGerencial, usePeriodoGerencial, Vazio,
  type Semaforo, type TelaGerencial,
} from './_componentes/gerencial-ui'

interface Indicador {
  chave: string
  rotulo: string
  valor: number | null
  unidade: 'R$' | '%' | 'un'
  anterior: number | null
  variacaoPerc: number | null
  meta: number | null
  semaforo: Semaforo
  sentido: 'maior' | 'menor'
  detalhe: string | null
}
interface Funil {
  criados: number; enviados: number; aprovados: number; recusados: number; vencidos: number
  valorCriados: number; valorEnviados: number; valorAprovados: number; valorRecusados: number
  conversaoQtdPerc: number; conversaoValorPerc: number
}
interface Alerta { id: string; gravidade: 'alta' | 'media' | 'baixa'; titulo: string; detalhe: string; tela: TelaGerencial }
interface Executiva {
  meta: { metaFaturamento: number } | null
  indicadores: Indicador[]
  funil: Funil
  serieFaturamento: Array<{ data: string; valor: number; acumulado: number; metaAcumulada: number | null }>
  alertas: Alerta[]
  totalAlertas: number
}

function fmtIndicador(i: Indicador): string {
  if (i.valor == null) return '—'
  if (i.unidade === 'R$') return brlCurto(i.valor)
  if (i.unidade === '%') return perc(i.valor)
  return num(i.valor)
}

function fmtMeta(i: Indicador): string | null {
  if (i.meta == null) return null
  if (i.unidade === 'R$') return brlCurto(i.meta)
  if (i.unidade === '%') return perc(i.meta)
  return num(i.meta)
}

export default function VisaoExecutivaPage() {
  useEffect(() => { document.title = 'Vizor - Gerencial - Visão Executiva' }, [])
  const acesso = useAcessoTela('executiva')
  const periodoCtl = usePeriodoGerencial()
  const { dados, carregando, erro, recarregar } = useDadosGerencial<Executiva>('/gerencial/executiva', periodoCtl.periodo, acesso.estado === 'liberado')

  if (acesso.estado === 'carregando') return <Carregando />
  if (acesso.estado === 'negado') return <SemAcesso />

  const funilDados = dados
    ? [
        { etapa: 'Criados', qtd: dados.funil.criados, valor: dados.funil.valorCriados },
        { etapa: 'Enviados', qtd: dados.funil.enviados, valor: dados.funil.valorEnviados },
        { etapa: 'Aprovados', qtd: dados.funil.aprovados, valor: dados.funil.valorAprovados },
        { etapa: 'Recusados', qtd: dados.funil.recusados, valor: dados.funil.valorRecusados },
      ]
    : []
  const coresFunil = ['#64748B', '#2563EB', '#0D9488', '#DC2626']

  return (
    <Stack gap="md">
      <GerencialCabecalho
        titulo="Visão Executiva"
        subtitulo="O que está acontecendo na empresa, com metas e comparação com o período anterior."
        periodoCtl={periodoCtl}
        tela="executiva"
      />

      {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} aoTentar={recarregar} /> : dados ? (
        <>
          {!dados.meta && (
            <Alert variant="light" color="gray" icon={<IconAlertTriangle size={16} />}>
              Sem meta cadastrada para este mês: os semáforos ficam cinza. Um administrador cadastra em{' '}
              <Anchor component={Link} href="/gerencial/metas">Gerencial → Metas</Anchor>.
              {' '}A meta vale para o mês completo; em intervalos livres não há comparação com meta.
            </Alert>
          )}

          <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="md">
            {dados.indicadores.map((i) => (
              <CartaoIndicador
                key={i.chave}
                rotulo={i.rotulo}
                valor={fmtIndicador(i)}
                semaforo={i.semaforo}
                variacaoPerc={i.variacaoPerc}
                inverso={i.sentido === 'menor'}
                detalhe={i.detalhe}
                meta={fmtMeta(i)}
              />
            ))}
          </SimpleGrid>

          <SimpleGrid cols={{ base: 1, lg: 3 }} spacing="md">
            <div style={{ gridColumn: 'span 2' }}>
              <CartaoSecao titulo="Faturamento acumulado × meta" descricao="Notas fiscais de saída autorizadas no período.">
                {dados.serieFaturamento.every((d) => d.valor === 0) ? <Vazio texto="Nenhuma nota de saída autorizada no período." /> : (
                  <ResponsiveContainer width="100%" height={280}>
                    <AreaChart data={dados.serieFaturamento.map((d) => ({ ...d, dia: d.data.slice(8, 10) + '/' + d.data.slice(5, 7) }))}>
                      <defs>
                        <linearGradient id="gFat" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0D9488" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                      <XAxis dataKey="dia" fontSize={11} interval="preserveStartEnd" />
                      <YAxis fontSize={11} tickFormatter={(v) => brlCurto(Number(v))} width={80} />
                      <Tooltip formatter={tt((v, n) => [brl(v), n])} />
                      <Legend />
                      <Area type="monotone" dataKey="acumulado" name="Faturado acumulado" stroke="#0D9488" fill="url(#gFat)" strokeWidth={2} />
                      {dados.meta && <Line type="monotone" dataKey="metaAcumulada" name="Meta acumulada" stroke="#F59E0B" strokeDasharray="6 4" dot={false} strokeWidth={2} />}
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CartaoSecao>
            </div>

            <CartaoSecao
              titulo="Alertas"
              descricao={`${dados.totalAlertas} item(ns) que pedem decisão`}
              extra={<Button component={Link} href="/gerencial/alertas" size="compact-xs" variant="subtle" rightSection={<IconChevronRight size={12} />}>Ver todos</Button>}
            >
              {dados.alertas.length === 0 ? <Vazio texto="Nenhum alerta no período." /> : (
                <Stack gap="xs">
                  {dados.alertas.map((a) => (
                    <Anchor key={a.id} component={Link} href={rotaDaTela(a.tela)} underline="never" c="inherit">
                      <Group gap="sm" wrap="nowrap" align="flex-start">
                        <ThemeIcon size="sm" radius="xl" variant="light" color={COR_GRAVIDADE[a.gravidade]} mt={2}>
                          <IconAlertTriangle size={12} />
                        </ThemeIcon>
                        <div>
                          <Text size="sm" fw={600}>{a.titulo}</Text>
                          <Text size="xs" c="dimmed">{a.detalhe}</Text>
                        </div>
                      </Group>
                    </Anchor>
                  ))}
                </Stack>
              )}
            </CartaoSecao>
          </SimpleGrid>

          <SimpleGrid cols={{ base: 1, lg: 3 }} spacing="md">
            <div style={{ gridColumn: 'span 2' }}>
              <CartaoSecao
                titulo="Funil de orçamentos"
                descricao={`Conversão em quantidade: ${perc(dados.funil.conversaoQtdPerc)} · em valor: ${perc(dados.funil.conversaoValorPerc)}`}
                extra={<Button component={Link} href="/gerencial/comercial" size="compact-xs" variant="subtle" rightSection={<IconChevronRight size={12} />}>Comercial</Button>}
              >
                {dados.funil.criados === 0 ? <Vazio texto="Nenhum orçamento criado no período." /> : (
                  <ResponsiveContainer width="100%" height={230}>
                    <BarChart data={funilDados} layout="vertical" margin={{ left: 10, right: 60 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.4} horizontal={false} />
                      <XAxis type="number" fontSize={11} />
                      <YAxis type="category" dataKey="etapa" fontSize={12} width={80} />
                      <Tooltip formatter={tt((v, _n, p) => [`${num(v)} orçamentos · ${brl((p.payload.valor as number))}`, 'Total'])} />
                      <Bar dataKey="qtd" radius={[0, 4, 4, 0]}>
                        {funilDados.map((_, i) => <Cell key={i} fill={coresFunil[i]} />)}
                        <LabelList dataKey="qtd" position="right" fontSize={12} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CartaoSecao>
            </div>

            <CartaoSecao titulo="Relatórios do PCP" descricao="Ferramentas gerenciais que continuam no PCP.">
              <Stack gap="xs">
                <Button component={Link} href="/pcp/gerencial/producao-mensal" variant="light" justify="space-between" leftSection={<IconReportAnalytics size={16} />} rightSection={<IconChevronRight size={14} />}>
                  Relatório Mensal de Produção
                </Button>
                <Button component={Link} href="/pcp/mapa-custo" variant="light" justify="space-between" leftSection={<IconDatabase size={16} />} rightSection={<IconChevronRight size={14} />}>
                  Mapa de Custos (RKW)
                </Button>
                <Button component={Link} href="/pcp/analise-gerencial" variant="light" justify="space-between" leftSection={<IconReportAnalytics size={16} />} rightSection={<IconChevronRight size={14} />}>
                  Análise Gerencial (RKW)
                </Button>
                <Group gap={6} mt={4}>
                  <Badge variant="dot" color="gray">Exigem acesso ao PCP</Badge>
                </Group>
              </Stack>
            </CartaoSecao>
          </SimpleGrid>
        </>
      ) : null}
    </Stack>
  )
}
