'use client'
/**
 * PCP > Pedidos em Andamento > aba "Ajuste de produção".
 *
 * O PCP adapta a OP ao estoque e ao processo do momento SEM alterar o orçamento aprovado. Cada campo mostra o valor
 * orçado ao lado do valor de produção. Antes de aplicar, dá para simular (diferenças, avisos e faltas de material).
 * Falta de estoque só segue com e-mail e senha de um supervisor autorizado. Tudo gera histórico.
 *
 * Consome /pcp/pedidos-andamento/:id/producao (spec pcp-ajuste-producao-op).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Accordion, ActionIcon, Alert, Badge, Button, Center, Group, Loader, Modal, NumberInput, PasswordInput, Select, Stack,
  Table, Text, TextInput, Textarea, Tooltip,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconArrowBackUp, IconPlus, IconTrash } from '@tabler/icons-react'
import { api } from '@/lib/api'

type Escopo = 'ITEM' | 'PLANO'
type Valor = number | string | { setupMin: number; operacaoMin: number } | null

interface Campo {
  campo: string
  rotulo: string
  tipo?: string
  orcado: Valor
  producao: Valor
  ajustado: boolean
  ajusteId: string | null
}
interface Alvo { escopo: Escopo; alvoId: string; nome: string; fixos: Campo[]; dinamicos: Campo[] }
interface Visao {
  itemId: string
  itens: Array<{ id: string; sequencia: number; descricao: string | null; opNumero: number | null; variacao?: boolean }>
  op: { id: string; numero: number; status: string } | null
  podeAjustar: boolean
  alvos: Alvo[]
  ajustesAtivos: Array<{ id: string }>
}
interface Falta { descricao: string; unidade: string; necessario: number; disponivel: number; falta: number }
interface Resultado {
  simulado: boolean
  avisos: string[]
  faltas: Falta[]
  autorizadoPor: string | null
  diferenca: {
    quantidade: { antes: number; depois: number } | null
    etapas: { adicionadas: string[]; removidas: string[]; alteradas: string[] }
    materiais: { adicionados: string[]; removidos: string[]; alterados: Array<{ descricao: string; de: number; para: number; unidade: string }> }
  }
}
interface Historico {
  id: string
  acao: string
  rotulo: string | null
  valorOrcado: Valor
  valorAntes: Valor
  valorDepois: Valor
  justificativa: string | null
  usuario: string | null
  autorizadoPor: string | null
  faltas: Falta[] | null
  criadoEm: string
}
interface Opcao { value: string; label: string }
interface Edicao { escopo: Escopo; alvoId: string; campo: string; valor: Valor }
interface NovaLinha { escopo: Escopo; alvoId: string; familia: 'tinta' | 'acabamento'; nome: string; consumo: number | string; setup: number | string; operacao: number | string }

const ROTULO_ACAO: Record<string, string> = {
  AJUSTAR: 'Ajuste',
  REVERTER_CAMPO: 'Voltou ao orçado (campo)',
  REVERTER_TUDO: 'Voltou ao orçado (OP inteira)',
  AUTORIZAR_FALTA: 'Falta de material autorizada',
  FICHA: 'Ficha Master',
}

function msgErro(e: unknown, padrao: string): string {
  return (e as { response?: { data?: { message?: string } } }).response?.data?.message || padrao
}

function iguais(a: Valor | undefined, b: Valor | undefined): boolean {
  if (a == null && b == null) return true
  if (a == null || b == null) return false
  if (typeof a === 'object' && typeof b === 'object') return a.setupMin === b.setupMin && a.operacaoMin === b.operacaoMin
  const na = Number(a)
  const nb = Number(b)
  if (typeof a !== 'object' && typeof b !== 'object' && Number.isFinite(na) && Number.isFinite(nb) && String(a).trim() !== '' && String(b).trim() !== '') return na === nb
  return a === b
}

function fmt(v: Valor | undefined, rotulos: Map<string, string>): string {
  if (v == null) return '—'
  if (typeof v === 'object') return `setup ${v.setupMin} min · operação ${v.operacaoMin} min`
  if (typeof v === 'string') return rotulos.get(v) ?? v
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })
}

function listaDe(data: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(data)) return data as Array<Record<string, unknown>>
  const d = (data as { data?: unknown } | null)?.data
  return Array.isArray(d) ? (d as Array<Record<string, unknown>>) : []
}

const chave = (e: Pick<Edicao, 'escopo' | 'alvoId' | 'campo'>) => `${e.escopo}|${e.alvoId}|${e.campo}`

interface Props {
  pedidoId: string
  /** Chamado depois de aplicar/reverter, para a tela recarregar o pedido. */
  onMudou?: () => void
}

