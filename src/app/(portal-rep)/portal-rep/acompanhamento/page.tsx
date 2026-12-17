'use client'

/**
 * Acompanhamento do representante (reunião 02/02/2026): em que etapa está cada orçamento
 * (cálculo, validação, Comercial, pré-impressão, cliente, pedido, produção), o valor de venda e,
 * no topo, as estatísticas de enviados, aprovados e rejeitados com os motivos.
 */
import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Anchor, Badge, Button, Card, Collapse, Group, Loader, Paper, SimpleGrid, Stack, Text } from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { IconCheck, IconCircle, IconCircleDot, IconMessage, IconX } from '@tabler/icons-react'
import ChatRepresentante from '@/components/comercial/ChatRepresentante'
import type { ResumoChat } from '@/components/comercial/chat-api'
import { apiConversaRep } from '@/components/portal-rep/ConversasPortalRep'
import { portalRepApi } from '@/data/hooks/portal-rep-app/portal-rep-api'
import { formatarData, formatarMoeda } from '@/components/portal-rep/formatters'

interface Estagio { chave: string; rotulo: string; situacao: 'CONCLUIDO' | 'ATUAL' | 'PENDENTE' | 'ENCERRADO' }
interface Item {
  id: string
  criadoEm: string
  clienteNome: string | null
  descricao: string | null
  quantidade: number | null
  numeroOrcamento: number | null
  numeroPedidoProposta?: number | null
  pedidoVendaId: string | null
  fluxo: {
    estagios: Estagio[]
    etapaAtual: { chave: string; rotulo: string }
    desfecho: 'EM_ANDAMENTO' | 'APROVADO' | 'REJEITADO' | 'CANCELADO'
    motivo: string | null
    valor: number | null
    preImpressao: Array<{ etapa: string; status: string }> | null
  }
}
interface Estatisticas {
  total: number; enviados: number; emAndamento: number; aprovados: number; rejeitados: number; cancelados: number
  valorOrcado: number; valorAprovado: number; valorRejeitado: number; taxaConversao: number | null
  motivos: Array<{ motivo: string; quantidade: number }>
}

const DESFECHO: Record<Item['fluxo']['desfecho'], { cor: string; rotulo: string }> = {
  EM_ANDAMENTO: { cor: 'blue', rotulo: 'Em andamento' },
  APROVADO: { cor: 'teal', rotulo: 'Aprovado' },
  REJEITADO: { cor: 'red', rotulo: 'Rejeitado' },
  CANCELADO: { cor: 'gray', rotulo: 'Cancelado' },
}
const ETAPA_PRE: Record<string, string> = { MOCKUP: 'Mockup', ARTE: 'Arte', PADRAO: 'Padrão', FICHA_TECNICA: 'Ficha técnica' }
const STATUS_PRE: Record<string, string> = { PENDENTE: 'pendente', EM_ANDAMENTO: 'em andamento', CONCLUIDA: 'concluída' }

function Passo({ e }: { e: Estagio }) {
  const cor = e.situacao === 'CONCLUIDO' ? 'teal' : e.situacao === 'ATUAL' ? 'blue' : e.situacao === 'ENCERRADO' ? 'red' : 'gray'
  const Icone = e.situacao === 'CONCLUIDO' ? IconCheck : e.situacao === 'ATUAL' ? IconCircleDot : e.situacao === 'ENCERRADO' ? IconX : IconCircle
  return (
    <Group gap={4} wrap="nowrap">
      <Icone size={14} color={`var(--mantine-color-${cor}-6)`} />
      <Text size="xs" c={e.situacao === 'PENDENTE' ? 'dimmed' : undefined} fw={e.situacao === 'ATUAL' ? 700 : 400}>{e.rotulo}</Text>
    </Group>
  )
}

function ChatDoItem({ solicitacaoId, onAtualizou }: { solicitacaoId: string; onAtualizou: () => void }) {
  const api = useMemo(() => apiConversaRep(solicitacaoId), [solicitacaoId])
  return <ChatRepresentante meuTipo="REPRESENTANTE" api={api} onAtualizou={onAtualizou} />
}

