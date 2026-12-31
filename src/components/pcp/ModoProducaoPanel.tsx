'use client'
/**
 * PCP > Pedidos em Andamento > aba "Orçamento de produção".
 * Abre o orçamento do pedido em MODO PRODUÇÃO: cada item aprovado ganha uma versão de produção editada nas telas
 * normais do orçamento. O orçamento aprovado, o preço e o pedido não mudam; a OP passa a sair da versão.
 * Consome /pcp/pedidos-andamento/:id/modo-producao.
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Center, Drawer, Group, Loader, Stack, Table, Text, Tooltip } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconArrowBackUp, IconExternalLink, IconScale, IconTool } from '@tabler/icons-react'
import { api } from '@/lib/api'

interface Linha {
  origemId: string; sequencia: number; descricao: string | null; quantidade: number
  versaoItemId: string | null; alterada: boolean
  custoOrcado: number | null; custoProducao: number | null; diferenca: number | null
  op: { id: string; numero: number; status: string; daVersao: boolean } | null
}
interface Resumo {
  orcamentoAprovado: { id: string; numero: number | null }
  orcamentoProducaoId: string | null
  valorVenda: number
  linhas: Linha[]
  avisos?: string[]
}
interface Comparacao { campo: string; rotulo: string; origem: string | null; variacao: string | null; diferente: boolean }

const moeda = (v: number | null) => (v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const msgErro = (e: unknown, padrao: string) => (e as { response?: { data?: { message?: string } } }).response?.data?.message || padrao

export default function ModoProducaoPanel({ pedidoId, onMudou }: { pedidoId: string; onMudou?: () => void }) {
  const [r, setR] = useState<Resumo | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [acao, setAcao] = useState(false)
  const [comparar, setComparar] = useState<{ linha: Linha; dados: Comparacao[] | null } | null>(null)
  const base = `/pcp/pedidos-andamento/${pedidoId}/modo-producao`

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      setR((await api.get<Resumo>(base)).data)
    } catch (e) {
      setR(null)
      notifications.show({ color: 'red', message: msgErro(e, 'Não foi possível carregar o modo produção.') })
    } finally {
      setCarregando(false)
    }
  }, [base])
  useEffect(() => { void carregar() }, [carregar])

  async function abrir() {
    setAcao(true)
    try {
      const { data } = await api.post<Resumo>(base)
      setR(data)
      for (const a of data.avisos ?? []) notifications.show({ color: 'orange', message: a, autoClose: 9000 })
      if (data.orcamentoProducaoId) window.open(`/orcamento-grafico/${data.orcamentoProducaoId}`, '_blank', 'noreferrer')
      onMudou?.()
    } catch (e) {
      notifications.show({ color: 'red', message: msgErro(e, 'Não foi possível abrir o modo produção.') })
    } finally {
      setAcao(false)
    }
  }

  async function voltar(l: Linha) {
    if (!window.confirm(`Voltar o item ${l.sequencia} ao orçado? As alterações de produção deste item serão descartadas.`)) return
    setAcao(true)
    try {
      setR((await api.post<Resumo>(`${base}/${l.origemId}/voltar`)).data)
      notifications.show({ color: 'green', message: `Item ${l.sequencia} voltou ao orçado.${l.op ? ' Reemita a OP.' : ''}` })
      onMudou?.()
    } catch (e) {
      notifications.show({ color: 'red', message: msgErro(e, 'Não foi possível voltar ao orçado.') })
    } finally {
      setAcao(false)
    }
  }

  async function abrirComparacao(l: Linha) {
    if (!l.versaoItemId) return
    setComparar({ linha: l, dados: null })
    try {
      const { data } = await api.get<Comparacao[]>(`/pcp/pedidos-andamento/${pedidoId}/variacoes/${l.versaoItemId}/comparar`)
      setComparar({ linha: l, dados: data })
    } catch (e) {
      setComparar(null)
      notifications.show({ color: 'red', message: msgErro(e, 'Não foi possível comparar.') })
    }
  }

  if (carregando) return <Center p="lg"><Loader size="sm" /></Center>
  if (!r) return <Text size="sm" c="dimmed">Modo produção indisponível para este pedido.</Text>

  const temVersao = r.linhas.some((l) => l.versaoItemId)
  const custoOrc = r.linhas.reduce((s, l) => s + (l.custoOrcado ?? 0), 0)
  const custoProd = r.linhas.reduce((s, l) => s + (l.versaoItemId ? l.custoProducao ?? 0 : l.custoOrcado ?? 0), 0)

  return (
    <Stack gap="sm">
      <Alert color="indigo" variant="light" p="xs" icon={<IconTool size={16} />}>
        Em modo produção, as alterações valem só para a OP. O orçamento aprovado nº {r.orcamentoAprovado.numero ?? '—'}, o preço e o pedido não mudam.
      </Alert>
      <Group>
        <Button leftSection={<IconTool size={16} />} loading={acao} onClick={() => void abrir()}>
          {temVersao ? 'Abrir orçamento em modo produção' : 'Abrir orçamento em modo produção (criar versão)'}
        </Button>
        {r.orcamentoProducaoId && (
          <Button variant="light" component="a" href={`/orcamento-grafico/${r.orcamentoAprovado.id}`} target="_blank" rel="noreferrer"
            leftSection={<IconExternalLink size={14} />}>
            Ver orçamento aprovado
          </Button>
        )}
      </Group>

      <Table withTableBorder striped verticalSpacing={6}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Item</Table.Th>
            <Table.Th>Situação</Table.Th>
            <Table.Th ta="right">Custo orçado</Table.Th>
            <Table.Th ta="right">Custo de produção</Table.Th>
            <Table.Th ta="right">Diferença</Table.Th>
            <Table.Th>OP</Table.Th>
            <Table.Th w={150} />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {r.linhas.map((l) => (
            <Table.Tr key={l.origemId}>
              <Table.Td>
                <Text size="sm" fw={500}>Item {l.sequencia}</Text>
                <Text size="xs" c="dimmed">{l.descricao ?? '—'} · {l.quantidade.toLocaleString('pt-BR')} un</Text>
              </Table.Td>
              <Table.Td>
                {!l.versaoItemId ? <Badge size="sm" variant="light" color="gray">Orçado</Badge>
                  : l.alterada ? <Badge size="sm" variant="light" color="orange">Ajustado para produção</Badge>
                  : <Badge size="sm" variant="light" color="blue">Versão criada (igual ao orçado)</Badge>}
              </Table.Td>
              <Table.Td ta="right">{moeda(l.custoOrcado)}</Table.Td>
              <Table.Td ta="right">{l.versaoItemId ? moeda(l.custoProducao) : '—'}</Table.Td>
              <Table.Td ta="right">
                {l.diferenca == null ? '—' : <Text size="sm" c={l.diferenca > 0 ? 'red' : l.diferenca < 0 ? 'green' : undefined}>{moeda(l.diferenca)}</Text>}
              </Table.Td>
              <Table.Td>
                {l.op ? <Text size="sm">{l.op.numero} <Text span size="xs" c="dimmed">({l.op.status}{l.op.daVersao ? ', da versão' : ', do aprovado'})</Text></Text> : '—'}
              </Table.Td>
              <Table.Td>
                {l.versaoItemId && r.orcamentoProducaoId && (
                  <Group gap={4} wrap="nowrap">
                    <Tooltip label="Abrir o item em modo produção">
                      <Button size="compact-xs" variant="subtle" component="a" target="_blank" rel="noreferrer"
                        href={`/orcamento-grafico/${r.orcamentoProducaoId}/itens/${l.versaoItemId}`}>Abrir</Button>
                    </Tooltip>
                    <Tooltip label="Comparar com o orçado">
                      <Button size="compact-xs" variant="subtle" onClick={() => void abrirComparacao(l)}><IconScale size={14} /></Button>
                    </Tooltip>
                    <Tooltip label="Voltar ao orçado (descarta a versão)">
                      <Button size="compact-xs" variant="subtle" color="red" disabled={acao} onClick={() => void voltar(l)}><IconArrowBackUp size={14} /></Button>
                    </Tooltip>
                  </Group>
                )}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {temVersao && (
        <Group gap="lg">
          <Text size="sm">Valor de venda: <b>{moeda(r.valorVenda)}</b></Text>
          <Text size="sm">Lucro orçado: <b>{moeda(r.valorVenda - custoOrc)}</b></Text>
          <Text size="sm">Lucro com a produção: <b>{moeda(r.valorVenda - custoProd)}</b></Text>
        </Group>
      )}

      <Drawer opened={!!comparar} onClose={() => setComparar(null)} position="right" size="lg"
        title={comparar ? `Item ${comparar.linha.sequencia}: orçado × produção` : ''}>
        {!comparar?.dados ? <Center p="lg"><Loader size="sm" /></Center> : (
          <Table withTableBorder verticalSpacing={6}>
            <Table.Thead>
              <Table.Tr><Table.Th>Campo</Table.Th><Table.Th>Orçado</Table.Th><Table.Th>Produção</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {comparar.dados.map((c) => (
                <Table.Tr key={c.campo} style={c.diferente ? { background: 'var(--mantine-color-orange-light)' } : undefined}>
                  <Table.Td><Text size="sm">{c.rotulo}</Text></Table.Td>
                  <Table.Td><Text size="sm">{c.origem ?? '—'}</Text></Table.Td>
                  <Table.Td><Text size="sm" fw={c.diferente ? 600 : 400}>{c.variacao ?? '—'}</Text></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Drawer>
    </Stack>
  )
}