export default function AjusteProducaoPanel({ pedidoId, onMudou }: Props) {
  const [itemId, setItemId] = useState<string | null>(null)
  const [visao, setVisao] = useState<Visao | null>(null)
  const [historico, setHistorico] = useState<Historico[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [edicoes, setEdicoes] = useState<Record<string, Edicao>>({})
  const [novas, setNovas] = useState<NovaLinha[]>([])
  const [justificativa, setJustificativa] = useState('')
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [trabalhando, setTrabalhando] = useState(false)
  const [suportes, setSuportes] = useState<Opcao[]>([])
  const [centros, setCentros] = useState<Opcao[]>([])
  const [faltas, setFaltas] = useState<Falta[] | null>(null)
  const [auth, setAuth] = useState({ email: '', senha: '' })
  const [confirmaTudo, setConfirmaTudo] = useState(false)

  const base = `/pcp/pedidos-andamento/${pedidoId}/producao`

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const [v, h] = await Promise.all([
        api.get<Visao>(base, { params: itemId ? { itemId } : undefined }),
        api.get<Historico[]>(`${base}/historico`),
      ])
      setVisao(v.data)
      setHistorico(h.data)
    } catch (e) {
      setVisao(null)
      setErro(msgErro(e, 'Não foi possível carregar o ajuste de produção.'))
    } finally {
      setCarregando(false)
    }
  }, [base, itemId])

  useEffect(() => { void carregar() }, [carregar])

  // Listas de suporte e máquina (só para escolher; o valor guardado é o id).
  useEffect(() => {
    let vivo = true
    api.get('/orcamento-grafico/suportes', { params: { limit: 100 } })
      .then(({ data }) => {
        if (!vivo) return
        setSuportes(listaDe(data).filter((s) => typeof s.id === 'string').map((s) => ({ value: String(s.id), label: String(s.descricao || s.codigo || s.id) })))
      })
      .catch(() => undefined)
    api.get('/centros-producao', { params: { limit: 100, status: 'true' } })
      .then(({ data }) => {
        if (!vivo) return
        setCentros(listaDe(data).filter((c) => typeof c.id === 'string').map((c) => ({ value: String(c.id), label: `${c.codigo ?? ''} ${c.descricao ?? ''}`.trim() })))
      })
      .catch(() => undefined)
    return () => { vivo = false }
  }, [])

  const rotulos = useMemo(() => new Map([...suportes, ...centros].map((o) => [o.value, o.label])), [suportes, centros])

  const alteracoes = useMemo(() => {
    const lista: Array<{ escopo: Escopo; alvoId?: string; campo: string; valor: Valor }> = []
    if (!visao) return lista
    for (const ed of Object.values(edicoes)) {
      const alvo = visao.alvos.find((a) => a.escopo === ed.escopo && a.alvoId === ed.alvoId)
      const atual = [...(alvo?.fixos ?? []), ...(alvo?.dinamicos ?? [])].find((c) => c.campo === ed.campo)?.producao
      if (iguais(ed.valor, atual)) continue
      lista.push({ escopo: ed.escopo, alvoId: ed.escopo === 'PLANO' ? ed.alvoId : undefined, campo: ed.campo, valor: ed.valor })
    }
    for (const n of novas) {
      const nome = n.nome.trim()
      if (!nome) continue
      const valor: Valor = n.familia === 'tinta' ? Number(n.consumo || 0) : { setupMin: Number(n.setup || 0), operacaoMin: Number(n.operacao || 0) }
      lista.push({ escopo: n.escopo, alvoId: n.escopo === 'PLANO' ? n.alvoId : undefined, campo: `${n.familia}:${nome}`, valor })
    }
    return lista
  }, [edicoes, novas, visao])

  function editar(escopo: Escopo, alvoId: string, campo: string, valor: Valor) {
    setEdicoes((s) => ({ ...s, [chave({ escopo, alvoId, campo })]: { escopo, alvoId, campo, valor } }))
  }
  function desfazerEdicao(escopo: Escopo, alvoId: string, campo: string) {
    setEdicoes((s) => {
      const { [chave({ escopo, alvoId, campo })]: _removido, ...resto } = s
      return resto
    })
  }
  function valorAtual(a: Alvo, c: Campo): Valor {
    const ed = edicoes[chave({ escopo: a.escopo, alvoId: a.alvoId, campo: c.campo })]
    return ed ? ed.valor : c.producao
  }

  function limpar() {
    setEdicoes({})
    setNovas([])
    setJustificativa('')
    setResultado(null)
  }

  async function enviar(modo: 'simular' | 'aplicar', autorizacao?: { email: string; senha: string }) {
    if (!visao || alteracoes.length === 0) return
    setTrabalhando(true)
    try {
      const { data } = await api.post<Resultado>(`${base}/${modo}`, {
        itemId: visao.itemId,
        alteracoes,
        justificativa: justificativa.trim() || undefined,
        autorizacao,
      })
      setResultado(data)
      if (modo === 'aplicar') {
        notifications.show({ color: 'green', message: 'Ajuste aplicado na OP. O orçamento não foi alterado.' })
        setFaltas(null)
        setAuth({ email: '', senha: '' })
        limpar()
        setResultado(data)
        await carregar()
        onMudou?.()
      }
    } catch (e) {
      const resp = (e as { response?: { status?: number; data?: { code?: string; faltas?: Falta[]; message?: string } } }).response
      if (resp?.data?.code === 'FALTA_ESTOQUE' && resp.data.faltas) {
        setFaltas(resp.data.faltas)
      } else {
        notifications.show({ color: 'red', message: msgErro(e, 'Não foi possível concluir a ação.') })
      }
    } finally {
      setTrabalhando(false)
    }
  }

  async function reverter(ajusteId: string | null) {
    if (!visao) return
    if (justificativa.trim().length < 5) {
      notifications.show({ color: 'orange', message: 'Escreva a justificativa (mínimo 5 caracteres) antes de voltar ao orçado.' })
      return
    }
    setTrabalhando(true)
    try {
      const { data } = await api.post<Resultado>(ajusteId ? `${base}/reverter` : `${base}/reverter-tudo`, {
        itemId: visao.itemId, ajusteId: ajusteId ?? undefined, justificativa: justificativa.trim(),
      })
      notifications.show({ color: 'green', message: ajusteId ? 'Campo voltou ao orçado.' : 'OP voltou ao orçado.' })
      limpar()
      setResultado(data)
      await carregar()
      onMudou?.()
    } catch (e) {
      const resp = (e as { response?: { data?: { code?: string; faltas?: Falta[] } } }).response
      if (resp?.data?.code === 'FALTA_ESTOQUE' && resp.data.faltas) setFaltas(resp.data.faltas)
      else notifications.show({ color: 'red', message: msgErro(e, 'Não foi possível voltar ao orçado.') })
    } finally {
      setTrabalhando(false)
      setConfirmaTudo(false)
    }
  }

  function entradaFixa(a: Alvo, c: Campo) {
    const v = valorAtual(a, c)
    const onChange = (novo: Valor) => editar(a.escopo, a.alvoId, c.campo, novo)
    if (c.campo === 'suporteProducaoId' || c.campo === 'maquinaId') {
      const dados = c.campo === 'suporteProducaoId' ? suportes : centros
      const garantido = typeof v === 'string' && !dados.some((o) => o.value === v) ? [...dados, { value: v, label: rotulos.get(v) ?? v }] : dados
      return <Select searchable data={garantido} value={typeof v === 'string' ? v : null} onChange={(x) => x && onChange(x)} size="xs" style={{ minWidth: 220 }} />
    }
    if (c.tipo === 'texto') return <TextInput size="xs" value={typeof v === 'string' ? v : ''} onChange={(e) => onChange(e.currentTarget.value)} />
    return (
      <NumberInput size="xs" value={typeof v === 'number' || typeof v === 'string' ? v : ''} min={0} decimalScale={c.tipo === 'inteiro' ? 0 : 4}
        onChange={(x) => onChange(x === '' ? null : x)} style={{ maxWidth: 160 }} />
    )
  }

  function entradaDinamica(a: Alvo, c: Campo) {
    const v = valorAtual(a, c)
    const removida = v == null
    if (removida) return <Text size="sm" c="red" td="line-through">removida da produção</Text>
    if (c.campo.startsWith('tinta:')) {
      return <NumberInput size="xs" suffix=" kg" min={0} decimalScale={4} value={typeof v === 'number' ? v : Number(v)} style={{ maxWidth: 160 }}
        onChange={(x) => editar(a.escopo, a.alvoId, c.campo, Number(x || 0))} />
    }
    const o = typeof v === 'object' ? v : { setupMin: 0, operacaoMin: 0 }
    return (
      <Group gap={6} wrap="nowrap">
        <NumberInput size="xs" label="Setup (min)" min={0} decimalScale={2} value={o.setupMin} style={{ maxWidth: 110 }}
          onChange={(x) => editar(a.escopo, a.alvoId, c.campo, { ...o, setupMin: Number(x || 0) })} />
        <NumberInput size="xs" label="Operação (min)" min={0} decimalScale={2} value={o.operacaoMin} style={{ maxWidth: 120 }}
          onChange={(x) => editar(a.escopo, a.alvoId, c.campo, { ...o, operacaoMin: Number(x || 0) })} />
      </Group>
    )
  }

  return (
    <Stack gap="md">
      <Alert color="blue" variant="light">
        O que você ajustar aqui vale só para a produção (etapas, materiais e estoque da OP). O orçamento aprovado pelo cliente não muda.
        Todo ajuste fica registrado no histórico.
      </Alert>

      {visao && visao.itens.length > 1 && (
        <Select
          label="Item do pedido"
          data={visao.itens.map((i) => ({
            value: i.id,
            label: `${i.variacao ? 'Variação' : 'Item'} ${i.sequencia}${i.descricao ? ` — ${i.descricao}` : ''} (${i.opNumero != null ? `OP ${i.opNumero}` : 'OP ainda não gerada'})`,
          }))}
          value={visao.itemId}
          onChange={(v) => { setItemId(v); limpar() }}
          style={{ maxWidth: 420 }}
        />
      )}
      {visao && !visao.op && (
        <Alert color="teal" variant="light">
          A OP deste item ainda não foi gerada. O que você ajustar aqui já vale quando a OP for emitida, e continua podendo ser ajustado depois.
        </Alert>
      )}
      {carregando ? (
        <Center py="xl"><Loader /></Center>
      ) : erro ? (
        <Alert color="red">{erro}</Alert>
      ) : !visao ? null : (
        <>
          {!visao.podeAjustar && visao.op && <Alert color="orange">A OP {visao.op.numero} está {visao.op.status === 'CONCLUIDA' ? 'concluída' : 'cancelada'} e não pode mais ser ajustada.</Alert>}

          <Accordion multiple defaultValue={visao.alvos.map((a) => `${a.escopo}|${a.alvoId}`)} variant="separated">
            {visao.alvos.map((a) => {
              const ch = `${a.escopo}|${a.alvoId}`
              const novasDoAlvo = novas.map((n, i) => ({ n, i })).filter(({ n }) => n.escopo === a.escopo && n.alvoId === a.alvoId)
              const permiteLinhas = a.escopo === 'PLANO' || visao.alvos.length === 1
              return (
                <Accordion.Item key={ch} value={ch}>
                  <Accordion.Control>
                    <Group gap="xs">
                      <Text fw={600}>{a.escopo === 'ITEM' ? 'Item' : 'Plano'}: {a.nome}</Text>
                      {[...a.fixos, ...a.dinamicos].some((c) => c.ajustado) && <Badge color="orange" variant="light">ajustado</Badge>}
                    </Group>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Table withTableBorder verticalSpacing={4}>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Campo</Table.Th>
                          <Table.Th>Orçado</Table.Th>
                          <Table.Th>Produção</Table.Th>
                          <Table.Th />
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {a.fixos.map((c) => (
                          <Table.Tr key={c.campo}>
                            <Table.Td><Text size="sm">{c.rotulo}</Text></Table.Td>
                            <Table.Td><Text size="sm" c="dimmed">{fmt(c.orcado, rotulos)}</Text></Table.Td>
                            <Table.Td>{visao.podeAjustar ? entradaFixa(a, c) : <Text size="sm">{fmt(c.producao, rotulos)}</Text>}</Table.Td>
                            <Table.Td>
                              <Group gap={4} wrap="nowrap">
                                {c.ajustado && <Badge color="orange" variant="light" size="sm">ajustado</Badge>}
                                {c.ajusteId && visao.podeAjustar && (
                                  <Tooltip label="Voltar ao orçado"><ActionIcon variant="subtle" disabled={trabalhando} onClick={() => void reverter(c.ajusteId)}><IconArrowBackUp size={16} /></ActionIcon></Tooltip>
                                )}
                                {edicoes[chave({ escopo: a.escopo, alvoId: a.alvoId, campo: c.campo })] && (
                                  <Button size="compact-xs" variant="subtle" onClick={() => desfazerEdicao(a.escopo, a.alvoId, c.campo)}>desfazer</Button>
                                )}
                              </Group>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                        {a.dinamicos.map((c) => (
                          <Table.Tr key={c.campo}>
                            <Table.Td><Text size="sm">{c.rotulo}</Text></Table.Td>
                            <Table.Td><Text size="sm" c="dimmed">{c.orcado == null ? 'não existe no orçamento' : fmt(c.orcado, rotulos)}</Text></Table.Td>
                            <Table.Td>{visao.podeAjustar ? entradaDinamica(a, c) : <Text size="sm">{fmt(c.producao, rotulos)}</Text>}</Table.Td>
                            <Table.Td>
                              <Group gap={4} wrap="nowrap">
                                {c.ajustado && <Badge color="orange" variant="light" size="sm">ajustado</Badge>}
                                {visao.podeAjustar && valorAtual(a, c) != null && (
                                  <Tooltip label="Remover da produção"><ActionIcon variant="subtle" color="red" onClick={() => editar(a.escopo, a.alvoId, c.campo, null)}><IconTrash size={16} /></ActionIcon></Tooltip>
                                )}
                                {c.ajusteId && visao.podeAjustar && (
                                  <Tooltip label="Voltar ao orçado"><ActionIcon variant="subtle" disabled={trabalhando} onClick={() => void reverter(c.ajusteId)}><IconArrowBackUp size={16} /></ActionIcon></Tooltip>
                                )}
                                {edicoes[chave({ escopo: a.escopo, alvoId: a.alvoId, campo: c.campo })] && (
                                  <Button size="compact-xs" variant="subtle" onClick={() => desfazerEdicao(a.escopo, a.alvoId, c.campo)}>desfazer</Button>
                                )}
                              </Group>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                        {novasDoAlvo.map(({ n, i }) => (
                          <Table.Tr key={`nova-${i}`}>
                            <Table.Td>
                              <Group gap={6} wrap="nowrap">
                                <Select size="xs" data={[{ value: 'tinta', label: 'Tinta' }, { value: 'acabamento', label: 'Acabamento' }]} value={n.familia}
                                  onChange={(v) => setNovas((s) => s.map((x, j) => (j === i ? { ...x, familia: (v as NovaLinha['familia']) ?? 'tinta' } : x)))} style={{ maxWidth: 120 }} />
                                <TextInput size="xs" placeholder={n.familia === 'tinta' ? 'Nome da cor' : 'Nome do centro (ex.: Guilhotina)'} value={n.nome}
                                  onChange={(e) => { const v = e.currentTarget.value; setNovas((s) => s.map((x, j) => (j === i ? { ...x, nome: v } : x))) }} />
                              </Group>
                            </Table.Td>
                            <Table.Td><Text size="sm" c="dimmed">nova linha</Text></Table.Td>
                            <Table.Td>
                              {n.familia === 'tinta' ? (
                                <NumberInput size="xs" suffix=" kg" min={0} decimalScale={4} value={n.consumo} style={{ maxWidth: 160 }}
                                  onChange={(x) => setNovas((s) => s.map((y, j) => (j === i ? { ...y, consumo: x } : y)))} />
                              ) : (
                                <Group gap={6} wrap="nowrap">
                                  <NumberInput size="xs" label="Setup (min)" min={0} value={n.setup} style={{ maxWidth: 110 }}
                                    onChange={(x) => setNovas((s) => s.map((y, j) => (j === i ? { ...y, setup: x } : y)))} />
                                  <NumberInput size="xs" label="Operação (min)" min={0} value={n.operacao} style={{ maxWidth: 120 }}
                                    onChange={(x) => setNovas((s) => s.map((y, j) => (j === i ? { ...y, operacao: x } : y)))} />
                                </Group>
                              )}
                            </Table.Td>
                            <Table.Td><ActionIcon variant="subtle" color="red" onClick={() => setNovas((s) => s.filter((_, j) => j !== i))}><IconTrash size={16} /></ActionIcon></Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                    {visao.podeAjustar && permiteLinhas && a.escopo === 'PLANO' && (
                      <Button mt="xs" size="compact-sm" variant="light" leftSection={<IconPlus size={14} />}
                        onClick={() => setNovas((s) => [...s, { escopo: a.escopo, alvoId: a.alvoId, familia: 'tinta', nome: '', consumo: 0, setup: 0, operacao: 0 }])}>
                        Incluir tinta ou acabamento
                      </Button>
                    )}
                  </Accordion.Panel>
                </Accordion.Item>
              )
            })}
          </Accordion>

          {visao.podeAjustar && (
            <Stack gap="xs">
              <Textarea label="Justificativa" description="Obrigatória. Fica no histórico junto com o valor orçado e o valor utilizado."
                placeholder="Ex.: cartão orçado em falta no estoque, produzir com o cartão B" autosize minRows={2} maxLength={1000}
                value={justificativa} onChange={(e) => setJustificativa(e.currentTarget.value)} />
              <Group justify="space-between">
                <Group>
                  <Button variant="default" loading={trabalhando} disabled={alteracoes.length === 0} onClick={() => void enviar('simular')}>Simular</Button>
                  <Button loading={trabalhando} disabled={alteracoes.length === 0 || justificativa.trim().length < 5} onClick={() => void enviar('aplicar')}>
                    Aplicar {visao.op ? 'na OP' : 'no item'} ({alteracoes.length})
                  </Button>
                  {alteracoes.length > 0 && <Button variant="subtle" color="gray" onClick={limpar}>Descartar alterações</Button>}
                </Group>
                <Button variant="light" color="orange" leftSection={<IconArrowBackUp size={16} />} disabled={visao.ajustesAtivos.length === 0 || trabalhando}
                  onClick={() => setConfirmaTudo(true)}>
                  Voltar a OP inteira ao orçado
                </Button>
              </Group>
            </Stack>
          )}

          {resultado && (
            <Alert color={resultado.simulado ? 'indigo' : 'green'} title={resultado.simulado ? 'Simulação (nada foi gravado)' : 'Resultado'}>
              <Stack gap={4}>
                {resultado.diferenca.quantidade && <Text size="sm">Quantidade da OP: {resultado.diferenca.quantidade.antes} → {resultado.diferenca.quantidade.depois}</Text>}
                {resultado.diferenca.etapas.adicionadas.map((x) => <Text key={`ea${x}`} size="sm">Etapa incluída: {x}</Text>)}
                {resultado.diferenca.etapas.removidas.map((x) => <Text key={`er${x}`} size="sm">Etapa removida: {x}</Text>)}
                {resultado.diferenca.etapas.alteradas.map((x) => <Text key={`ec${x}`} size="sm">Etapa alterada: {x}</Text>)}
                {resultado.diferenca.materiais.adicionados.map((x) => <Text key={`ma${x}`} size="sm">Material incluído: {x}</Text>)}
                {resultado.diferenca.materiais.removidos.map((x) => <Text key={`mr${x}`} size="sm">Material removido: {x}</Text>)}
                {resultado.diferenca.materiais.alterados.map((x) => <Text key={`mc${x.descricao}`} size="sm">Material {x.descricao}: {x.de} → {x.para} {x.unidade}</Text>)}
                {resultado.faltas.map((f) => <Text key={`f${f.descricao}`} size="sm" c="red">Falta de {f.descricao}: precisa de {f.necessario} {f.unidade}, há {f.disponivel}</Text>)}
                {resultado.avisos.map((x, i) => <Text key={`av${i}`} size="sm" c="orange">{x}</Text>)}
                {resultado.autorizadoPor && <Text size="sm">Falta autorizada por supervisor.</Text>}
              </Stack>
            </Alert>
          )}

          <Stack gap="xs">
            <Text fw={600}>Histórico de ajustes</Text>
            {historico.length === 0 ? (
              <Text size="sm" c="dimmed">Nenhum ajuste registrado neste pedido.</Text>
            ) : (
              <Table.ScrollContainer minWidth={760}>
                <Table withTableBorder verticalSpacing={4}>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Quando</Table.Th><Table.Th>Ação</Table.Th><Table.Th>Campo</Table.Th><Table.Th>Orçado</Table.Th>
                      <Table.Th>Antes</Table.Th><Table.Th>Depois</Table.Th><Table.Th>Quem</Table.Th><Table.Th>Justificativa</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {historico.map((h) => (
                      <Table.Tr key={h.id}>
                        <Table.Td><Text size="xs">{new Date(h.criadoEm).toLocaleString('pt-BR')}</Text></Table.Td>
                        <Table.Td><Text size="xs">{ROTULO_ACAO[h.acao] ?? h.acao}</Text></Table.Td>
                        <Table.Td><Text size="xs">{h.rotulo ?? '—'}</Text></Table.Td>
                        <Table.Td><Text size="xs">{h.acao === 'FICHA' ? 'ver ficha' : fmt(h.valorOrcado, rotulos)}</Text></Table.Td>
                        <Table.Td><Text size="xs">{h.acao === 'FICHA' ? '—' : fmt(h.valorAntes, rotulos)}</Text></Table.Td>
                        <Table.Td><Text size="xs">{h.acao === 'FICHA' ? '—' : fmt(h.valorDepois, rotulos)}</Text></Table.Td>
                        <Table.Td>
                          <Text size="xs">{h.usuario ?? '—'}</Text>
                          {h.autorizadoPor && <Text size="xs" c="dimmed">autorizado por {h.autorizadoPor}</Text>}
                        </Table.Td>
                        <Table.Td><Text size="xs">{h.justificativa ?? '—'}</Text></Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
          </Stack>
        </>
      )}

      <Modal opened={!!faltas} onClose={() => setFaltas(null)} title="Falta de material em estoque" size="lg">
        <Stack gap="sm">
          <Table withTableBorder>
            <Table.Thead><Table.Tr><Table.Th>Material</Table.Th><Table.Th>Precisa</Table.Th><Table.Th>Disponível</Table.Th><Table.Th>Falta</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {(faltas ?? []).map((f) => (
                <Table.Tr key={f.descricao}>
                  <Table.Td>{f.descricao}</Table.Td><Table.Td>{f.necessario} {f.unidade}</Table.Td><Table.Td>{f.disponivel} {f.unidade}</Table.Td>
                  <Table.Td><Text c="red" fw={600}>{f.falta} {f.unidade}</Text></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Text size="sm">Para seguir mesmo assim, um supervisor com permissão para autorizar falta de material precisa informar e-mail e senha.</Text>
          <TextInput label="E-mail do supervisor" value={auth.email} onChange={(e) => setAuth((s) => ({ ...s, email: e.currentTarget.value }))} />
          <PasswordInput label="Senha" value={auth.senha} onChange={(e) => setAuth((s) => ({ ...s, senha: e.currentTarget.value }))} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setFaltas(null)}>Cancelar</Button>
            <Button color="orange" loading={trabalhando} disabled={!auth.email || !auth.senha}
              onClick={() => void enviar('aplicar', { email: auth.email.trim(), senha: auth.senha })}>
              Autorizar e aplicar
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={confirmaTudo} onClose={() => setConfirmaTudo(false)} title="Voltar a OP inteira ao orçado">
        <Stack gap="sm">
          <Text size="sm">Todos os ajustes ativos desta OP serão desfeitos e a produção volta ao que foi orçado. Etapas já iniciadas e materiais já liberados não são mexidos. A justificativa acima é obrigatória.</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirmaTudo(false)}>Cancelar</Button>
            <Button color="orange" loading={trabalhando} onClick={() => void reverter(null)}>Voltar ao orçado</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
