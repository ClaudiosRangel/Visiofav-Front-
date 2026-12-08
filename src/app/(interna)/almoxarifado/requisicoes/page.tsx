'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Title, Text, Stack, Group, Button, Table, Badge, Paper, Tabs, Loader, Center, Modal, Select, TextInput, Textarea, NumberInput,
  ActionIcon, SegmentedControl, Drawer, Alert, Pagination, Divider, Timeline, ThemeIcon,
} from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { notifications } from '@mantine/notifications'
import { IconPlus, IconTrash, IconCheck, IconX, IconTruckDelivery, IconAlertTriangle, IconShieldCheck, IconClock } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { getUserPerfil } from '@/hooks/usePerfilGuard'
import { STATUS_REQ, TIPOS, brl, dataHora, msgErro, qtd, type LocalRef, type Movimento, type ProdutoRef } from '../_lib'
import { OpSelect, ProdutoSelect } from '../_components/Seletores'
import { OpConsumoDrawer } from '../_components/OpConsumoDrawer'

interface Linha {
  id: string; numero: number; status: string; prioridade: string; solicitanteNome: string; setor: string | null
  opNumero: number | null; opReferencia: string | null; ordemProducaoId: string | null; centroNome: string | null
  necessarioEm: string | null; valorEstimado: number; exigeAprovacao: boolean; itens: number; criadoEm: string; atrasada: boolean
}
interface Item {
  id: string; produto: ProdutoRef | null; local: LocalRef | null
  quantidadeSolicitada: number; quantidadeAprovada: number | null; quantidadeAtendida: number
  valorEstimado: number; observacao: string | null; saldoLocal: number; disponivelLocal: number
}
interface Detalhe {
  id: string; numero: number; status: string; prioridade: string; setor: string | null; solicitanteNome: string
  ordemProducaoId: string | null; opNumero: number | null; opReferencia: string | null; centroNome: string | null
  necessarioEm: string | null; justificativa: string | null; exigeAprovacao: boolean; motivoExigencia: string | null
  valorEstimado: number; decididoPorNome: string | null; decididoEm: string | null; motivoDecisao: string | null
  atendidoPorNome: string | null; atendidoEm: string | null; criadoEm: string; itens: Item[]; movimentos: Movimento[]
}

const PRIORIDADE_COR: Record<string, string> = { BAIXA: 'gray', NORMAL: 'blue', ALTA: 'orange', URGENTE: 'red' }

const GRUPOS: { value: string; label: string; status?: string; minhas?: boolean }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'aprovar', label: 'Aguardando aprovação', status: 'AGUARDANDO_APROVACAO' },
  { value: 'atender', label: 'A atender', status: 'APROVADA,PARCIAL' },
  { value: 'concluidas', label: 'Atendidas', status: 'ATENDIDA' },
  { value: 'encerradas', label: 'Rejeitadas / canceladas', status: 'REJEITADA,CANCELADA' },
  { value: 'minhas', label: 'Minhas', minhas: true },
]

interface ItemNovo { chave: number; localId: string | null; produtoId: string | null; produto: string; quantidade: number | string; disponivel: number | null }