export default function AcompanhamentoPage() {
  const [chatAberto, setChatAberto] = useState<string | null>(null)
  const qc = useQueryClient()
  // Mesma chave do botão de conversas: o contador fica em sincronia nos dois lugares.
  const resumoChat = useQuery({
    queryKey: ['chat-rep-resumo', 'REPRESENTANTE'],
    queryFn: async () => (await portalRepApi.get<ResumoChat>('/acompanhamento/mensagens/resumo')).data,
    refetchInterval: 30_000,
  })
  const naoLidasDe = (id: string) => resumoChat.data?.conversas.find((c) => c.solicitacaoId === id)?.naoLidas ?? 0
  const atualizarResumo = useCallback(() => { void qc.invalidateQueries({ queryKey: ['chat-rep-resumo', 'REPRESENTANTE'] }) }, [qc])
  const [periodo, setPeriodo] = useState<[Date | null, Date | null]>([null, null])
  const params = useMemo(() => ({
    ...(periodo[0] ? { de: periodo[0].toISOString() } : {}),
    ...(periodo[1] ? { ate: periodo[1].toISOString() } : {}),
  }), [periodo])

  const lista = useQuery({
    queryKey: ['portal-rep-acompanhamento', params],
    queryFn: async () => (await portalRepApi.get<Item[]>('/acompanhamento', { params })).data,
  })
  const stats = useQuery({
    queryKey: ['portal-rep-acompanhamento-stats', params],
    queryFn: async () => (await portalRepApi.get<Estatisticas>('/acompanhamento/estatisticas', { params })).data,
  })
  const s = stats.data

  return (
    <Stack gap="md">
      <DatePickerInput type="range" label="Período" placeholder="Todos" clearable valueFormat="DD/MM/YYYY"
        value={periodo} onChange={(v) => setPeriodo(v as [Date | null, Date | null])} maw={320} />

      {stats.isLoading ? <Loader size="sm" /> : s && (
        <>
          <SimpleGrid cols={{ base: 2, sm: 4 }}>
            <Card withBorder><Text size="xs" c="dimmed">Enviados ao cliente</Text><Text fw={700} size="xl">{s.enviados}</Text></Card>
            <Card withBorder><Text size="xs" c="dimmed">Aprovados</Text><Text fw={700} size="xl" c="teal">{s.aprovados}</Text><Text size="xs">{formatarMoeda(s.valorAprovado)}</Text></Card>
            <Card withBorder><Text size="xs" c="dimmed">Rejeitados</Text><Text fw={700} size="xl" c="red">{s.rejeitados}</Text><Text size="xs">{formatarMoeda(s.valorRejeitado)}</Text></Card>
            <Card withBorder><Text size="xs" c="dimmed">Conversão</Text><Text fw={700} size="xl">{s.taxaConversao == null ? '—' : `${s.taxaConversao}%`}</Text><Text size="xs">{s.emAndamento} em andamento</Text></Card>
          </SimpleGrid>
          {s.motivos.length > 0 && (
            <Paper withBorder p="sm">
              <Text fw={600} size="sm" mb={4}>Por que perdemos</Text>
              <Stack gap={2}>
                {s.motivos.map((m) => (
                  <Group key={m.motivo} justify="space-between"><Text size="sm">{m.motivo}</Text><Badge variant="light" color="red">{m.quantidade}</Badge></Group>
                ))}
              </Stack>
            </Paper>
          )}
        </>
      )}

      {lista.isLoading ? <Loader size="sm" /> : (lista.data ?? []).length === 0 ? (
        <Text c="dimmed" size="sm">Nenhum orçamento no período.</Text>
      ) : (
        <Stack gap="sm">
          {(lista.data ?? []).map((i) => {
            const d = DESFECHO[i.fluxo.desfecho]
            return (
              <Paper key={i.id} withBorder p="md">
                <Group justify="space-between" align="flex-start" wrap="nowrap">
                  <div style={{ minWidth: 0 }}>
                    <Text fw={600} truncate="end">{i.clienteNome || 'Cliente'}{i.numeroPedidoProposta ? ` · Proposta ${i.numeroPedidoProposta}` : ''}{i.numeroOrcamento ? ` · Orçamento ${i.numeroOrcamento}` : ''}</Text>
                    <Text size="xs" c="dimmed">{i.descricao}{i.quantidade ? ` · ${i.quantidade.toLocaleString('pt-BR')} un` : ''} · {formatarData(i.criadoEm)}</Text>
                  </div>
                  <Stack gap={2} align="flex-end">
                    <Badge color={d.cor} variant="light">{i.fluxo.desfecho === 'EM_ANDAMENTO' ? i.fluxo.etapaAtual.rotulo : d.rotulo}</Badge>
                    {i.fluxo.valor != null && <Text fw={700}>{formatarMoeda(i.fluxo.valor)}</Text>}
                  </Stack>
                </Group>
                <Group gap="md" mt="xs" wrap="wrap">{i.fluxo.estagios.map((e) => <Passo key={e.chave} e={e} />)}</Group>
                {i.fluxo.preImpressao && i.fluxo.preImpressao.length > 0 && (
                  <Text size="xs" c="dimmed" mt={4}>
                    Pré-impressão: {i.fluxo.preImpressao.map((p) => `${ETAPA_PRE[p.etapa] ?? p.etapa} (${STATUS_PRE[p.status] ?? p.status})`).join(' · ')}
                  </Text>
                )}
                {i.fluxo.motivo && <Text size="sm" c="red" mt={4}>Motivo: {i.fluxo.motivo}</Text>}
                <Group gap="md" mt="xs">
                  {i.pedidoVendaId && <Anchor component={Link} href={`/portal-rep/pipeline/${i.pedidoVendaId}`} size="sm">Ver linha do tempo da produção</Anchor>}
                  <Button size="compact-xs" variant={naoLidasDe(i.id) > 0 ? 'filled' : 'light'} color={naoLidasDe(i.id) > 0 ? 'red' : undefined}
                    leftSection={<IconMessage size={14} />}
                    rightSection={naoLidasDe(i.id) > 0 ? <Badge size="xs" color="white" c="red" variant="filled" circle>{naoLidasDe(i.id)}</Badge> : undefined}
                    onClick={() => setChatAberto(chatAberto === i.id ? null : i.id)}>
                    {naoLidasDe(i.id) > 0 ? 'Nova mensagem do Comercial' : 'Conversar com o Comercial'}
                  </Button>
                </Group>
                <Collapse in={chatAberto === i.id} mt="xs">{chatAberto === i.id && <ChatDoItem solicitacaoId={i.id} onAtualizou={atualizarResumo} />}</Collapse>
              </Paper>
            )
          })}
        </Stack>
      )}
    </Stack>
  )
}
