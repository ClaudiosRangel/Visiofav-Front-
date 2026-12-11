'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ActionIcon, Badge, Button, Card, Checkbox, Group, LoadingOverlay, NumberInput, Pagination, Radio,
  Select, SimpleGrid, Table, Text, TextInput, Tooltip,
} from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { IconPrinter, IconSearch, IconEraser, IconCube, IconFileText } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { SITUACOES_ENDERECO, ESTRATEGIAS_ENDERECO, TIPOS_ENDERECO, rotulo } from '@/lib/enderecoDominios'

interface Filtros {
  depositoId: string | null
  estruturaId: string | null
  codigo: string
  produtoId: string | null
  ruaIni: number | ''; ruaFim: number | ''
  predioIni: number | ''; predioFim: number | ''
  nivelIni: number | ''; nivelFim: number | ''
  aptoIni: number | ''; aptoFim: number | ''
  lado: 'PAR' | 'IMPAR' | 'TODOS'
  area: 'PULMAO' | 'PICKING' | 'TODOS'
  bloqueado: 'SIM' | 'NAO' | 'TODOS'
  disponibilidade: 'OCUPADO' | 'LIVRE' | 'TODOS'
  situacao: string
  estrategia: string
  tipoEndereco: string
  ativo: boolean
}

const INICIAL: Filtros = {
  depositoId: null, estruturaId: null, codigo: '', produtoId: null,
  ruaIni: 0, ruaFim: 999, predioIni: 0, predioFim: 999, nivelIni: 0, nivelFim: 99, aptoIni: 0, aptoFim: 99999,
  lado: 'TODOS', area: 'TODOS', bloqueado: 'TODOS', disponibilidade: 'TODOS',
  situacao: 'TODOS', estrategia: 'TODOS', tipoEndereco: 'TODOS', ativo: true,
}

const LIMITE = 50

function paraParams(f: Filtros) {
  const p: Record<string, string> = {}
  const set = (k: string, v: unknown) => { if (v !== '' && v != null) p[k] = String(v) }
  set('depositoId', f.depositoId); set('estruturaId', f.estruturaId); set('produtoId', f.produtoId)
  set('codigo', f.codigo.trim() || null)
  for (const k of ['ruaIni', 'ruaFim', 'predioIni', 'predioFim', 'nivelIni', 'nivelFim', 'aptoIni', 'aptoFim'] as const) set(k, f[k])
  set('lado', f.lado); set('area', f.area); set('bloqueado', f.bloqueado); set('disponibilidade', f.disponibilidade)
  set('situacao', f.situacao); set('estrategia', f.estrategia); set('tipoEndereco', f.tipoEndereco)
  set('ativo', f.ativo ? 'SIM' : 'TODOS')
  return p
}

function Faixa({ titulo, ini, fim, max, onIni, onFim }: {
  titulo: string; ini: number | ''; fim: number | ''; max: number
  onIni: (v: number | '') => void; onFim: (v: number | '') => void
}) {
  return (
    <Card withBorder p="xs">
      <Text size="sm" fw={600} mb={4}>{titulo}</Text>
      <Group gap="xs" grow>
        <NumberInput size="xs" label="Inicial" min={0} max={max} value={ini} onChange={(v) => onIni(v === '' ? '' : Number(v))} />
        <NumberInput size="xs" label="Final" min={0} max={max} value={fim} onChange={(v) => onFim(v === '' ? '' : Number(v))} />
      </Group>
    </Card>
  )
}

function Opcoes<T extends string>({ titulo, valor, onChange, opcoes }: {
  titulo: string; valor: T; onChange: (v: T) => void; opcoes: { value: T; label: string }[]
}) {
  return (
    <Card withBorder p="xs">
      <Radio.Group label={titulo} value={valor} onChange={(v) => onChange(v as T)}>
        <Group gap="sm" mt={4}>
          {opcoes.map((o) => <Radio key={o.value} size="xs" value={o.value} label={o.label} />)}
        </Group>
      </Radio.Group>
    </Card>
  )
}

