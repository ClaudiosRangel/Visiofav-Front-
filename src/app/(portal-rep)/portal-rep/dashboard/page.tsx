'use client'

/**
 * Dashboard do representante: orçamentos pendentes, funil do pipeline, comissões do mês,
 * últimos orçamentos, atividades recentes e visão geral de desempenho.
 */
import { useCallback } from 'react'
import { MOSTRAR_COMISSAO } from '@/lib/portal-rep-flags'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  Badge, Box, Card, Group, Paper, Progress, RingProgress, SimpleGrid, Stack, Text, ThemeIcon, UnstyledButton,
} from '@mantine/core'
import {
  IconBell, IconBox, IconBuildingFactory2, IconCircleCheckFilled, IconClipboardCheck, IconFileInvoice, IconFileText,
  IconPlus, IconTrendingUp, IconTruckDelivery,
} from '@tabler/icons-react'
import { usePortalRepDashboard } from '@/data/hooks/portal-rep-app/usePortalRepDashboard'
import { usePortalRepOrcamentos } from '@/data/hooks/portal-rep-app/usePortalRepOrcamentos'
import { usePortalRepNotificacoes } from '@/data/hooks/portal-rep-app/usePortalRepNotificacoes'
import { portalRepApi } from '@/data/hooks/portal-rep-app/portal-rep-api'
import { formatarData, formatarMoeda } from '@/components/portal-rep/formatters'
import { SkeletonCard } from '@/components/portal-rep/SkeletonCard'
import { PullToRefresh } from '@/components/portal-rep/PullToRefresh'
import type { StatusPedido, StatusSolicitacao } from '@/data/hooks/portal-rep-app/types'

const ETAPAS: Array<{ chave: StatusPedido; rotulo: string; cor: string; icone: React.ElementType }> = [
  { chave: 'ORCAMENTO', rotulo: 'Orçamento', cor: 'green', icone: IconFileText },
  { chave: 'PV', rotulo: 'PV (Pedido de Venda)', cor: 'blue', icone: IconFileInvoice },
  { chave: 'OP', rotulo: 'OP (Ordem de Produção)', cor: 'red', icone: IconClipboardCheck },
  { chave: 'PRODUCAO', rotulo: 'Produção', cor: 'grape', icone: IconBuildingFactory2 },
  { chave: 'EXPEDICAO', rotulo: 'Expedição', cor: 'orange', icone: IconTruckDelivery },
  { chave: 'ENTREGUE', rotulo: 'Entregue', cor: 'teal', icone: IconBox },
]

const STATUS_SOL: Record<StatusSolicitacao, { cor: string; rotulo: string }> = {
  PENDENTE: { cor: 'yellow', rotulo: 'Pendente' },
  EM_ORCAMENTO: { cor: 'indigo', rotulo: 'Em orçamento' },
  PRECIFICADA: { cor: 'blue', rotulo: 'Precificada' },
  CONVERTIDA: { cor: 'green', rotulo: 'Convertida' },
  RECUSADA: { cor: 'red', rotulo: 'Recusada' },
  CANCELADA: { cor: 'gray', rotulo: 'Cancelada' },
}

interface Estatisticas {
  total: number; enviados: number; emAndamento: number; aprovados: number; rejeitados: number; cancelados: number
  valorOrcado: number; valorAprovado: number; valorRejeitado: number; taxaConversao: number | null
}

function CartaoSecao({ titulo, subtitulo, acao, children }: { titulo: string; subtitulo?: string; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <Group justify="space-between" align="flex-start" mb="md" wrap="nowrap">
        <div>
          <Text fw={700} size="lg">{titulo}</Text>
          {subtitulo && <Text size="xs" c="dimmed">{subtitulo}</Text>}
        </div>
        {acao}
      </Group>
      {children}
    </Card>
  )
}

