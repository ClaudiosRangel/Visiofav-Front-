'use client'
/**
 * Aba "Produção" da OP: visão geral do que ocorreu — por onde passou, tempo real x previsto,
 * aproveitamento (perdas), paradas e ocorrências. Consome GET /pcp/ordens-producao/:opId/resumo-producao.
 */
import { useEffect, useState } from 'react'
import { Badge, Center, Group, Loader, Paper, SimpleGrid, Stack, Table, Text, Timeline, Tooltip } from '@mantine/core'
import { api } from '@/lib/api'
import { rotuloPlano } from '@/lib/plano-rotulo'

type Avaliacao = 'NO_TEMPO' | 'ACIMA' | 'ABAIXO' | 'SEM_DADOS'
interface EtapaResumo {
  id: string; sequencia: number; descricao: string; centro: string | null; status: string
  inicio: string | null; fim: string | null
  previstoMinutos: number; realMinutos: number | null; paradoMinutos: number
  desvioPercent: number | null; avaliacaoTempo: Avaliacao
  produzido: number; perda: number; aproveitamentoPercent: number | null
  paradas: number; motivosParada: Array<{ motivo: string; vezes: number; minutos: number }>
  motivosPerda: Array<{ motivo: string; quantidade: number }>
  operadores: string[]; concluidaPor: string | null
}
interface Resumo {
  op: {
    status: string; quantidadePlanejada: number; inicio: string | null; fim: string | null; duracaoMinutos: number | null
    entregaPrevista: string | null; entregaOriginal: string | null; vezesPostergada: number; concluidaNoPrazo: boolean | null
  }
  totais: {
    etapas: number; etapasConcluidas: number; previstoMinutos: number; realMinutos: number; paradoMinutos: number
    desvioPercent: number | null; avaliacaoTempo: Avaliacao; produzidoUltimaEtapa: number; perda: number
    aproveitamentoPercent: number | null; paradas: number; etapasAcimaDoTempo: number
  }
  ocorrencias: Array<{ data: string; tipo: string; descricao: string; usuario: string | null }>
  etapas: EtapaResumo[]
}