function NovaRequisicao({ opened, onClose, onCriada, locais }: { opened: boolean; onClose: () => void; onCriada: (r: { numero: number; status: string; motivoExigencia: string | null }) => void; locais: LocalRef[] }) {
  const [opId, setOpId] = useState<string | null>(null)
  const [centroId, setCentroId] = useState<string | null>(null)
  const [centros, setCentros] = useState<{ value: string; label: string }[]>([])
  const [setor, setSetor] = useState('')
  const [prioridade, setPrioridade] = useState('NORMAL')
  const [necessarioEm, setNecessarioEm] = useState<Date | null>(null)
  const [just, setJust] = useState('')
  const [itens, setItens] = useState<ItemNovo[]>([])
  const [salvando, setSalvando] = useState(false)

  const novoItem = useCallback((): ItemNovo => ({ chave: Date.now() + Math.random(), localId: locais[0]?.id ?? null, produtoId: null, produto: '', quantidade: '', disponivel: null }), [locais])

  useEffect(() => {
    if (!opened) return
    setOpId(null); setCentroId(null); setSetor(''); setPrioridade('NORMAL'); setNecessarioEm(null); setJust('')
    setItens([novoItem()])
    api.get('/centros-producao', { params: { status: 'true' } })
      .then(({ data }) => {
        const lista = Array.isArray(data) ? data : data?.dados ?? []
        setCentros(lista.map((c: { id: string; codigo: string; descricao: string }) => ({ value: c.id, label: `${c.codigo} — ${c.descricao}` })))
      })
      .catch(() => setCentros([]))
  }, [opened, novoItem])

  const valido = itens.length > 0 && itens.every((i) => i.produtoId && i.localId && Number(i.quantidade) > 0) && (!!opId || !!centroId || setor.trim().length > 0)

  async function enviar() {
    setSalvando(true)
    try {
      const { data } = await api.post('/almoxarifado/requisicoes', {
        ordemProducaoId: opId, centroProducaoId: centroId, setor: setor || null, prioridade,
        necessarioEm: necessarioEm ? necessarioEm.toISOString() : null, justificativa: just || null,
        itens: itens.map((i) => ({ produtoId: i.produtoId, localId: i.localId, quantidade: Number(i.quantidade) })),
      })
      onCriada(data)
      onClose()
    } catch (e) {
      notifications.show({ title: 'Não foi possível criar', message: msgErro(e), color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Nova requisição de material" size="xl" centered>
      <Stack gap="sm">
        <OpSelect value={opId} onChange={(id) => setOpId(id)} description="Para qual OP o material será usado" />
        <Group grow align="flex-start">
          <Select label="Centro de produção" placeholder="Opcional" searchable clearable data={centros} value={centroId} onChange={setCentroId} />
          <TextInput label="Setor" placeholder="Ex.: Impressão" value={setor} onChange={(e) => setSetor(e.currentTarget.value)} />
        </Group>
        <Group grow align="flex-start">
          <SegmentedControl value={prioridade} onChange={setPrioridade} data={[{ value: 'BAIXA', label: 'Baixa' }, { value: 'NORMAL', label: 'Normal' }, { value: 'ALTA', label: 'Alta' }, { value: 'URGENTE', label: 'Urgente' }]} />
          <DateInput label="Necessário até" valueFormat="DD/MM/YYYY" clearable minDate={new Date()} value={necessarioEm} onChange={(v) => setNecessarioEm(v ? new Date(v) : null)} />
        </Group>

        <Divider label="Materiais" labelPosition="left" />
        {itens.map((it, idx) => (
          <Paper key={it.chave} withBorder p="xs" radius="md">
            <Group align="flex-end" wrap="nowrap" gap="xs">
              <Select label={idx === 0 ? 'Local' : undefined} w={170} data={locais.map((l) => ({ value: l.id, label: l.nome }))} value={it.localId} allowDeselect={false}
                onChange={(v) => setItens((a) => a.map((x) => (x.chave === it.chave ? { ...x, localId: v } : x)))} />
              <div style={{ flex: 1 }}>
                <ProdutoSelect label={idx === 0 ? 'Material' : undefined} value={it.produtoId} localId={it.localId}
                  onChange={(id, p) => setItens((a) => a.map((x) => (x.chave === it.chave ? { ...x, produtoId: id, produto: p?.nome ?? '', disponivel: p ? p.disponivel : null } : x)))} />
              </div>
              <NumberInput label={idx === 0 ? 'Qtde' : undefined} w={110} min={0} decimalScale={4} decimalSeparator="," value={it.quantidade}
                onChange={(v) => setItens((a) => a.map((x) => (x.chave === it.chave ? { ...x, quantidade: v } : x)))} />
              <ActionIcon color="red" variant="subtle" disabled={itens.length === 1} onClick={() => setItens((a) => a.filter((x) => x.chave !== it.chave))}><IconTrash size={16} /></ActionIcon>
            </Group>
            {it.disponivel != null && Number(it.quantidade) > it.disponivel && (
              <Text size="xs" c="orange" mt={4}>Disponível {qtd(it.disponivel)}: a requisição será feita, mas o atendimento depende de reposição.</Text>
            )}
          </Paper>
        ))}
        <Button variant="light" size="xs" leftSection={<IconPlus size={14} />} onClick={() => setItens((a) => [...a, novoItem()])} style={{ alignSelf: 'flex-start' }}>Adicionar material</Button>

        <Textarea label="Justificativa" minRows={2} autosize value={just} onChange={(e) => setJust(e.currentTarget.value)} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button onClick={enviar} loading={salvando} disabled={!valido}>Enviar requisição</Button>
        </Group>
      </Stack>
    </Modal>
  )
}

function DetalheDrawer({ id, onClose, onMudou, podeDecidir, onAbrirOp }: { id: string | null; onClose: () => void; onMudou: () => void; podeDecidir: boolean; onAbrirOp: (id: string) => void }) {
  const [d, setD] = useState<Detalhe | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [qtds, setQtds] = useState<Record<string, number | string>>({})
  const [motivo, setMotivo] = useState('')
  const [acao, setAcao] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(() => {
    if (!id) return
    setCarregando(true)
    api.get(`/almoxarifado/requisicoes/${id}`).then(({ data }) => {
      setD(data)
      const q: Record<string, number | string> = {}
      for (const i of data.itens as Item[]) {
        q[i.id] = data.status === 'AGUARDANDO_APROVACAO' ? i.quantidadeSolicitada : Math.max(0, (i.quantidadeAprovada ?? 0) - i.quantidadeAtendida)
      }
      setQtds(q)
    }).catch(() => setD(null)).finally(() => setCarregando(false))
  }, [id])
  useEffect(() => { setAcao(null); setMotivo(''); carregar() }, [carregar])

  async function executar(tipo: 'aprovar' | 'rejeitar' | 'atender' | 'cancelar' | 'encerrar') {
    if (!d) return
    setOcupado(true)
    try {
      const corpo =
        tipo === 'aprovar' ? { itens: d.itens.map((i) => ({ id: i.id, quantidadeAprovada: Number(qtds[i.id] ?? 0) })), motivo: motivo || null }
        : tipo === 'atender' ? { itens: d.itens.map((i) => ({ id: i.id, quantidade: Number(qtds[i.id] ?? 0) })) }
        : tipo === 'rejeitar' || tipo === 'cancelar' ? { motivo }
        : {}
      await api.post(`/almoxarifado/requisicoes/${d.id}/${tipo}`, corpo)
      notifications.show({ title: 'Pronto', message: tipo === 'atender' ? 'Baixa registrada no estoque e no histórico.' : 'Requisição atualizada.', color: 'teal' })
      setAcao(null); setMotivo(''); onMudou(); carregar()
    } catch (e) {
      notifications.show({ title: 'Não foi possível concluir', message: msgErro(e), color: 'red' })
    } finally {
      setOcupado(false)
    }
  }

  const st = d ? STATUS_REQ[d.status] : null
  const aguardando = d?.status === 'AGUARDANDO_APROVACAO'
  const atendivel = d?.status === 'APROVADA' || d?.status === 'PARCIAL'
  const aberta = !!d && ['PENDENTE', 'AGUARDANDO_APROVACAO', 'APROVADA', 'PARCIAL'].includes(d.status)

  return (
    <Drawer opened={!!id} onClose={onClose} position="right" size="xl" title={<Text fw={700}>Requisição {d ? `#${d.numero}` : ''}</Text>}>
      {carregando || !d ? <Center py="xl"><Loader /></Center> : (
        <Stack gap="md">
          <Group justify="space-between">
            <Group gap="xs">
              <Badge size="lg" color={st?.cor} variant="light">{st?.label}</Badge>
              <Badge color={PRIORIDADE_COR[d.prioridade]} variant="outline">{d.prioridade}</Badge>
            </Group>
            <Text size="sm" fw={700}>{brl(d.valorEstimado)} <Text span size="xs" c="dimmed">estimado</Text></Text>
          </Group>

          <Paper withBorder p="md" radius="md">
            <Stack gap={6}>
              <Group justify="space-between"><Text size="sm" c="dimmed">Solicitante</Text><Text size="sm" fw={600}>{d.solicitanteNome}</Text></Group>
              <Group justify="space-between">
                <Text size="sm" c="dimmed">OP</Text>
                {d.ordemProducaoId ? <Badge style={{ cursor: 'pointer' }} variant="outline" onClick={() => onAbrirOp(d.ordemProducaoId!)}>OP {d.opReferencia ?? d.opNumero}</Badge> : <Text size="sm">—</Text>}
              </Group>
              <Group justify="space-between"><Text size="sm" c="dimmed">Centro / setor</Text><Text size="sm">{[d.centroNome, d.setor].filter(Boolean).join(' · ') || '—'}</Text></Group>
              <Group justify="space-between"><Text size="sm" c="dimmed">Necessário até</Text><Text size="sm" c={d.necessarioEm && new Date(d.necessarioEm) < new Date() && aberta ? 'red' : undefined}>{d.necessarioEm ? dataHora(d.necessarioEm).slice(0, 10) : '—'}</Text></Group>
              <Group justify="space-between"><Text size="sm" c="dimmed">Criada em</Text><Text size="sm">{dataHora(d.criadoEm)}</Text></Group>
              {d.justificativa && <Text size="sm" mt={4}>{d.justificativa}</Text>}
            </Stack>
          </Paper>

          {d.exigeAprovacao && (
            <Alert color={aguardando ? 'yellow' : 'gray'} icon={<IconShieldCheck size={16} />} title={aguardando ? 'Aguardando aprovação' : 'Passou por aprovação'}>
              <Text size="sm">{d.motivoExigencia}</Text>
              {d.decididoPorNome && <Text size="xs" c="dimmed">{d.decididoPorNome} · {dataHora(d.decididoEm)}{d.motivoDecisao ? ` · ${d.motivoDecisao}` : ''}</Text>}
            </Alert>
          )}
          {!d.exigeAprovacao && d.decididoPorNome && <Text size="xs" c="dimmed">{d.decididoPorNome} · {dataHora(d.decididoEm)}</Text>}

          <Table verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Material</Table.Th><Table.Th ta="right">Pedido</Table.Th><Table.Th ta="right">Disponível</Table.Th>
                <Table.Th ta="right">Atendido</Table.Th>{(aguardando && podeDecidir) || atendivel ? <Table.Th w={130}>{aguardando ? 'Aprovar' : 'Baixar agora'}</Table.Th> : null}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {d.itens.map((i) => (
                <Table.Tr key={i.id}>
                  <Table.Td><Text size="sm" fw={600} lineClamp={1}>{i.produto?.nome}</Text><Text size="xs" c="dimmed">{i.produto?.codigo} · {i.local?.nome}</Text></Table.Td>
                  <Table.Td ta="right">{qtd(i.quantidadeSolicitada)} {i.produto?.unidade}{i.quantidadeAprovada != null && i.quantidadeAprovada !== i.quantidadeSolicitada && <Text size="xs" c="dimmed">aprov. {qtd(i.quantidadeAprovada)}</Text>}</Table.Td>
                  <Table.Td ta="right"><Text size="sm" c={i.disponivelLocal >= i.quantidadeSolicitada ? 'teal' : 'orange'}>{qtd(i.disponivelLocal)}</Text></Table.Td>
                  <Table.Td ta="right">{qtd(i.quantidadeAtendida)}</Table.Td>
                  {((aguardando && podeDecidir) || atendivel) && (
                    <Table.Td>
                      <NumberInput size="xs" min={0} decimalScale={4} decimalSeparator="," value={qtds[i.id] ?? ''} onChange={(v) => setQtds((q) => ({ ...q, [i.id]: v }))} />
                    </Table.Td>
                  )}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>

          {acao && (
            <Textarea label={acao === 'rejeitar' ? 'Motivo da rejeição' : 'Motivo do cancelamento'} required={acao === 'rejeitar'} minRows={2} autosize value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
          )}

          <Group justify="flex-end">
            {aguardando && podeDecidir && !acao && (
              <>
                <Button color="red" variant="light" leftSection={<IconX size={16} />} onClick={() => setAcao('rejeitar')}>Rejeitar</Button>
                <Button leftSection={<IconCheck size={16} />} loading={ocupado} onClick={() => executar('aprovar')}>Aprovar e reservar</Button>
              </>
            )}
            {atendivel && !acao && (
              <>
                {d.status === 'PARCIAL' && <Button variant="default" onClick={() => executar('encerrar')} loading={ocupado}>Encerrar (liberar o restante)</Button>}
                <Button leftSection={<IconTruckDelivery size={16} />} loading={ocupado} onClick={() => executar('atender')}>Dar baixa e entregar</Button>
              </>
            )}
            {aberta && !acao && d.status !== 'PARCIAL' && <Button variant="subtle" color="gray" onClick={() => setAcao('cancelar')}>Cancelar requisição</Button>}
            {acao && (
              <>
                <Button variant="default" onClick={() => setAcao(null)}>Voltar</Button>
                <Button color="red" loading={ocupado} disabled={acao === 'rejeitar' && motivo.trim().length < 5} onClick={() => executar(acao as 'rejeitar' | 'cancelar')}>
                  Confirmar {acao === 'rejeitar' ? 'rejeição' : 'cancelamento'}
                </Button>
              </>
            )}
          </Group>

          {d.movimentos.length > 0 && (
            <Paper withBorder p="md" radius="md">
              <Text fw={600} size="sm" mb="sm">Baixas realizadas</Text>
              <Timeline bulletSize={20} lineWidth={2}>
                {d.movimentos.map((m) => (
                  <Timeline.Item key={m.id} color={TIPOS[m.tipo]?.cor} bullet={<ThemeIcon size={20} radius="xl" color={TIPOS[m.tipo]?.cor}><IconTruckDelivery size={12} /></ThemeIcon>}
                    title={<Text size="sm" fw={600}>{qtd(Math.abs(m.quantidade), 4)} {m.produto?.unidade} · {m.produto?.nome}</Text>}>
                    <Text size="xs" c="dimmed">{dataHora(m.criadoEm)} · baixado por {m.usuarioNome} · {brl(Math.abs(m.valorMedio))} · movimento #{m.numero}</Text>
                  </Timeline.Item>
                ))}
              </Timeline>
            </Paper>
          )}
        </Stack>
      )}
    </Drawer>
  )
}

export default function RequisicoesPage() {
  useEffect(() => { document.title = 'Almoxarifado - Requisições' }, [])
  const [grupo, setGrupo] = useState('todas')
  const [dados, setDados] = useState<{ total: number; page: number; limit: number; dados: Linha[] } | null>(null)
  const [page, setPage] = useState(1)
  const [busca, setBusca] = useState('')
  const [buscaAp, setBuscaAp] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [locais, setLocais] = useState<LocalRef[]>([])
  const [nova, setNova] = useState(false)
  const [detalheId, setDetalheId] = useState<string | null>(null)
  const [opId, setOpId] = useState<string | null>(null)
  const [aprovadores, setAprovadores] = useState<string[]>([])
  const perfil = typeof window !== 'undefined' ? getUserPerfil() : ''
  const podeDecidir = perfil === 'SUPER_ADMIN' || aprovadores.includes(perfil ?? '')

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)
    const st = sp.get('status')
    if (st) setGrupo(GRUPOS.find((g) => g.status === st)?.value ?? 'todas')
    if (sp.get('nova') === '1') setNova(true)
    api.get('/almoxarifado/locais').then(({ data }) => setLocais((data as (LocalRef & { status: boolean })[]).filter((l) => l.status)))
    api.get('/almoxarifado/config').then(({ data }) => setAprovadores(data.perfisAprovadores ?? [])).catch(() => setAprovadores([]))
  }, [])

  const carregar = useCallback(() => {
    const g = GRUPOS.find((x) => x.value === grupo)
    setCarregando(true)
    api.get('/almoxarifado/requisicoes', { params: { status: g?.status, minhas: g?.minhas || undefined, busca: buscaAp || undefined, page, limit: 30 } })
      .then(({ data }) => setDados(data))
      .catch((e) => notifications.show({ title: 'Erro', message: msgErro(e), color: 'red' }))
      .finally(() => setCarregando(false))
  }, [grupo, buscaAp, page])
  useEffect(() => { carregar() }, [carregar])

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Requisições de material</Title>
          <Text size="sm" c="dimmed">Quem pediu, para qual OP, quem aprovou e quem entregou, tudo registrado.</Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setNova(true)} disabled={!locais.length}>Nova requisição</Button>
      </Group>

      <Tabs value={grupo} onChange={(v) => { setGrupo(v ?? 'todas'); setPage(1) }}>
        <Tabs.List>{GRUPOS.map((g) => <Tabs.Tab key={g.value} value={g.value}>{g.label}</Tabs.Tab>)}</Tabs.List>
      </Tabs>

      <TextInput placeholder="Buscar por nº, OP, setor ou solicitante (Enter)" w={380} value={busca} onChange={(e) => setBusca(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { setPage(1); setBuscaAp(busca) } }} />

      <Paper withBorder radius="md">
        {carregando && !dados ? <Center py="xl"><Loader /></Center> : (
          <Table highlightOnHover verticalSpacing="xs">
            <Table.Thead><Table.Tr><Table.Th>#</Table.Th><Table.Th>Status</Table.Th><Table.Th>Solicitante</Table.Th><Table.Th>OP / destino</Table.Th><Table.Th>Itens</Table.Th><Table.Th ta="right">Estimado</Table.Th><Table.Th>Necessário até</Table.Th><Table.Th>Criada</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {(dados?.dados ?? []).map((r) => (
                <Table.Tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => setDetalheId(r.id)}>
                  <Table.Td fw={700}>{r.numero}</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Badge color={STATUS_REQ[r.status]?.cor} variant="light">{STATUS_REQ[r.status]?.label ?? r.status}</Badge>
                      {r.prioridade !== 'NORMAL' && <Badge size="xs" color={PRIORIDADE_COR[r.prioridade]} variant="filled">{r.prioridade}</Badge>}
                    </Group>
                  </Table.Td>
                  <Table.Td>{r.solicitanteNome}</Table.Td>
                  <Table.Td>{r.ordemProducaoId ? <Badge variant="outline">OP {r.opReferencia ?? r.opNumero}</Badge> : <Text size="sm">{r.setor ?? r.centroNome ?? '—'}</Text>}</Table.Td>
                  <Table.Td>{r.itens}</Table.Td>
                  <Table.Td ta="right">{brl(r.valorEstimado)}</Table.Td>
                  <Table.Td>
                    {r.necessarioEm ? (
                      <Group gap={4} wrap="nowrap">{r.atrasada ? <IconAlertTriangle size={14} color="var(--mantine-color-red-6)" /> : <IconClock size={14} />}<Text size="sm" c={r.atrasada ? 'red' : undefined}>{dataHora(r.necessarioEm).slice(0, 10)}</Text></Group>
                    ) : '—'}
                  </Table.Td>
                  <Table.Td><Text size="xs">{dataHora(r.criadoEm)}</Text></Table.Td>
                </Table.Tr>
              ))}
              {dados && dados.dados.length === 0 && <Table.Tr><Table.Td colSpan={8}><Text ta="center" c="dimmed" py="lg">Nenhuma requisição aqui.</Text></Table.Td></Table.Tr>}
            </Table.Tbody>
          </Table>
        )}
      </Paper>
      {dados && dados.total > dados.limit && <Group justify="center"><Pagination total={Math.ceil(dados.total / dados.limit)} value={page} onChange={setPage} /></Group>}

      <NovaRequisicao
        opened={nova} onClose={() => setNova(false)} locais={locais}
        onCriada={(r) => {
          notifications.show({
            title: `Requisição #${r.numero} criada`,
            message: r.status === 'AGUARDANDO_APROVACAO' ? `Enviada para aprovação. ${r.motivoExigencia ?? ''}` : 'Aprovada automaticamente: o material já está reservado.',
            color: r.status === 'AGUARDANDO_APROVACAO' ? 'yellow' : 'teal',
          })
          carregar()
        }}
      />
      <DetalheDrawer id={detalheId} onClose={() => setDetalheId(null)} onMudou={carregar} podeDecidir={podeDecidir} onAbrirOp={setOpId} />
      <OpConsumoDrawer opId={opId} onClose={() => setOpId(null)} />
    </Stack>
  )
}
