'use client'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import {
  ActionIcon, Badge, Button, Divider, Group, LoadingOverlay, Modal, NumberInput, Progress,
  ScrollArea, Select, SegmentedControl, Stack, Text, TextInput, Tooltip, Alert,
} from '@mantine/core'
import {
  IconSearch, IconFocusCentered, IconChevronLeft, IconChevronRight, IconX, IconSettings,
  IconAlertTriangle, IconBox, IconStack2, IconWeight, IconCalendarDue, IconClockHour4, IconBuildingFactory2,
} from '@tabler/icons-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { montarLayout, type SlotLayout } from './layout3d'
import { FAIXAS_FEFO, COR_FIFO_ANTIGO, COR_FIFO_NOVO, COR_OCUPACAO, faixaFefo, faixasIdadePorProduto, corProduto, hslParaHex } from './cores'
import type { DadosMapa3D, EnderecoDTO, LayoutParams, ModoCor, SaldoDTO } from './tipos'
import { SITUACOES_ENDERECO, ESTRATEGIAS_ENDERECO, TIPOS_ENDERECO, rotulo } from '@/lib/enderecoDominios'
import { useSearchParams } from 'next/navigation'

const Cena3D = dynamic(() => import('./Cena3D'), {
  ssr: false,
  loading: () => <div style={{ height: '100%', background: '#050810' }} />,
})

const fmt = (v: number | null | undefined, casas = 0) =>
  v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
const fmtData = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—')
const chaveSaldo = (s: SaldoDTO) => `${s.produtoId}|${s.lote ?? ''}`
const rotuloEndereco = (e: EnderecoDTO) => e.codigo ?? `${e.rua}-${e.predio}-${e.nivel}-${e.apto}`

const painel: React.CSSProperties = {
  background: 'rgba(10,16,30,.78)', border: '1px solid rgba(125,211,252,.18)',
  borderRadius: 14, backdropFilter: 'blur(14px)', color: '#e2e8f0',
}

export default function Mapa3DPage() {
  return (
    <Suspense fallback={null}>
      <Mapa3DConteudo />
    </Suspense>
  )
}

