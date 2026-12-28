'use client'
/**
 * PCP > Pedidos em Andamento > aba "Variações".
 *
 * O operador cria novos cálculos derivados do item aprovado (outra quantidade, outro código de acabado, outro plano),
 * cada um com a sua OP, sem tocar no orçamento aprovado, no preço nem no pedido. Cada variação é uma cópia completa
 * do item, editável no editor do orçamento. O Comercial não vê as variações; PCP e Gerencial veem o custo.
 *
 * Consome /pcp/pedidos-andamento/:id/variacoes (spec pcp-variacao-producao).
 */
import { useCallback, useEffect, useState } from 'react'
import { ActionIcon, Alert, Badge, Button, Group, Loader, Modal, NumberInput, Paper, Select, Stack, Table, Text, TextInput, Textarea, Tooltip } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconExternalLink, IconGitCompare, IconPlus, IconTrash } from '@tabler/icons-react'
import { api } from '@/lib/api'

interface Origem { id: string; rotulo: string; descricao: string | null; quantidade: number; siglaAcabado: string | null; variacao: boolean }
interface Variacao {
  id: string
  itemId: string
  orcamentoProducaoId: string
  rotulo: string
  descricao: string | null
  quantidade: number
  siglaAcabado: string | null
  custoProducao: number | null
  origemId: string
  origemRotulo: string
  observacao: string | null
  precisaCalcular: boolean
  op: { id: string; numero: number; status: string } | null
  criadoEm: string
}
interface Lista { origens: Origem[]; variacoes: Variacao[] }
interface LinhaComparacao { campo: string; rotulo: string; origem: string | null; variacao: string | null; diferente: boolean }

function msgErro(e: unknown, padrao: string): string {
  return (e as { response?: { data?: { message?: string } } }).response?.data?.message || padrao
}

