'use client'
/**
 * Pedido/Proposta > Liberar entregas. O Comercial libera a programação de entrega para o PCP (gera ou
 * amplia a OP) e para o Faturamento, toda de uma vez ou só as entregas escolhidas, com saldo por entrega.
 * Consome GET/POST /orcamento-grafico/pedidos-proposta/:id/liberacoes.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert, Badge, Button, Checkbox, Group, Loader, Modal, NumberInput, PasswordInput, SegmentedControl, Stack, Table,
  Tabs, Text, Textarea,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

type Destino = 'PCP' | 'FATURAMENTO'
interface Linha {
  chave: string; data: string; porMes: boolean; variacao: { sigla: string; descricao: string } | null
  programado: number; liberadoPcp: number; liberadoFaturamento: number; saldoPcp: number; saldoFaturamento: number
}
interface Situacao {
  fracionada: boolean; liberadoPcp: boolean; variosItens: boolean
  linhas: Linha[]
  totais: { programado: number; liberadoPcp: number; liberadoFaturamento: number; produzido: number }
  ops: Array<{ id: string; numero: number; status: string; quantidade: number; produzido: number; iniciada: boolean }>
  historico: Array<{ id: string; destino: string; data: string; porMes: boolean; sigla: string | null; descricao: string | null; quantidade: number; usuario: string | null; autorizadoPor: string | null; justificativa: string | null; criadoEm: string }>
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const rotuloData = (data: string, porMes: boolean) => {
  const [a, m, d] = data.split('-')
  return porMes ? `${MESES[Number(m) - 1]}/${a}` : `${d}/${m}/${a}`
}
const fmt = (n: number) => n.toLocaleString('pt-BR')

export default function LiberacaoEntregasModal({
  pedidoId, aberto, onFechar, onLiberado,
}: { pedidoId: string; aberto: boolean; onFechar: () => void; onLiberado: () => void }) {
  const [sit, setSit] = useState<Situacao | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [destino, setDestino] = useState<Destino>('PCP')
  const [modo, setModo] = useState<'TODAS' | 'ESCOLHER'>('TODAS')
  const [marcadas, setMarcadas] = useState<Record<string, number | ''>>({})
  const [senha, setSenha] = useState('')
  const [pin, setPin] = useState('')
  const [justificativa, setJustificativa] = useState('')
  const [pedePin, setPedePin] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const { data } = await api.get<Situacao>(`/orcamento-grafico/pedidos-proposta/${pedidoId}/liberacoes`)
      setSit(data)
      if (data.liberadoPcp) setDestino((d) => d)
    } catch (e) {
      notifications.show({ color: 'red', message: (e as { response?: { data?: { message?: string } } }).response?.data?.message || 'Não foi possível carregar a programação.' })
    } finally {
      setCarregando(false)
    }
  }, [pedidoId])

  useEffect(() => {
    if (aberto) { setMarcadas({}); setSenha(''); setPin(''); setJustificativa(''); setPedePin(false); setModo('TODAS'); void carregar() }
  }, [aberto, carregar])

  const saldo = (l: Linha) => (destino === 'PCP' ? l.saldoPcp : l.saldoFaturamento)
  const linhasComSaldo = useMemo(() => (sit?.linhas ?? []).filter((l) => saldo(l) > 0), [sit, destino]) // eslint-disable-line react-hooks/exhaustive-deps
  const totalSelecionado = modo === 'TODAS'
    ? linhasComSaldo.reduce((s, l) => s + saldo(l), 0)
    : Object.entries(marcadas).reduce((s, [, q]) => s + (typeof q === 'number' ? q : 0), 0)
  const parcialBloqueado = destino === 'PCP' && !!sit?.variosItens && modo === 'ESCOLHER'

  async function liberar() {
    setEnviando(true)
    try {
      const corpo = {
        destino,
        ...(modo === 'TODAS'
          ? { todas: true }
          : { entregas: Object.entries(marcadas).filter(([, q]) => typeof q === 'number' && q > 0).map(([chave, quantidade]) => ({ chave, quantidade: quantidade as number })) }),
        ...(senha ? { senha } : {}),
        ...(pin ? { pin } : {}),
        ...(justificativa.trim() ? { justificativa: justificativa.trim() } : {}),
      }
      const { data } = await api.post<{ mensagem: string; situacao: Situacao }>(`/orcamento-grafico/pedidos-proposta/${pedidoId}/liberacoes`, corpo)
      notifications.show({ color: 'green', title: 'Liberado', message: data.mensagem })
      setSit(data.situacao); setMarcadas({}); setPin(''); setJustificativa(''); setPedePin(false)
      onLiberado()
    } catch (e) {
      const d = (e as { response?: { data?: { message?: string; code?: string; fasesPendentes?: Array<{ motivo: string }> } } }).response?.data
      if (d?.code === 'PIN_OBRIGATORIO' || d?.code === 'PIN_INVALIDO' || d?.code === 'JUSTIFICATIVA_OBRIGATORIA') setPedePin(true)
      const msg = d?.code === 'FASES_PENDENTES' ? (d.fasesPendentes ?? []).map((f) => `• ${f.motivo}`).join('\n') : d?.message || 'Não foi possível liberar.'
      notifications.show({ color: 'red', title: 'Não foi possível liberar', message: msg, autoClose: 9000 })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal opened={aberto} onClose={onFechar} title="Liberar entregas" size="xl" centered>
      {carregando || !sit ? <Group justify="center" p="lg"><Loader /></Group> : (
        <Stack gap="sm">
          <Tabs value={destino} onChange={(v) => { setDestino((v as Destino) ?? 'PCP'); setMarcadas({}); setPedePin(false) }}>
            <Tabs.List>
              <Tabs.Tab value="PCP">Para o PCP (produção)</Tabs.Tab>
              <Tabs.Tab value="FATURAMENTO" disabled={!sit.liberadoPcp}>Para o Faturamento</Tabs.Tab>
            </Tabs.List>
          </Tabs>

          <Group gap="lg">
            <Text size="sm">Programado: <b>{fmt(sit.totais.programado)}</b></Text>
            <Text size="sm">Liberado PCP: <b>{fmt(sit.totais.liberadoPcp)}</b></Text>
            <Text size="sm">Produzido: <b>{fmt(sit.totais.produzido)}</b></Text>
            <Text size="sm">Liberado Faturamento: <b>{fmt(sit.totais.liberadoFaturamento)}</b></Text>
          </Group>
          {sit.ops.length > 0 && (
            <Text size="xs" c="dimmed">
              OP: {sit.ops.map((o) => `${o.numero} (${o.status}, ${fmt(o.quantidade)} un${o.iniciada ? ', em produção' : ''})`).join(' · ')}
            </Text>
          )}
          {destino === 'PCP' && sit.liberadoPcp && sit.ops.some((o) => o.iniciada) && (
            <Alert color="orange" variant="light" p="xs">A OP já começou a produzir: novas entregas não podem ampliar a OP. Fale com o PCP.</Alert>
          )}
          {destino === 'FATURAMENTO' && (
            <Alert color="blue" variant="light" p="xs">
              Libera para faturar. A nota continua sendo emitida em Faturamento. Liberar além do produzido pede a permissão
              &quot;Liberar sem estoque&quot;, o seu PIN de aprovação e uma justificativa.
            </Alert>
          )}

          {sit.fracionada && (
            <SegmentedControl value={modo} onChange={(v) => setModo(v as 'TODAS' | 'ESCOLHER')}
              data={[{ value: 'TODAS', label: 'Toda a programação' }, { value: 'ESCOLHER', label: 'Escolher entregas' }]} />
          )}
          {parcialBloqueado && (
            <Alert color="orange" variant="light" p="xs">Este orçamento tem mais de um item: para o PCP, libere toda a programação.</Alert>
          )}

          <Table withTableBorder striped verticalSpacing={4}>
            <Table.Thead>
              <Table.Tr>
                {modo === 'ESCOLHER' && <Table.Th w={40} />}
                <Table.Th>Entrega</Table.Th>
                <Table.Th>Variação</Table.Th>
                <Table.Th ta="right">Programado</Table.Th>
                <Table.Th ta="right">Já liberado</Table.Th>
                <Table.Th ta="right">Saldo</Table.Th>
                {modo === 'ESCOLHER' && <Table.Th w={140}>Liberar agora</Table.Th>}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {sit.linhas.map((l) => {
                const s = saldo(l)
                const marcada = marcadas[l.chave] !== undefined
                return (
                  <Table.Tr key={l.chave} style={{ opacity: s > 0 ? 1 : 0.5 }}>
                    {modo === 'ESCOLHER' && (
                      <Table.Td>
                        <Checkbox disabled={s <= 0} checked={marcada} aria-label="Escolher entrega"
                          onChange={(e) => {
                            const ligado = e.currentTarget.checked
                            setMarcadas((m) => {
                              const { [l.chave]: _x, ...resto } = m
                              return ligado ? { ...resto, [l.chave]: s } : resto
                            })
                          }} />
                      </Table.Td>
                    )}
                    <Table.Td><Text size="sm">{rotuloData(l.data, l.porMes)}</Text></Table.Td>
                    <Table.Td><Text size="sm">{l.variacao ? (l.variacao.descricao || l.variacao.sigla) : '—'}</Text></Table.Td>
                    <Table.Td ta="right">{fmt(l.programado)}</Table.Td>
                    <Table.Td ta="right">{fmt(destino === 'PCP' ? l.liberadoPcp : l.liberadoFaturamento)}</Table.Td>
                    <Table.Td ta="right">{s > 0 ? fmt(s) : <Badge size="xs" color="green" variant="light">liberada</Badge>}</Table.Td>
                    {modo === 'ESCOLHER' && (
                      <Table.Td>
                        <NumberInput size="xs" min={1} max={s} hideControls allowDecimal={false} thousandSeparator="." decimalSeparator=","
                          disabled={!marcada} value={marcadas[l.chave] ?? ''}
                          onChange={(v) => setMarcadas((m) => ({ ...m, [l.chave]: typeof v === 'number' ? Math.min(v, s) : '' }))} />
                      </Table.Td>
                    )}
                  </Table.Tr>
                )
              })}
            </Table.Tbody>
          </Table>

          {destino === 'PCP' && !sit.liberadoPcp && (
            <PasswordInput label="Sua senha (assinatura)" description="Exigida quando a empresa pede assinatura na liberação."
              value={senha} onChange={(e) => setSenha(e.currentTarget.value)} />
          )}
          {destino === 'FATURAMENTO' && pedePin && (
            <Stack gap="xs">
              <PasswordInput label="PIN de aprovação" value={pin} onChange={(e) => setPin(e.currentTarget.value)} maxLength={12} />
              <Textarea label="Justificativa" autosize minRows={2} maxLength={1000} value={justificativa}
                onChange={(e) => setJustificativa(e.currentTarget.value)} />
            </Stack>
          )}

          <Group justify="space-between">
            <Text size="sm">Total a liberar: <b>{fmt(totalSelecionado)}</b></Text>
            <Group>
              <Button variant="default" onClick={onFechar}>Fechar</Button>
              <Button color="indigo" loading={enviando} disabled={totalSelecionado <= 0 || parcialBloqueado} onClick={() => void liberar()}>
                {destino === 'PCP' ? (sit.liberadoPcp ? 'Ampliar a OP' : 'Liberar para o PCP') : 'Liberar para o Faturamento'}
              </Button>
            </Group>
          </Group>

          {sit.historico.length > 0 && (
            <Stack gap={4}>
              <Text size="sm" fw={600}>Liberações feitas</Text>
              {sit.historico.slice().reverse().map((h) => (
                <Text key={h.id} size="xs" c="dimmed">
                  {new Date(h.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {h.destino === 'PCP' ? 'PCP' : 'Faturamento'} ·{' '}
                  {rotuloData(h.data, h.porMes)}{h.descricao || h.sigla ? ` · ${h.descricao || h.sigla}` : ''} · {fmt(h.quantidade)} un
                  {h.usuario ? ` · ${h.usuario}` : ''}{h.autorizadoPor ? ` · além do produzido (${h.justificativa ?? ''})` : ''}
                </Text>
              ))}
            </Stack>
          )}
        </Stack>
      )}
    </Modal>
  )
}