function Mapa3DConteudo() {
  useModuloGuard('WMS')
  const qc = useQueryClient()
  const sp = useSearchParams()
  const depositoUrl = sp.get('depositoId')
  const enderecoUrl = sp.get('enderecoId')
  const [depositoId, setDepositoId] = useState<string | null>(depositoUrl)
  const [enderecoUrlAplicado, setEnderecoUrlAplicado] = useState(false)
  const [modo, setModo] = useState<ModoCor>('FEFO')
  const [busca, setBusca] = useState('')
  const [ruaFiltro, setRuaFiltro] = useState<string | null>(null)
  const [faixaFiltro, setFaixaFiltro] = useState<string | null>(null)
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null)
  const [saldoFoco, setSaldoFoco] = useState<string | null>(null)
  const [sinal, setSinal] = useState(0)
  const [configAberta, setConfigAberta] = useState(false)

  const depositos = useQuery({
    queryKey: ['mapa3d-depositos'],
    queryFn: async () => (await api.get('/mapa-3d/depositos')).data.data as { id: string; descricao: string }[],
  })
  useEffect(() => {
    if (!depositoId && depositos.data?.length) setDepositoId(depositos.data[0].id)
  }, [depositos.data, depositoId])

  const dados = useQuery({
    queryKey: ['mapa3d-dados', depositoId],
    enabled: !!depositoId,
    queryFn: async () => (await api.get('/mapa-3d/dados', { params: { depositoId } })).data as DadosMapa3D,
  })

  const layout = useMemo(
    () => (dados.data ? montarLayout(dados.data.data, dados.data.layout) : null),
    [dados.data],
  )
  // Vindo do Painel de Mapeamento: voa direto até o endereço informado na URL (uma vez).
  useEffect(() => {
    if (enderecoUrlAplicado || !enderecoUrl || !dados.data) return
    if (dados.data.data.some((e) => e.id === enderecoUrl)) setSelecionadoId(enderecoUrl)
    setEnderecoUrlAplicado(true)
  }, [dados.data, enderecoUrl, enderecoUrlAplicado])
  const faixasIdade = useMemo(() => faixasIdadePorProduto(dados.data?.data ?? []), [dados.data])
  const ruas = useMemo(
    () => [...new Set((dados.data?.data ?? []).map((e) => e.rua ?? '0'))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    [dados.data],
  )

  const buscaNorm = busca.trim().toLowerCase()
  const temFiltro = !!buscaNorm || !!ruaFiltro || !!faixaFiltro
  const atende = useCallback(
    (slot: SlotLayout, s: SaldoDTO) => {
      if (ruaFiltro && (slot.end.rua ?? '0') !== ruaFiltro) return false
      if (faixaFiltro && faixaFefo(s.diasParaVencer).id !== faixaFiltro) return false
      if (!buscaNorm) return true
      return [
        s.codigo, s.nome, s.lote ?? '', rotuloEndereco(slot.end),
        s.op ? `op ${s.op.referencia}` : '', s.op?.cliente ?? '',
      ].some((t) => t.toLowerCase().includes(buscaNorm))
    },
    [ruaFiltro, faixaFiltro, buscaNorm],
  )

  const ordenados = useMemo(
    () => (layout ? [...layout.slots].sort((a, b) => a.x - b.x || a.z - b.z || a.y - b.y) : []),
    [layout],
  )
  const navegar = useCallback(
    (delta: number) => {
      if (!ordenados.length) return
      const i = ordenados.findIndex((s) => s.end.id === selecionadoId)
      const prox = ordenados[(i + delta + ordenados.length) % ordenados.length]
      setSelecionadoId(prox.end.id)
      setSaldoFoco(null)
    },
    [ordenados, selecionadoId],
  )
  useEffect(() => {
    const h = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement
      if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return
      if (ev.key === 'ArrowRight') navegar(1)
      else if (ev.key === 'ArrowLeft') navegar(-1)
      else if (ev.key === 'Escape') setSelecionadoId(null)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [navegar])

  const kpis = useMemo(() => {
    const lista = dados.data?.data ?? []
    let ocupados = 0, bloqueados = 0, paletes = 0, peso = 0, vencidos = 0, criticos = 0
    for (const e of lista) {
      if (e.bloqueado) bloqueados++
      if (e.saldos.length) ocupados++
      for (const s of e.saldos) {
        paletes += s.composicao.totalPaletes
        peso += s.composicao.pesoTotalKg ?? 0
        const f = faixaFefo(s.diasParaVencer).id
        if (f === 'vencido') vencidos++
        else if (f === 'critico') criticos++
      }
    }
    return { total: lista.length, ocupados, bloqueados, paletes, peso, vencidos, criticos }
  }, [dados.data])

  const selecionado = useMemo(
    () => dados.data?.data.find((e) => e.id === selecionadoId) ?? null,
    [dados.data, selecionadoId],
  )

  return (
    <div
      data-mantine-color-scheme="dark"
      style={{ position: 'relative', height: 'calc(100vh - 90px)', minHeight: 620, borderRadius: 16, overflow: 'hidden', background: '#050810' }}
    >
      <LoadingOverlay visible={dados.isLoading || depositos.isLoading} />
      {layout && layout.slots.length > 0 && (
        <Cena3D
          layout={layout}
          modo={modo}
          faixasIdade={faixasIdade}
          selecionadoId={selecionadoId}
          onSelecionar={(id) => { setSelecionadoId(id); setSaldoFoco(null) }}
          atende={atende}
          temFiltro={temFiltro}
          visaoGeralSinal={sinal}
          saldoFocoChave={saldoFoco}
        />
      )}

      {dados.data && dados.data.total === 0 && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <Alert color="blue" title="Depósito sem endereços" style={{ maxWidth: 420 }}>
            Cadastre endereços neste depósito (Configurador → Endereços) para visualizá-lo em 3D.
          </Alert>
        </div>
      )}

      {/* Barra superior */}
      <div style={{ ...painel, position: 'absolute', top: 12, left: 12, right: selecionado ? 412 : 12, padding: 10 }}>
        <Group gap="sm" wrap="wrap">
          <Select
            size="xs" w={190} placeholder="Depósito" data={(depositos.data ?? []).map((d) => ({ value: d.id, label: d.descricao }))}
            value={depositoId} onChange={(v) => { setDepositoId(v); setSelecionadoId(null) }} allowDeselect={false}
          />
          <SegmentedControl
            size="xs" value={modo} onChange={(v) => { setModo(v as ModoCor); setFaixaFiltro(null) }}
            data={[{ value: 'FEFO', label: 'FEFO (validade)' }, { value: 'FIFO', label: 'FIFO (entrada)' }, { value: 'OCUPACAO', label: 'Ocupação' }, { value: 'PRODUTO', label: 'Produto' }]}
          />
          <TextInput
            size="xs" w={260} placeholder="Produto, OP, cliente, lote ou endereço" leftSection={<IconSearch size={14} />}
            value={busca} onChange={(e) => setBusca(e.currentTarget.value)}
            rightSection={busca ? <ActionIcon size="xs" variant="subtle" onClick={() => setBusca('')}><IconX size={12} /></ActionIcon> : null}
          />
          <Select size="xs" w={110} placeholder="Rua" clearable data={ruas.map((r) => ({ value: r, label: `Rua ${r}` }))} value={ruaFiltro} onChange={setRuaFiltro} />
          <Tooltip label="Visão geral do galpão"><ActionIcon variant="light" onClick={() => { setSelecionadoId(null); setSinal((s) => s + 1) }}><IconFocusCentered size={16} /></ActionIcon></Tooltip>
          <Tooltip label="Parâmetros do layout"><ActionIcon variant="light" onClick={() => setConfigAberta(true)}><IconSettings size={16} /></ActionIcon></Tooltip>
        </Group>
      </div>

      {/* KPIs */}
      {dados.data && dados.data.total > 0 && (
        <div style={{ ...painel, position: 'absolute', left: 12, bottom: 12, padding: '10px 14px' }}>
          <Group gap="lg">
            <Kpi rotulo="Endereços" valor={fmt(kpis.total)} />
            <Kpi rotulo="Ocupados" valor={`${fmt(kpis.ocupados)} (${fmt((kpis.ocupados / Math.max(1, kpis.total)) * 100)}%)`} />
            <Kpi rotulo="Paletes" valor={fmt(kpis.paletes)} />
            <Kpi rotulo="Peso" valor={`${fmt(kpis.peso / 1000, 1)} t`} />
            <Kpi rotulo="Vencidos" valor={fmt(kpis.vencidos)} cor={kpis.vencidos ? '#f87171' : undefined} />
            <Kpi rotulo="Vencem ≤30d" valor={fmt(kpis.criticos)} cor={kpis.criticos ? '#fb923c' : undefined} />
          </Group>
        </div>
      )}

      {/* Legenda */}
      <div style={{ ...painel, position: 'absolute', right: selecionado ? 412 : 12, bottom: 12, padding: '10px 14px', maxWidth: 270 }}>
        <Legenda modo={modo} faixaFiltro={faixaFiltro} onFaixa={setFaixaFiltro} />
      </div>

      {dados.data?.truncado && (
        <Alert color="yellow" style={{ position: 'absolute', top: 70, left: 12 }} icon={<IconAlertTriangle size={16} />}>
          Depósito muito grande: exibindo os primeiros 30.000 endereços.
        </Alert>
      )}

      {selecionado && (
        <PainelEndereco
          e={selecionado} modo={modo} saldoFoco={saldoFoco} onFoco={setSaldoFoco}
          onFechar={() => setSelecionadoId(null)} onNavegar={navegar}
        />
      )}

      {depositoId && (
        <ModalLayout
          aberto={configAberta} onFechar={() => setConfigAberta(false)} depositoId={depositoId}
          atual={dados.data?.layout}
          onSalvo={() => qc.invalidateQueries({ queryKey: ['mapa3d-dados', depositoId] })}
        />
      )}
    </div>
  )
}