export default function PainelMapeamentoEnderecosPage() {
  useModuloGuard('WMS')
  const [f, setF] = useState<Filtros>(INICIAL)
  const [aplicado, setAplicado] = useState<Filtros>(INICIAL)
  const [pagina, setPagina] = useState(1)
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [buscaProduto, setBuscaProduto] = useState('')
  const [buscaProdutoDeb] = useDebouncedValue(buscaProduto, 300)
  const [imprimindo, setImprimindo] = useState(false)
  const up = <K extends keyof Filtros>(k: K, v: Filtros[K]) => setF((o) => ({ ...o, [k]: v }))

  const depositos = useQuery({
    queryKey: ['painel-end-depositos'],
    queryFn: async () => (await api.get('/mapa-3d/depositos')).data.data as { id: string; descricao: string }[],
  })
  const estruturas = useQuery({
    queryKey: ['painel-end-estruturas'],
    queryFn: async () => (await api.get('/estruturas', { params: { limit: 200 } })).data,
  })
  const produtos = useQuery({
    queryKey: ['painel-end-produtos', buscaProdutoDeb],
    queryFn: async () => (await api.get('/produtos', { params: { limit: 30, search: buscaProdutoDeb || undefined } })).data,
  })

  const params = useMemo(() => paraParams(aplicado), [aplicado])
  const pesquisa = useQuery({
    queryKey: ['painel-end-pesquisa', params, pagina],
    queryFn: async () => (await api.get('/enderecos/pesquisa', { params: { ...params, page: pagina, limit: LIMITE } })).data,
  })

  const linhas: any[] = pesquisa.data?.data ?? []
  const resumo = pesquisa.data?.resumo

  function pesquisar() {
    setAplicado(f)
    setPagina(1)
    setSelecionados(new Set())
  }

  function limpar() {
    setF(INICIAL)
    setAplicado(INICIAL)
    setPagina(1)
    setSelecionados(new Set())
    setBuscaProduto('')
  }

  async function imprimirEtiquetas(todos: boolean) {
    setImprimindo(true)
    try {
      let ids = [...selecionados]
      if (todos) {
        const { data } = await api.get('/enderecos/pesquisa/ids', { params })
        ids = data.ids
        if (data.limitado) {
          notifications.show({ color: 'yellow', message: `A pesquisa tem ${data.total} endereços; serão impressos os primeiros 5.000.` })
        }
      }
      if (!ids.length) {
        notifications.show({ color: 'yellow', message: 'Nenhum endereço para imprimir.' })
        return
      }
      const { data: html } = await api.post('/etiquetas/enderecos-html', { ids, quantidade: 1 }, { responseType: 'text' })
      const w = window.open('', '_blank')
      if (w) { w.document.write(html); w.document.close() }
    } catch (err: any) {
      notifications.show({ color: 'red', title: 'Erro', message: err?.response?.data?.message || 'Falha ao gerar etiquetas' })
    } finally {
      setImprimindo(false)
    }
  }

  async function imprimirPesquisa() {
    setImprimindo(true)
    try {
      const { data } = await api.get('/enderecos/pesquisa', { params: { ...params, page: 1, limit: 5000 } })
      const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
      const linhasHtml = (data.data as any[]).map((e) => `<tr>
        <td>${esc(e.enderecoCompleto)}</td><td>${esc(e.deposito?.descricao)}</td><td>${esc(e.estrutura?.descricao)}</td>
        <td>${esc(e.areaArmazenagem)}</td><td>${esc(rotulo(SITUACOES_ENDERECO, e.tipo))}</td>
        <td>${esc(rotulo(ESTRATEGIAS_ENDERECO, e.estrategia))}</td><td>${esc(rotulo(TIPOS_ENDERECO, e.tipoEndereco))}</td>
        <td>${e.bloqueado ? 'Sim' : 'Não'}</td><td>${e.ocupado ? 'Ocupado' : 'Livre'}</td>
        <td>${esc((e.produtos as any[]).map((p) => `${p.codigo} ${p.nome}${p.lote ? ` (lote ${p.lote})` : ''}: ${p.quantidade}`).join('; '))}</td>
      </tr>`).join('')
      const w = window.open('', '_blank')
      if (!w) return
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Pesquisa de endereços</title>
        <style>body{font-family:Arial,sans-serif;font-size:11px;margin:16px}h1{font-size:16px;margin:0 0 4px}
        table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:3px 5px;text-align:left;vertical-align:top}
        th{background:#eee}@media print{button{display:none}}</style></head><body>
        <button onclick="window.print()">Imprimir</button>
        <h1>Painel de Mapeamento dos Endereços</h1>
        <p>Total: ${data.resumo.total} · Ocupados: ${data.resumo.ocupados} · Livres: ${data.resumo.livres} · Bloqueados: ${data.resumo.bloqueados}
        ${data.total > 5000 ? ' · exibindo os primeiros 5.000' : ''} · Emitido em ${new Date().toLocaleString('pt-BR')}</p>
        <table><thead><tr><th>Endereço</th><th>Depósito</th><th>Estrutura</th><th>Área</th><th>Situação</th><th>Estratégia</th>
        <th>Tipo</th><th>Bloq.</th><th>Disponib.</th><th>Produtos</th></tr></thead><tbody>${linhasHtml}</tbody></table></body></html>`)
      w.document.close()
    } catch (err: any) {
      notifications.show({ color: 'red', title: 'Erro', message: err?.response?.data?.message || 'Falha ao gerar a pesquisa' })
    } finally {
      setImprimindo(false)
    }
  }

  const todosDaPagina = linhas.length > 0 && linhas.every((l) => selecionados.has(l.id))
  const alternarPagina = () => setSelecionados((s) => {
    const n = new Set(s)
    if (todosDaPagina) linhas.forEach((l) => n.delete(l.id))
    else linhas.forEach((l) => n.add(l.id))
    return n
  })

  const opcoesEstrutura = (estruturas.data?.data ?? []).map((e: any) => ({ value: e.id, label: `${e.descricao} (${e.tipo})` }))
  const opcoesProduto = (produtos.data?.data ?? []).map((p: any) => ({ value: p.id, label: `${p.codigo} - ${p.nome}` }))

  return (
    <div>
      <Text size="xs" c="dimmed" mb={4}>Início / Configurador / Mapeamento de Endereço</Text>
      <Group justify="space-between" mb="md">
        <Text size="xl" fw={600}>Painel de Mapeamento dos Endereços</Text>
        <Group gap="xs">
          <Button variant="light" color="teal" leftSection={<IconPrinter size={16} />} loading={imprimindo}
            disabled={selecionados.size === 0} onClick={() => imprimirEtiquetas(false)}>
            Etiquetas selecionadas ({selecionados.size})
          </Button>
          <Button variant="light" color="teal" leftSection={<IconPrinter size={16} />} loading={imprimindo}
            disabled={!resumo?.total} onClick={() => imprimirEtiquetas(true)}>
            Etiquetas da pesquisa
          </Button>
          <Button variant="light" leftSection={<IconFileText size={16} />} loading={imprimindo}
            disabled={!resumo?.total} onClick={imprimirPesquisa}>
            Imprimir pesquisa
          </Button>
        </Group>
      </Group>

      <Card withBorder mb="md">
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm" mb="sm">
          <Select label="Depósito" placeholder="Todos" clearable data={(depositos.data ?? []).map((d) => ({ value: d.id, label: d.descricao }))}
            value={f.depositoId} onChange={(v) => up('depositoId', v)} />
          <Select label="Tipo de Estrutura" placeholder="Todas" clearable searchable data={opcoesEstrutura}
            value={f.estruturaId} onChange={(v) => up('estruturaId', v)} />
          <TextInput label="Código Endereço" placeholder="Parte do código" value={f.codigo}
            onChange={(e) => up('codigo', e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') pesquisar() }} />
          <Select label="Produto" placeholder="Buscar por código ou nome" clearable searchable data={opcoesProduto}
            value={f.produtoId} onChange={(v) => up('produtoId', v)} searchValue={buscaProduto} onSearchChange={setBuscaProduto}
            nothingFoundMessage="Nenhum produto" />
        </SimpleGrid>

        <SimpleGrid cols={{ base: 2, lg: 4 }} spacing="sm" mb="sm">
          <Faixa titulo="Rua" ini={f.ruaIni} fim={f.ruaFim} max={999} onIni={(v) => up('ruaIni', v)} onFim={(v) => up('ruaFim', v)} />
          <Faixa titulo="Prédio" ini={f.predioIni} fim={f.predioFim} max={999} onIni={(v) => up('predioIni', v)} onFim={(v) => up('predioFim', v)} />
          <Faixa titulo="Nível" ini={f.nivelIni} fim={f.nivelFim} max={99} onIni={(v) => up('nivelIni', v)} onFim={(v) => up('nivelFim', v)} />
          <Faixa titulo="Apto" ini={f.aptoIni} fim={f.aptoFim} max={99999} onIni={(v) => up('aptoIni', v)} onFim={(v) => up('aptoFim', v)} />
        </SimpleGrid>

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm" mb="sm">
          <Opcoes titulo="Tipo do Endereço" valor={f.area} onChange={(v) => up('area', v)}
            opcoes={[{ value: 'PULMAO', label: 'Pulmão' }, { value: 'PICKING', label: 'Picking' }, { value: 'TODOS', label: 'Todos' }]} />
          <Opcoes titulo="Listar Prédios" valor={f.lado} onChange={(v) => up('lado', v)}
            opcoes={[{ value: 'PAR', label: 'Pares' }, { value: 'IMPAR', label: 'Ímpares' }, { value: 'TODOS', label: 'Todos' }]} />
          <Opcoes titulo="Bloqueado" valor={f.bloqueado} onChange={(v) => up('bloqueado', v)}
            opcoes={[{ value: 'SIM', label: 'Sim' }, { value: 'NAO', label: 'Não' }, { value: 'TODOS', label: 'Todos' }]} />
          <Opcoes titulo="Disponibilidade" valor={f.disponibilidade} onChange={(v) => up('disponibilidade', v)}
            opcoes={[{ value: 'OCUPADO', label: 'Ocupado' }, { value: 'LIVRE', label: 'Livre' }, { value: 'TODOS', label: 'Todos' }]} />
        </SimpleGrid>

        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm" mb="sm">
          <Select label="Status do Endereço" data={[{ value: 'TODOS', label: 'Todos' }, ...SITUACOES_ENDERECO]}
            value={f.situacao} onChange={(v) => up('situacao', v ?? 'TODOS')} allowDeselect={false} />
          <Select label="Estratégia" data={[{ value: 'TODOS', label: 'Todas' }, ...ESTRATEGIAS_ENDERECO]}
            value={f.estrategia} onChange={(v) => up('estrategia', v ?? 'TODOS')} allowDeselect={false} />
          <Select label="Tipo de Endereço" data={[{ value: 'TODOS', label: 'Todos' }, ...TIPOS_ENDERECO]}
            value={f.tipoEndereco} onChange={(v) => up('tipoEndereco', v ?? 'TODOS')} allowDeselect={false} />
        </SimpleGrid>

        <Group justify="space-between">
          <Checkbox label="Somente endereços ativos" checked={f.ativo} onChange={(e) => up('ativo', e.currentTarget.checked)} />
          <Group gap="xs">
            <Button variant="default" leftSection={<IconEraser size={16} />} onClick={limpar}>Limpar</Button>
            <Button leftSection={<IconSearch size={16} />} onClick={pesquisar}>Pesquisar</Button>
          </Group>
        </Group>
      </Card>

      <Card withBorder pos="relative">
        <LoadingOverlay visible={pesquisa.isFetching} />
        {resumo && (
          <Group gap="xs" mb="sm">
            <Badge variant="light" size="lg">Total {resumo.total}</Badge>
            <Badge variant="light" color="blue" size="lg">Ocupados {resumo.ocupados}</Badge>
            <Badge variant="light" color="green" size="lg">Livres {resumo.livres}</Badge>
            <Badge variant="light" color="red" size="lg">Bloqueados {resumo.bloqueados}</Badge>
            {pesquisa.data?.truncado && <Badge color="yellow" size="lg">Leitura limitada a 50.000 endereços: refine os filtros</Badge>}
          </Group>
        )}
        <Table.ScrollContainer minWidth={1100}>
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={36}><Checkbox checked={todosDaPagina} onChange={alternarPagina} aria-label="Selecionar página" /></Table.Th>
                <Table.Th>Endereço</Table.Th>
                <Table.Th>Depósito / Zona</Table.Th>
                <Table.Th>Estrutura</Table.Th>
                <Table.Th>Área</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Estratégia</Table.Th>
                <Table.Th>Tipo</Table.Th>
                <Table.Th>Situação</Table.Th>
                <Table.Th>Produtos</Table.Th>
                <Table.Th w={40} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {linhas.map((e) => (
                <Table.Tr key={e.id}>
                  <Table.Td>
                    <Checkbox checked={selecionados.has(e.id)} aria-label={`Selecionar ${e.enderecoCompleto}`}
                      onChange={() => setSelecionados((s) => { const n = new Set(s); n.has(e.id) ? n.delete(e.id) : n.add(e.id); return n })} />
                  </Table.Td>
                  <Table.Td><Text fw={600} size="sm">{e.enderecoCompleto}</Text></Table.Td>
                  <Table.Td><Text size="sm">{e.deposito?.descricao ?? '—'}</Text><Text size="xs" c="dimmed">{e.zona?.descricao ?? ''}</Text></Table.Td>
                  <Table.Td><Text size="sm">{e.estrutura?.descricao ?? '—'}</Text></Table.Td>
                  <Table.Td>{e.areaArmazenagem ?? '—'}</Table.Td>
                  <Table.Td>{rotulo(SITUACOES_ENDERECO, e.tipo)}</Table.Td>
                  <Table.Td>{rotulo(ESTRATEGIAS_ENDERECO, e.estrategia)}</Table.Td>
                  <Table.Td>{rotulo(TIPOS_ENDERECO, e.tipoEndereco)}</Table.Td>
                  <Table.Td>
                    <Group gap={4}>
                      {e.bloqueado
                        ? <Tooltip label={e.motivoBloqueio || 'Sem motivo informado'}><Badge color="red" variant="light">Bloqueado</Badge></Tooltip>
                        : <Badge color={e.ocupado ? 'blue' : 'green'} variant="light">{e.ocupado ? 'Ocupado' : 'Livre'}</Badge>}
                      {e.quarentena && <Badge color="grape" variant="light">Quarentena</Badge>}
                      {!e.status && <Badge color="gray" variant="light">Inativo</Badge>}
                    </Group>
                  </Table.Td>
                  <Table.Td>
                    {(e.produtos as any[]).slice(0, 2).map((p, i) => (
                      <Text key={i} size="xs" lineClamp={1}>{p.codigo} · {p.nome} · {p.quantidade}{p.lote ? ` · lote ${p.lote}` : ''}</Text>
                    ))}
                    {e.produtos.length > 2 && <Text size="xs" c="dimmed">+{e.produtos.length - 2} item(ns)</Text>}
                  </Table.Td>
                  <Table.Td>
                    {e.depositoId && (
                      <Tooltip label="Ver no Mapa 3D">
                        <ActionIcon variant="subtle" component={Link} href={`/wms/mapa-3d?depositoId=${e.depositoId}&enderecoId=${e.id}`}>
                          <IconCube size={18} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
              {!pesquisa.isFetching && linhas.length === 0 && (
                <Table.Tr><Table.Td colSpan={11}><Text c="dimmed" ta="center" py="md">Nenhum endereço encontrado com estes filtros.</Text></Table.Td></Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        {(pesquisa.data?.totalPages ?? 0) > 1 && (
          <Group justify="center" mt="md">
            <Pagination total={pesquisa.data.totalPages} value={pagina} onChange={setPagina} />
          </Group>
        )}
      </Card>
    </div>
  )
}