function moeda(v: number | null) {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export default function VariacoesProducaoPanel({ pedidoId, onMudou }: { pedidoId: string; onMudou?: () => void }) {
  const base = `/pcp/pedidos-andamento/${pedidoId}/variacoes`
  const [dados, setDados] = useState<Lista | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [novaAberta, setNovaAberta] = useState(false)
  const [origemId, setOrigemId] = useState<string | null>(null)
  const [quantidade, setQuantidade] = useState<number | string>('')
  const [sigla, setSigla] = useState('')
  const [descricao, setDescricao] = useState('')
  const [observacao, setObservacao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [comparando, setComparando] = useState<{ titulo: string; linhas: LinhaComparacao[] } | null>(null)
  const [excluindo, setExcluindo] = useState<Variacao | null>(null)

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get<Lista>(base)
      setDados(data)
      setErro(null)
    } catch (e) {
      setErro(msgErro(e, 'Não foi possível carregar as variações.'))
    }
  }, [base])
  useEffect(() => { void carregar() }, [carregar])

  function abrirNova(origem?: string) {
    setOrigemId(origem ?? dados?.origens[0]?.id ?? null)
    setQuantidade('')
    setSigla('')
    setDescricao('')
    setObservacao('')
    setNovaAberta(true)
  }

  async function criar() {
    if (!origemId || !quantidade) return
    setSalvando(true)
    try {
      await api.post(base, {
        itemOrigemId: origemId,
        quantidade: Number(quantidade),
        siglaAcabado: sigla.trim() || null,
        descricao: descricao.trim() || null,
        observacao: observacao.trim() || null,
      })
      notifications.show({ color: 'green', message: 'Variação criada. Abra o editor para ajustar e recalcular.' })
      setNovaAberta(false)
      await carregar()
      onMudou?.()
    } catch (e) {
      notifications.show({ color: 'red', message: msgErro(e, 'Não foi possível criar a variação.') })
    } finally {
      setSalvando(false)
    }
  }

  async function comparar(v: Variacao) {
    try {
      const { data } = await api.get<LinhaComparacao[]>(`${base}/${v.itemId}/comparar`)
      setComparando({ titulo: `${v.rotulo} × ${v.origemRotulo}`, linhas: data })
    } catch (e) {
      notifications.show({ color: 'red', message: msgErro(e, 'Não foi possível comparar.') })
    }
  }

  async function excluir() {
    if (!excluindo) return
    setSalvando(true)
    try {
      await api.delete(`${base}/${excluindo.itemId}`)
      notifications.show({ color: 'green', message: 'Variação excluída.' })
      setExcluindo(null)
      await carregar()
      onMudou?.()
    } catch (e) {
      notifications.show({ color: 'red', message: msgErro(e, 'Não foi possível excluir a variação.') })
    } finally {
      setSalvando(false)
    }
  }

  if (erro) return <Alert color="red">{erro}</Alert>
  if (!dados) return <Loader size="sm" />

  return (
    <Stack gap="md">
      <Alert color="blue" variant="light">
        Crie variações do item aprovado (outra quantidade, outro código de acabado, outro plano). Cada variação tem o seu cálculo e a sua OP, e continua
        amarrada a este pedido. O orçamento aprovado, o preço e o pedido não mudam, e o Comercial não vê as variações.
      </Alert>

      <Group justify="space-between">
        <Text fw={600}>Variações deste pedido ({dados.variacoes.length})</Text>
        <Button leftSection={<IconPlus size={16} />} onClick={() => abrirNova()} disabled={dados.origens.length === 0}>Nova variação</Button>
      </Group>

      {dados.variacoes.length === 0 ? (
        <Paper withBorder p="lg"><Text size="sm" c="dimmed" ta="center">Nenhuma variação criada para este pedido.</Text></Paper>
      ) : (
        <Table.ScrollContainer minWidth={820}>
          <Table withTableBorder verticalSpacing={6}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Variação</Table.Th><Table.Th>Origem</Table.Th><Table.Th>Código de acabado</Table.Th>
                <Table.Th ta="right">Quantidade</Table.Th><Table.Th ta="right">Custo de produção</Table.Th><Table.Th>Situação</Table.Th><Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {dados.variacoes.map((v) => (
                <Table.Tr key={v.id}>
                  <Table.Td>
                    <Text size="sm" fw={600}>{v.rotulo}</Text>
                    {v.descricao && <Text size="xs" c="dimmed">{v.descricao}</Text>}
                  </Table.Td>
                  <Table.Td><Text size="sm">{v.origemRotulo}</Text></Table.Td>
                  <Table.Td><Text size="sm">{v.siglaAcabado ?? '—'}</Text></Table.Td>
                  <Table.Td ta="right"><Text size="sm">{v.quantidade.toLocaleString('pt-BR')}</Text></Table.Td>
                  <Table.Td ta="right"><Text size="sm">{moeda(v.custoProducao)}</Text></Table.Td>
                  <Table.Td>
                    {v.op ? <Badge color="green" variant="light">OP {v.op.numero} · {v.op.status}</Badge>
                      : v.precisaCalcular ? <Badge color="orange" variant="light">Recalcular no editor</Badge>
                      : <Badge color="teal" variant="light">Pronta para gerar a OP</Badge>}
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap" justify="flex-end">
                      <Tooltip label="Abrir no editor do orçamento">
                        <ActionIcon variant="subtle" component="a" href={`/orcamento-grafico/${v.orcamentoProducaoId}/itens/${v.itemId}/editor`} target="_blank" rel="noreferrer">
                          <IconExternalLink size={16} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label="Comparar com a origem"><ActionIcon variant="subtle" onClick={() => void comparar(v)}><IconGitCompare size={16} /></ActionIcon></Tooltip>
                      <Button size="compact-xs" variant="light" onClick={() => abrirNova(v.itemId)}>Nova a partir desta</Button>
                      {!v.op && <Tooltip label="Excluir"><ActionIcon variant="subtle" color="red" onClick={() => setExcluindo(v)}><IconTrash size={16} /></ActionIcon></Tooltip>}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      <Text size="xs" c="dimmed">Para gerar a OP de uma variação, use a aba "Gerar OP". Para ajustar o que vai para a produção sem recalcular, use "Ajuste de produção".</Text>

      <Modal opened={novaAberta} onClose={() => setNovaAberta(false)} title="Nova variação de produção" size="lg">
        <Stack gap="sm">
          <Select
            label="Criar a partir de"
            data={(dados.origens ?? []).map((o) => ({ value: o.id, label: `${o.rotulo}${o.descricao ? ` — ${o.descricao}` : ''} (${o.quantidade.toLocaleString('pt-BR')} un${o.siglaAcabado ? `, ${o.siglaAcabado}` : ''})` }))}
            value={origemId}
            onChange={setOrigemId}
          />
          <Group grow align="flex-start">
            <NumberInput label="Quantidade" min={1} thousandSeparator="." decimalSeparator="," allowDecimal={false} value={quantidade} onChange={setQuantidade} />
            <TextInput label="Código de acabado" description="Livre. Pode ser deixado em branco." value={sigla} onChange={(e) => setSigla(e.currentTarget.value)} maxLength={60} />
          </Group>
          <TextInput label="Descrição (opcional)" value={descricao} onChange={(e) => setDescricao(e.currentTarget.value)} maxLength={200} />
          <Textarea label="Observação (opcional)" autosize minRows={2} maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.currentTarget.value)} />
          <Alert color="gray" variant="light">
            Se a quantidade for diferente da origem, abra o editor da variação, recalcule e salve antes de gerar a OP.
          </Alert>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setNovaAberta(false)}>Cancelar</Button>
            <Button loading={salvando} disabled={!origemId || !quantidade} onClick={() => void criar()}>Criar variação</Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={!!comparando} onClose={() => setComparando(null)} title={comparando?.titulo ?? ''} size="lg">
        <Table withTableBorder verticalSpacing={4}>
          <Table.Thead><Table.Tr><Table.Th>Campo</Table.Th><Table.Th>Origem</Table.Th><Table.Th>Variação</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {(comparando?.linhas ?? []).map((l) => (
              <Table.Tr key={l.campo} bg={l.diferente ? 'var(--mantine-color-yellow-light)' : undefined}>
                <Table.Td><Text size="sm">{l.rotulo}</Text></Table.Td>
                <Table.Td><Text size="sm">{l.origem ?? '—'}</Text></Table.Td>
                <Table.Td><Text size="sm" fw={l.diferente ? 600 : 400}>{l.variacao ?? '—'}</Text></Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Modal>

      <Modal opened={!!excluindo} onClose={() => setExcluindo(null)} title="Excluir variação">
        <Stack gap="sm">
          <Text size="sm">Excluir {excluindo?.rotulo}? O cálculo copiado será apagado. O orçamento aprovado não é afetado.</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setExcluindo(null)}>Cancelar</Button>
            <Button color="red" loading={salvando} onClick={() => void excluir()}>Excluir</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