function Kpi({ rotulo, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div>
      <Text size="10px" c="dimmed" tt="uppercase" fw={600}>{rotulo}</Text>
      <Text size="sm" fw={700} style={{ color: cor ?? '#f1f5f9' }}>{valor}</Text>
    </div>
  )
}

function Legenda({ modo, faixaFiltro, onFaixa }: { modo: ModoCor; faixaFiltro: string | null; onFaixa: (v: string | null) => void }) {
  const Item = ({ cor, texto, onClick, ativo }: { cor: string; texto: string; onClick?: () => void; ativo?: boolean }) => (
    <Group gap={8} wrap="nowrap" onClick={onClick} style={{ cursor: onClick ? 'pointer' : 'default', opacity: ativo === false ? 0.4 : 1 }}>
      <span style={{ width: 12, height: 12, borderRadius: 3, background: cor, display: 'inline-block', boxShadow: `0 0 8px ${cor}` }} />
      <Text size="xs">{texto}</Text>
    </Group>
  )
  if (modo === 'FEFO') {
    return (
      <Stack gap={4}>
        <Text size="xs" fw={700}>FEFO · primeiro a vencer, primeiro a sair</Text>
        {FAIXAS_FEFO.map((f) => (
          <Item key={f.id} cor={f.cor} texto={f.rotulo} ativo={!faixaFiltro || faixaFiltro === f.id} onClick={() => onFaixa(faixaFiltro === f.id ? null : f.id)} />
        ))}
        <Text size="10px" c="dimmed">Clique numa faixa para isolar.</Text>
      </Stack>
    )
  }
  if (modo === 'FIFO') {
    return (
      <Stack gap={6}>
        <Text size="xs" fw={700}>FIFO · primeiro a entrar, primeiro a sair</Text>
        <div style={{ height: 10, borderRadius: 5, background: `linear-gradient(90deg, ${COR_FIFO_NOVO}, ${COR_FIFO_ANTIGO})` }} />
        <Group justify="space-between"><Text size="10px">Mais novo</Text><Text size="10px">Mais antigo (sai 1º)</Text></Group>
        <Text size="10px" c="dimmed">Comparado entre saldos do mesmo produto. Azul = único saldo.</Text>
      </Stack>
    )
  }
  if (modo === 'OCUPACAO') {
    return (
      <Stack gap={4}>
        <Text size="xs" fw={700}>Ocupação</Text>
        <Item cor={COR_OCUPACAO.livre} texto="Vago" />
        <Item cor={COR_OCUPACAO.parcial} texto="Palete incompleto" />
        <Item cor={COR_OCUPACAO.cheio} texto="Palete completo" />
        <Item cor={COR_OCUPACAO.quarentena} texto="Quarentena" />
        <Item cor={COR_OCUPACAO.bloqueado} texto="Bloqueado" />
      </Stack>
    )
  }
  return <Text size="xs">Cada produto tem uma cor própria.</Text>
}