function FunilPipeline({ resumo, onAbrir }: { resumo: Record<StatusPedido, number>; onAbrir: () => void }) {
  const maior = Math.max(1, ...ETAPAS.map((e) => resumo[e.chave] ?? 0))
  return (
    <Box style={{ overflowX: 'auto' }}>
      <Group gap={0} wrap="nowrap" align="center" miw={760}>
        {ETAPAS.map((e, i) => {
          const qtd = resumo[e.chave] ?? 0
          const ativo = qtd > 0
          const proximoAtivo = i < ETAPAS.length - 1 && (resumo[ETAPAS[i + 1].chave] ?? 0) > 0
          return (
            <Group key={e.chave} gap={0} wrap="nowrap" style={{ flex: 1 }}>
              <UnstyledButton onClick={onAbrir} style={{ flex: 1 }}>
                <Paper withBorder p="sm" radius="md" style={{ transition: 'transform 150ms, box-shadow 150ms' }}
                  onMouseEnter={(ev) => { ev.currentTarget.style.transform = 'translateY(-2px)'; ev.currentTarget.style.boxShadow = 'var(--mantine-shadow-sm)' }}
                  onMouseLeave={(ev) => { ev.currentTarget.style.transform = 'none'; ev.currentTarget.style.boxShadow = 'none' }}>
                  <Group justify="space-between" mb={6}>
                    <ThemeIcon variant="light" color={e.cor} radius="md" size={30}><e.icone size={17} /></ThemeIcon>
                    <Box w={8} h={8} style={{ borderRadius: '50%', background: `var(--mantine-color-${e.cor}-6)` }} />
                  </Group>
                  <Text size="xs" fw={600} lineClamp={1}>{e.rotulo}</Text>
                  <Text fw={800} size="lg">{qtd}</Text>
                  <Progress value={(qtd / maior) * 100} color={e.cor} size="sm" radius="xl" mt={4} />
                </Paper>
              </UnstyledButton>
              {i < ETAPAS.length - 1 && (
                <Box w={26} style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                  <Box style={{ flex: 1, height: 2, background: ativo || proximoAtivo ? 'var(--mantine-color-green-6)' : 'var(--mantine-color-gray-3)' }} />
                  <Box w={8} h={8} style={{ borderRadius: '50%', background: ativo || proximoAtivo ? 'var(--mantine-color-green-6)' : 'var(--mantine-color-gray-4)' }} />
                  <Box style={{ flex: 1, height: 2, background: proximoAtivo ? 'var(--mantine-color-green-6)' : 'var(--mantine-color-gray-3)' }} />
                </Box>
              )}
            </Group>
          )
        })}
      </Group>
    </Box>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const { orcamentosPendentes, pipelineSummary, comissaoMes, orcamentosQuery, pipelineQuery, comissaoQuery } = usePortalRepDashboard()
  const ultimos = usePortalRepOrcamentos()
  const atividades = usePortalRepNotificacoes({ page: 1, pageSize: 6 })
  const stats = useQuery({
    queryKey: ['portal-rep-dashboard', 'estatisticas'],
    queryFn: async () => (await portalRepApi.get<Estatisticas>('/acompanhamento/estatisticas')).data,
  })

  const handleRefresh = useCallback(async () => {
    await Promise.all([orcamentosQuery.refetch(), pipelineQuery.refetch(), comissaoQuery.refetch(), ultimos.refetch(), atividades.refetch(), stats.refetch()])
  }, [orcamentosQuery, pipelineQuery, comissaoQuery, ultimos, atividades, stats])

  const projetada = comissaoMes?.projetada ?? 0
  const realizada = comissaoMes?.realizada ?? 0
  const percRealizada = projetada > 0 ? Math.min(100, (realizada / projetada) * 100) : 0
  const listaUltimos = [...(ultimos.data ?? [])].sort((a, b) => +new Date(b.criadoEm) - +new Date(a.criadoEm)).slice(0, 5)
  const listaAtividades = atividades.data?.notificacoes ?? []
  const s = stats.data

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <Stack gap="md" p={{ base: 'sm', md: 0 }}>
        {/* Orçamentos pendentes */}
        {orcamentosQuery.isLoading ? <SkeletonCard lines={2} /> : (
          <Card style={{ borderLeft: '4px solid var(--mantine-color-green-6)', cursor: 'pointer' }} className="portal-rep-touchable"
            onClick={() => router.push('/portal-rep/orcamentos')}>
            <Group justify="space-between" align="flex-start" wrap="nowrap">
              <div>
                <Text fw={700} size="lg">Orçamentos Pendentes</Text>
                <Text size="xs" c="dimmed">Solicitações aguardando o Comercial</Text>
                <Text fw={800} c="green.7" mt="sm" style={{ fontSize: 44, lineHeight: 1 }}>{orcamentosPendentes ?? 0}</Text>
                <Text size="sm" c="dimmed" mt={4}>Aguardando aprovação / resposta</Text>
              </div>
              <Stack align="flex-end" gap="sm">
                <Badge variant="outline" color="gray" leftSection={<IconTrendingUp size={12} />}>Em orçamento</Badge>
                <ThemeIcon size={52} radius="md" variant="light" color="green"><IconFileText size={28} /></ThemeIcon>
              </Stack>
            </Group>
          </Card>
        )}

        {/* Pipeline */}
        {pipelineQuery.isLoading ? <SkeletonCard lines={4} /> : (
          <CartaoSecao titulo="Pipeline de Vendas" subtitulo="Seus pedidos em cada etapa, do orçamento à entrega"
            acao={<Badge component={Link} href="/portal-rep/pipeline" variant="light" style={{ cursor: 'pointer' }}>Ver pipeline</Badge>}>
            {pipelineSummary && <FunilPipeline resumo={pipelineSummary} onAbrir={() => router.push('/portal-rep/pipeline')} />}
          </CartaoSecao>
        )}

        <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
          {/* Comissões */}
          {!MOSTRAR_COMISSAO ? null : comissaoQuery.isLoading ? <SkeletonCard lines={3} /> : (
            <CartaoSecao titulo="Comissões do Mês"
              acao={<Badge component={Link} href="/portal-rep/comissoes" variant="light" style={{ cursor: 'pointer' }}>Detalhes</Badge>}>
              <SimpleGrid cols={2} spacing="sm">
                <Paper p="md" radius="md" bg="gray.0">
                  <Group justify="space-between" mb={4}>
                    <Text size="sm" c="dimmed">Projetada</Text>
                    <IconTrendingUp size={18} color="var(--mantine-color-green-6)" />
                  </Group>
                  <Text fw={800} size="xl">{formatarMoeda(projetada)}</Text>
                  <Text size="xs" c="dimmed">Aguardando aprovação / recebimento</Text>
                </Paper>
                <Paper p="md" radius="md" bg="gray.0">
                  <Group justify="space-between" mb={4}>
                    <Text size="sm" c="dimmed">Realizada</Text>
                    <Badge size="sm" color="green" variant="light" leftSection={<IconCircleCheckFilled size={12} />}>Realizado</Badge>
                  </Group>
                  <Text fw={800} size="xl">{formatarMoeda(realizada)}</Text>
                  <Progress value={percRealizada} color="green" size="sm" radius="xl" mt={8} />
                </Paper>
              </SimpleGrid>
            </CartaoSecao>
          )}

          {/* Últimos orçamentos */}
          <CartaoSecao titulo="Últimos Orçamentos"
            acao={<Badge component={Link} href="/portal-rep/orcamentos/novo" color="green" variant="filled" leftSection={<IconPlus size={12} />} style={{ cursor: 'pointer' }}>Novo</Badge>}>
            {ultimos.isLoading ? <SkeletonCard lines={3} /> : listaUltimos.length === 0 ? (
              <Text size="sm" c="dimmed">Nenhuma solicitação ainda.</Text>
            ) : (
              <Stack gap={0}>
                {listaUltimos.map((o, i) => {
                  const st = STATUS_SOL[o.status] ?? { cor: 'gray', rotulo: o.status }
                  return (
                    <UnstyledButton key={o.id} onClick={() => router.push(`/portal-rep/orcamentos/${o.id}`)}
                      className="portal-busca-item" style={{ borderTop: i ? '1px solid var(--mantine-color-gray-2)' : undefined }}>
                      <Group justify="space-between" wrap="nowrap" py={8} px={4}>
                        <Box style={{ minWidth: 0 }}>
                          <Text size="sm" fw={600} truncate="end">{o.clienteNome || 'Cliente'}</Text>
                          <Text size="xs" c="dimmed" truncate="end">{o.tipoEmbalagem} — Qtd: {Number(o.quantidade || 0).toLocaleString('pt-BR')}</Text>
                        </Box>
                        <Badge color={st.cor} variant="light" size="sm" style={{ flexShrink: 0 }}>{st.rotulo}</Badge>
                      </Group>
                    </UnstyledButton>
                  )
                })}
              </Stack>
            )}
          </CartaoSecao>

          {/* Atividades recentes */}
          <CartaoSecao titulo="Atividades Recentes" subtitulo="Avisos do Comercial sobre seus orçamentos"
            acao={<Badge component={Link} href="/portal-rep/notificacoes" variant="light" style={{ cursor: 'pointer' }}>Ver todas</Badge>}>
            {atividades.isLoading ? <SkeletonCard lines={3} /> : listaAtividades.length === 0 ? (
              <Text size="sm" c="dimmed">Sem atividades recentes.</Text>
            ) : (
              <Stack gap="sm">
                {listaAtividades.map((n) => (
                  <Group key={n.id} gap="sm" wrap="nowrap" align="flex-start">
                    <ThemeIcon size={30} radius="xl" variant="light" color={n.lida ? 'gray' : 'green'}><IconBell size={16} /></ThemeIcon>
                    <Box style={{ flex: 1, minWidth: 0 }}>
                      <Group justify="space-between" wrap="nowrap" gap="xs">
                        <Text size="sm" fw={n.lida ? 500 : 700} truncate="end">{n.titulo}</Text>
                        <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>{formatarData(n.criadoEm)}</Text>
                      </Group>
                      <Text size="xs" c="dimmed" lineClamp={2}>{n.mensagem}</Text>
                    </Box>
                  </Group>
                ))}
              </Stack>
            )}
          </CartaoSecao>

          {/* Desempenho */}
          <CartaoSecao titulo="Visão Geral de Desempenho" subtitulo="Seus orçamentos: enviados, aprovados e rejeitados"
            acao={<Badge component={Link} href="/portal-rep/acompanhamento" variant="light" style={{ cursor: 'pointer' }}>Acompanhamento</Badge>}>
            {stats.isLoading ? <SkeletonCard lines={3} /> : !s ? (
              <Text size="sm" c="dimmed">Sem dados no período.</Text>
            ) : (
              <Group align="center" wrap="nowrap" gap="lg">
                <RingProgress
                  size={130} thickness={12} roundCaps
                  sections={[{ value: s.taxaConversao ?? 0, color: 'green' }]}
                  label={<Stack gap={0} align="center"><Text fw={800} size="xl">{s.taxaConversao == null ? '—' : `${s.taxaConversao}%`}</Text><Text size="10px" c="dimmed">conversão</Text></Stack>}
                />
                <Stack gap={8} style={{ flex: 1 }}>
                  {[
                    { rotulo: 'Enviados ao cliente', valor: s.enviados, cor: 'blue' },
                    { rotulo: 'Aprovados', valor: s.aprovados, cor: 'green', extra: formatarMoeda(s.valorAprovado) },
                    { rotulo: 'Rejeitados', valor: s.rejeitados, cor: 'red', extra: formatarMoeda(s.valorRejeitado) },
                    { rotulo: 'Em andamento', valor: s.emAndamento, cor: 'gray' },
                  ].map((l) => (
                    <div key={l.rotulo}>
                      <Group justify="space-between" gap="xs">
                        <Text size="xs">{l.rotulo}</Text>
                        <Text size="xs" fw={700}>{l.valor}{l.extra ? ` · ${l.extra}` : ''}</Text>
                      </Group>
                      <Progress value={s.total ? (l.valor / s.total) * 100 : 0} color={l.cor} size="sm" radius="xl" />
                    </div>
                  ))}
                </Stack>
              </Group>
            )}
          </CartaoSecao>
        </SimpleGrid>
      </Stack>
    </PullToRefresh>
  )
}