const AVAL: Record<Avaliacao, { cor: string; texto: string }> = {
  NO_TEMPO: { cor: 'green', texto: 'No tempo' },
  ACIMA: { cor: 'red', texto: 'Acima do tempo' },
  ABAIXO: { cor: 'teal', texto: 'Abaixo do tempo' },
  SEM_DADOS: { cor: 'gray', texto: 'Sem dados' },
}
const dt = (s: string | null) => (s ? new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')
const dia = (s: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—')
function hm(min: number | null): string {
  if (min == null) return '—'
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${m} min`
}
const n = (v: number) => v.toLocaleString('pt-BR')
const MOTIVO: Record<string, string> = {
  MANUTENCAO: 'Manutenção', FALTA_MATERIAL: 'Falta de material', ACERTO_MAQUINA: 'Acerto de máquina', TROCA_TURNO: 'Troca de turno', OUTRO: 'Outro',
  ACERTO: 'Acerto', REFUGO: 'Refugo', DEFEITO: 'Defeito', APARA: 'Apara',
}

function Card({ titulo, valor, detalhe, cor }: { titulo: string; valor: string; detalhe?: string; cor?: string }) {
  return (
    <Paper withBorder p="sm">
      <Text size="xs" c="dimmed">{titulo}</Text>
      <Text fw={700} size="lg" c={cor}>{valor}</Text>
      {detalhe && <Text size="xs" c="dimmed">{detalhe}</Text>}
    </Paper>
  )
}

export default function ResumoProducaoOp({ opId, atualizacao }: { opId: string; atualizacao?: number }) {
  const [r, setR] = useState<Resumo | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    api.get<Resumo>(`/pcp/ordens-producao/${opId}/resumo-producao`)
      .then(({ data }) => { if (ativo) { setR(data); setErro(null) } })
      .catch((e) => { if (ativo) setErro(e?.response?.data?.message || 'Não foi possível carregar o resumo da produção.') })
      .finally(() => { if (ativo) setCarregando(false) })
    return () => { ativo = false }
  }, [opId, atualizacao])

  if (carregando) return <Center py="lg"><Loader size="sm" /></Center>
  if (erro) return <Text c="red" ta="center">{erro}</Text>
  if (!r) return null

  const t = r.totais
  const prazo = r.op.concluidaNoPrazo == null
    ? { valor: r.op.status === 'CONCLUIDA' ? 'Sem data de entrega' : 'Em produção', cor: undefined }
    : r.op.concluidaNoPrazo ? { valor: 'No prazo', cor: 'green' } : { valor: 'Fora do prazo', cor: 'red' }

  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 2, sm: 3, lg: 6 }}>
        <Card
          titulo="Andamento"
          valor={`${t.etapasConcluidas}/${t.etapas} etapas`}
          detalhe={r.op.inicio ? `${dia(r.op.inicio)} → ${r.op.fim ? dia(r.op.fim) : 'em curso'}` : 'Não iniciada'}
        />
        <Card
          titulo="Entrega"
          valor={prazo.valor}
          cor={prazo.cor}
          detalhe={`Prevista ${dia(r.op.entregaPrevista)}${r.op.vezesPostergada ? ` · adiada ${r.op.vezesPostergada}x` : ''}`}
        />
        <Card
          titulo="Tempo (etapas concluídas)"
          valor={AVAL[t.avaliacaoTempo].texto}
          cor={AVAL[t.avaliacaoTempo].cor}
          detalhe={`Real ${hm(t.realMinutos)} · previsto ${hm(t.previstoMinutos)}${t.desvioPercent != null ? ` (${t.desvioPercent > 0 ? '+' : ''}${t.desvioPercent}%)` : ''}`}
        />
        <Card
          titulo="Aproveitamento"
          valor={t.aproveitamentoPercent != null ? `${t.aproveitamentoPercent}%` : '—'}
          cor={t.aproveitamentoPercent != null && t.aproveitamentoPercent < 95 ? 'orange' : undefined}
          detalhe={`Perda total ${n(t.perda)}`}
        />
        <Card
          titulo="Produzido (última etapa)"
          valor={n(t.produzidoUltimaEtapa)}
          detalhe={`Planejado ${n(r.op.quantidadePlanejada)}`}
        />
        <Card
          titulo="Paradas"
          valor={String(t.paradas)}
          cor={t.paradas > 0 ? 'orange' : undefined}
          detalhe={`Tempo parado ${hm(t.paradoMinutos)}`}
        />
      </SimpleGrid>

      <Paper withBorder p="sm">
        <Text fw={600} mb="xs">Por onde passou</Text>
        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Etapa / máquina</Table.Th>
              <Table.Th>Início → fim</Table.Th>
              <Table.Th>Tempo</Table.Th>
              <Table.Th>Produzido</Table.Th>
              <Table.Th>Perda</Table.Th>
              <Table.Th>Paradas</Table.Th>
              <Table.Th>Operador / concluída por</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {r.etapas.map((e) => (
              <Table.Tr key={e.id}>
                <Table.Td>
                  <Text size="sm" fw={500}>{e.sequencia}. {rotuloPlano(e.descricao)}</Text>
                  <Text size="xs" c="dimmed">{e.centro || '—'}</Text>
                </Table.Td>
                <Table.Td>
                  <Text size="xs">{dt(e.inicio)} → {e.fim ? dt(e.fim) : e.inicio ? 'em curso' : '—'}</Text>
                  <Badge size="xs" variant="light" color={e.status === 'CONCLUIDA' ? 'green' : e.status === 'PENDENTE' ? 'gray' : 'orange'}>{e.status}</Badge>
                </Table.Td>
                <Table.Td>
                  <Text size="xs">Real {hm(e.realMinutos)} · prev. {hm(e.previstoMinutos)}</Text>
                  {e.avaliacaoTempo !== 'SEM_DADOS' && (
                    <Badge size="xs" variant="light" color={AVAL[e.avaliacaoTempo].cor}>
                      {AVAL[e.avaliacaoTempo].texto}{e.desvioPercent != null ? ` ${e.desvioPercent > 0 ? '+' : ''}${e.desvioPercent}%` : ''}
                    </Badge>
                  )}
                </Table.Td>
                <Table.Td><Text size="sm">{n(e.produzido)}</Text></Table.Td>
                <Table.Td>
                  <Tooltip label={e.motivosPerda.map((m) => `${MOTIVO[m.motivo] ?? m.motivo}: ${n(m.quantidade)}`).join(' · ') || 'Sem perdas'} disabled={!e.perda}>
                    <Text size="sm" c={e.perda > 0 ? 'red' : undefined}>
                      {n(e.perda)}{e.aproveitamentoPercent != null && e.perda > 0 ? ` (${e.aproveitamentoPercent}% aprov.)` : ''}
                    </Text>
                  </Tooltip>
                </Table.Td>
                <Table.Td>
                  {e.paradas > 0 ? (
                    <Tooltip label={e.motivosParada.map((m) => `${MOTIVO[m.motivo] ?? m.motivo}: ${m.vezes}x, ${hm(m.minutos)}`).join(' · ')}>
                      <Text size="sm" c="orange">{e.paradas} · {hm(e.paradoMinutos)}</Text>
                    </Tooltip>
                  ) : <Text size="sm" c="dimmed">—</Text>}
                </Table.Td>
                <Table.Td>
                  <Text size="xs">{e.operadores.join(', ') || '—'}</Text>
                  {e.concluidaPor && <Text size="xs" c="dimmed">Concluída por {e.concluidaPor}</Text>}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Paper>

      <Paper withBorder p="sm">
        <Group justify="space-between" mb="xs">
          <Text fw={600}>Ocorrências</Text>
          <Text size="xs" c="dimmed">{r.ocorrencias.length} registro(s)</Text>
        </Group>
        {r.ocorrencias.length === 0 ? (
          <Text size="sm" c="dimmed">Nenhuma ocorrência: sem retornos de etapa, trocas de máquina, alterações de entrega ou cancelamentos.</Text>
        ) : (
          <Timeline bulletSize={14} lineWidth={2}>
            {r.ocorrencias.map((o, i) => (
              <Timeline.Item key={i} title={<Text size="sm" fw={600}>{o.tipo}</Text>}>
                <Text size="xs" c="dimmed">{dt(o.data)}{o.usuario ? ` · ${o.usuario}` : ''}</Text>
                <Text size="sm">{o.descricao}</Text>
              </Timeline.Item>
            ))}
          </Timeline>
        )}
      </Paper>
    </Stack>
  )
}