function PainelEndereco({ e, modo, saldoFoco, onFoco, onFechar, onNavegar }: {
  e: EnderecoDTO; modo: ModoCor; saldoFoco: string | null
  onFoco: (k: string | null) => void; onFechar: () => void; onNavegar: (d: number) => void
}) {
  const pesoTotal = e.saldos.reduce((a, s) => a + (s.composicao.pesoTotalKg ?? 0), 0)
  const capKg = e.capacidadeNivel?.pesoMaximoKg ?? e.estrutura?.capacidadeKg ?? null
  const paletes = e.saldos.reduce((a, s) => a + s.composicao.totalPaletes, 0)
  const capPaletes = e.capacidadeNivel?.paletesMaximo ?? null
  return (
    <div style={{ ...painel, position: 'absolute', top: 12, right: 12, bottom: 12, width: 388, display: 'flex', flexDirection: 'column' }}>
      <Group justify="space-between" p="sm" wrap="nowrap">
        <Group gap={4}>
          <ActionIcon variant="subtle" onClick={() => onNavegar(-1)}><IconChevronLeft size={18} /></ActionIcon>
          <ActionIcon variant="subtle" onClick={() => onNavegar(1)}><IconChevronRight size={18} /></ActionIcon>
        </Group>
        <Text fw={800} size="lg" style={{ color: '#fde047' }}>{rotuloEndereco(e)}</Text>
        <ActionIcon variant="subtle" onClick={onFechar}><IconX size={18} /></ActionIcon>
      </Group>
      <Divider color="rgba(125,211,252,.18)" />
      <ScrollArea style={{ flex: 1 }} p="sm">
        <Stack gap="sm" p="sm">
          <Group gap={6}>
            <Badge variant="light" color="cyan">Rua {e.rua}</Badge>
            <Badge variant="light" color="cyan">Prédio {e.predio}</Badge>
            <Badge variant="light" color="cyan">Nível {e.nivel}</Badge>
            <Badge variant="light" color="cyan">Apto {e.apto}</Badge>
          </Group>
          <Group gap={6}>
            {e.area && <Badge variant="outline" color="gray">{e.area}</Badge>}
            <Badge variant="outline" color="gray">{rotulo(SITUACOES_ENDERECO, e.tipo)}</Badge>
            {e.estrategia && <Badge variant="outline" color="gray">{rotulo(ESTRATEGIAS_ENDERECO, e.estrategia)}</Badge>}
            {e.tipoEndereco && <Badge variant="outline" color="gray">{rotulo(TIPOS_ENDERECO, e.tipoEndereco)}</Badge>}
            {e.zona && <Badge variant="outline" color="gray">Zona {e.zona}</Badge>}
            {e.bloqueado && <Badge color="red">Bloqueado</Badge>}
            {e.quarentena && <Badge color="grape">Quarentena</Badge>}
            {e.inventarioAtivo && <Badge color="orange">Em inventário</Badge>}
          </Group>
          {e.bloqueado && e.motivoBloqueio && <Text size="xs" c="red.3">Motivo: {e.motivoBloqueio}</Text>}

          {e.estrutura && (
            <Stack gap={2}>
              <Text size="xs" fw={700} c="dimmed" tt="uppercase">Estrutura</Text>
              <Text size="sm">{e.estrutura.descricao} · {e.estrutura.tipo.replace('_', ' ')}</Text>
              <Text size="xs" c="dimmed">
                L {fmt(e.estrutura.largura, 2)} × A {fmt(e.estrutura.altura, 2)} × C {fmt(e.estrutura.comprimento, 2)} m
              </Text>
              <Text size="xs" c="dimmed">
                {e.estrutura.paletesPorPosicao ?? 2} palete(s) por posição
                {e.estrutura.capacidadePaleteKg ? ` · ${fmt(e.estrutura.capacidadePaleteKg)} kg por palete` : ''}
              </Text>
              {e.estrutura.cubagemPalete?.valor != null && (
                <Text size="xs" c="dimmed">
                  Cubagem por palete pulmão: {fmt(e.estrutura.cubagemPalete.valor, 3)} m³
                  {e.estrutura.cubagemPalete.modo === 'MANUAL' ? ' (informada)' : ' (calculada)'}
                </Text>
              )}
            </Stack>
          )}

          <Stack gap={4}>
            <Group justify="space-between"><Text size="xs" c="dimmed">Carga / capacidade</Text>
              <Text size="xs">{fmt(pesoTotal, 1)} kg{capKg ? ` / ${fmt(capKg)} kg` : ''}</Text></Group>
            {capKg ? <Progress value={Math.min(100, (pesoTotal / capKg) * 100)} color={pesoTotal > capKg ? 'red' : 'cyan'} size="sm" /> : null}
            {capPaletes != null && (
              <Text size="xs" c={paletes > capPaletes ? 'red.3' : 'dimmed'}>
                Paletes: {paletes} / {capPaletes}{paletes > capPaletes ? ' · acima da capacidade' : ''}
              </Text>
            )}
          </Stack>

          <Divider color="rgba(125,211,252,.12)" />
          {e.saldos.length === 0 && <Text size="sm" c="dimmed">Endereço vazio.</Text>}
          {e.saldos.map((s) => (
            <CartaoSaldo key={chaveSaldo(s)} s={s} modo={modo} ativo={saldoFoco === chaveSaldo(s)} onClick={() => onFoco(saldoFoco === chaveSaldo(s) ? null : chaveSaldo(s))} />
          ))}
        </Stack>
      </ScrollArea>
    </div>
  )
}

function CartaoSaldo({ s, ativo, onClick }: { s: SaldoDTO; modo: ModoCor; ativo: boolean; onClick: () => void }) {
  const c = s.composicao
  const f = faixaFefo(s.diasParaVencer)
  return (
    <div
      onClick={onClick}
      style={{
        cursor: 'pointer', padding: 10, borderRadius: 10,
        border: `1px solid ${ativo ? '#fde047' : 'rgba(125,211,252,.2)'}`,
        background: ativo ? 'rgba(253,224,71,.06)' : 'rgba(15,23,42,.6)',
      }}
    >
      <Group gap={8} wrap="nowrap" align="flex-start">
        <span style={{ width: 6, alignSelf: 'stretch', borderRadius: 3, background: hslParaHex(corProduto(s.produtoId)) }} />
        <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
          <Text size="xs" c="dimmed">{s.codigo}</Text>
          <Text size="sm" fw={700} lineClamp={2}>{s.nome}</Text>
          <Group gap={6} mt={2}>
            <Badge size="sm" color="blue" variant="light">Lote {s.lote ?? '—'}</Badge>
            <Badge size="sm" variant="light" style={{ background: `${f.cor}33`, color: f.cor }} leftSection={<IconCalendarDue size={11} />}>
              {s.validade ? `${fmtData(s.validade)} (${s.diasParaVencer}d)` : 'Sem validade'}
            </Badge>
            <Badge size="sm" color="gray" variant="light" leftSection={<IconClockHour4 size={11} />}>{s.idadeDias}d no endereço</Badge>
            {s.bloqueado && <Badge size="sm" color="red">Lote bloqueado</Badge>}
            {s.demonstracao && <Badge size="sm" color="grape" variant="light">Demonstração</Badge>}
          </Group>
        </Stack>
      </Group>

      {s.op && (
        <div style={{ marginTop: 8, padding: '6px 8px', borderRadius: 8, background: 'rgba(253,224,71,.07)', border: '1px solid rgba(253,224,71,.25)' }}>
          <Group gap={6} wrap="nowrap">
            <IconBuildingFactory2 size={14} color="#fde047" />
            <Text size="xs" fw={700} style={{ color: '#fde047' }}>OP {s.op.referencia}</Text>
            <Badge size="xs" variant="light" color="gray">{s.op.status.replace('_', ' ')}</Badge>
          </Group>
          <Text size="xs" mt={2}><b>Cliente:</b> {s.op.cliente ?? 'não informado'}</Text>
          {s.op.produtoOp && <Text size="xs" lineClamp={2}><b>Produto da OP:</b> {s.op.produtoOp}</Text>}
          <Text size="xs" c="dimmed">
            Qtde da OP {fmt(s.op.quantidade)}{s.op.entrega ? ` · entrega ${fmtData(s.op.entrega)}` : ''}
          </Text>
        </div>
      )}

      <Divider my={8} color="rgba(125,211,252,.12)" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <Dado icone={<IconBox size={13} />} rotulo="Quantidade" valor={`${fmt(c.quantidadeUnidades)} ${s.unidade}`} />
        <Dado icone={<IconBox size={13} />} rotulo="Caixas" valor={`${fmt(c.caixasTotal)} (${c.unidadesPorCaixa} un/cx)`} />
        <Dado icone={<IconStack2 size={13} />} rotulo="Paletes" valor={c.semPaletizacao ? 'Sem paletização' : `${c.paletesCheios} cheio(s)${c.paleteParcial ? ' + 1 parcial' : ''}`} />
        <Dado icone={<IconStack2 size={13} />} rotulo="Lastro × camadas" valor={c.lastro && c.camadas ? `${c.lastro} × ${c.camadas} = ${c.caixasPorPalete} cx` : '—'} />
        <Dado icone={<IconWeight size={13} />} rotulo="Peso caixa" valor={c.pesoCaixaKg != null ? `${fmt(c.pesoCaixaKg, 2)} kg` : '—'} />
        <Dado icone={<IconWeight size={13} />} rotulo="Peso total" valor={c.pesoTotalKg != null ? `${fmt(c.pesoTotalKg, 1)} kg` : '—'} />
        <Dado rotulo="Caixa (C×L×A)" valor={c.caixaCm ? `${fmt(c.caixaCm.comprimento)}×${fmt(c.caixaCm.largura)}×${fmt(c.caixaCm.altura)} cm` : '—'} />
        <Dado rotulo="Altura palete cheio" valor={c.alturaPaleteCheioM != null ? `${fmt(c.alturaPaleteCheioM, 2)} m` : '—'} />
      </div>
      {c.paleteParcial && (
        <Text size="xs" c="dimmed" mt={6}>
          Palete parcial: {c.paleteParcial.caixas} cx ({c.paleteParcial.camadasCheias} camada(s) cheia(s)
          {c.paleteParcial.caixasUltimaCamada ? ` + ${c.paleteParcial.caixasUltimaCamada} cx na última` : ''}).
        </Text>
      )}
      {s.sku?.tipoPalete && <Text size="xs" c="dimmed">Tipo de palete: {s.sku.tipoPalete}</Text>}
      {!c.caixaCm && (
        <Text size="xs" c="yellow.4" mt={4}>Dimensões da caixa não cadastradas no SKU: carga exibida como bloco.</Text>
      )}
      {c.semPaletizacao && (
        <Text size="xs" c="yellow.4">Informe lastro e camada no SKU para montar o palete exato.</Text>
      )}
      <Text size="10px" c="dimmed" mt={4}>Entrada = última atualização do saldo no endereço.</Text>
    </div>
  )
}

function Dado({ icone, rotulo, valor }: { icone?: React.ReactNode; rotulo: string; valor: string }) {
  return (
    <div>
      <Group gap={4} c="dimmed">{icone}<Text size="10px" tt="uppercase" fw={600}>{rotulo}</Text></Group>
      <Text size="xs" fw={600}>{valor}</Text>
    </div>
  )
}

function ModalLayout({ aberto, onFechar, depositoId, atual, onSalvo }: {
  aberto: boolean; onFechar: () => void; depositoId: string; atual?: LayoutParams; onSalvo: () => void
}) {
  const [v, setV] = useState<LayoutParams | null>(null)
  useEffect(() => { if (aberto && atual) setV(atual) }, [aberto, atual])
  const salvar = useMutation({
    mutationFn: async () => (await api.put('/mapa-3d/layout', v, { params: { depositoId } })).data,
    onSuccess: () => { notifications.show({ color: 'green', message: 'Layout salvo' }); onSalvo(); onFechar() },
    onError: () => notifications.show({ color: 'red', message: 'Não foi possível salvar o layout' }),
  })
  if (!v) return null
  const campo = (k: keyof LayoutParams, label: string, min: number, max: number, step = 0.1) => (
    <NumberInput label={label} min={min} max={max} step={step} decimalScale={2} value={v[k]} onChange={(x) => setV({ ...v, [k]: Number(x) || min })} />
  )
  return (
    <Modal opened={aberto} onClose={onFechar} title="Parâmetros do layout (metros)" centered>
      <Stack>
        <Text size="xs" c="dimmed">
          Larguras e alturas de estantes vêm do cadastro de Estrutura. Estes valores valem onde a estrutura não informa a medida.
        </Text>
        {campo('larguraCorredorM', 'Largura do corredor', 1, 12)}
        {campo('espacoEntreRuasM', 'Espaço entre ruas', 0, 20)}
        {campo('larguraBaiaM', 'Largura da baia (padrão)', 0.8, 6)}
        {campo('profundidadeM', 'Profundidade da estante (padrão)', 0.6, 3)}
        {campo('alturaNivelM', 'Altura entre níveis (padrão)', 0.6, 4)}
        {campo('margemGalpaoM', 'Margem do galpão', 0, 30, 1)}
        {campo('alturaGalpaoM', 'Pé-direito', 3, 40, 1)}
        <Group justify="flex-end">
          <Button variant="default" onClick={onFechar}>Cancelar</Button>
          <Button loading={salvar.isPending} onClick={() => salvar.mutate()}>Salvar</Button>
        </Group>
      </Stack>
    </Modal>
  )
}
