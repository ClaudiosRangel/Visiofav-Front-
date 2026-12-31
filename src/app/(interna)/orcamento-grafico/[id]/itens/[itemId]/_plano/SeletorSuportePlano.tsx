'use client'

/**
 * SeletorSuportePlano — campo Suporte da Tela_Plano. Lista os PAPÉIS com preço (preço de matéria-prima
 * do tipo PAPEL: nome, gramatura e R$/kg), como no sistema de referência ("Stora Enzo Bobina 276"). O id
 * gravado é o do papel: é ele que dá o preço e a gramatura ao cálculo do plano e das camadas.
 *
 * Quando o tipo de plano restringe os suportes no catálogo (`permitidos`, ids da família de suporte),
 * lista só os papéis dessas famílias. Busca server-side com 2+ letras. Valor fora das opções mostra
 * `nomeAtual` (plano gravado antes, inclusive com id antigo de suporte).
 */

import { useEffect, useMemo, useState } from 'react'
import { Select } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'

import { api } from '@/lib/api'

export interface OpcaoSuporte {
  value: string
  label: string
}

export interface SeletorSuportePlanoProps {
  label: string
  value: string | null
  /** Nome gravado junto da escolha, para exibir o valor atual sem consultar. */
  nomeAtual?: string | null
  onChange: (id: string | null, nome: string | null) => void
  /** Famílias de suporte permitidas pelo tipo de plano (vazio = sem restrição). */
  permitidos?: ReadonlyArray<OpcaoSuporte>
  error?: string
  disabled?: boolean
  required?: boolean
  /** `papel` (padrão): papéis com preço. `suporte`: famílias de suporte (ex.: referência de consumo de tinta no NC). */
  modo?: 'papel' | 'suporte'
}

interface PapelApi {
  id: string
  descricao?: string
  gramatura?: unknown
  precoUnitario?: unknown
  suporteId?: string | null
}

/**
 * Explica por que a busca não trouxe papel: não existe cadastro, existe sem preço, existe com outro tipo ou existe
 * com preço mas fora das famílias de suporte permitidas pelo tipo de plano. Só consulta; não muda a lista.
 */
async function diagnosticarBusca(
  termo: string,
  restrito: boolean,
  cancelado: () => boolean,
  definir: (m: string | null) => void,
): Promise<void> {
  try {
    const consultar = async (tipo?: string): Promise<PapelApi[]> => {
      const { data } = await api.get('/orcamento-grafico/precos-mp', { params: { ...(tipo ? { tipo } : {}), busca: termo, limit: 20 } })
      return Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []
    }
    const papeis = await consultar('PAPEL')
    if (cancelado()) return
    if (papeis.length === 0) {
      const outros = await consultar()
      if (cancelado()) return
      definir(
        outros.length > 0
          ? `Existe "${termo}" em Preços de Materiais, mas o tipo não é PAPEL. Corrija o tipo no cadastro.`
          : `Nenhum papel "${termo}" cadastrado em Preços de Materiais.`,
      )
    } else if (!papeis.some((p) => Number(p.precoUnitario ?? 0) > 0)) {
      definir(`Existe "${termo}", mas sem preço (R$/kg) em Preços de Materiais.`)
    } else if (restrito) {
      definir(`Existe "${termo}" com preço, mas fora das famílias de suporte permitidas para este tipo de plano.`)
    } else {
      definir(null)
    }
  } catch {
    /* mantém a mensagem padrão */
  }
}

/** "Stora Enzo Bobina" + 276 → "Stora Enzo Bobina 276" (não repete a gramatura já no nome). Puro. */
export function rotuloPapel(p: Pick<PapelApi, 'descricao' | 'gramatura' | 'precoUnitario'>): string {
  const nome = (p.descricao ?? '').trim()
  const g = Number(p.gramatura ?? 0)
  const comGramatura = g > 0 && !new RegExp(`\\b${g}\\b`).test(nome) ? `${nome} ${g}` : nome
  const preco = Number(p.precoUnitario ?? 0)
  return preco > 0 ? `${comGramatura} · R$ ${preco.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}/kg` : comGramatura
}

export default function SeletorSuportePlano({
  label,
  value,
  nomeAtual,
  onChange,
  permitidos,
  error,
  disabled,
  required,
  modo = 'papel',
}: SeletorSuportePlanoProps) {
  const [termo, setTermo] = useState('')
  const [debounced] = useDebouncedValue(termo, 300)
  const [opcoes, setOpcoes] = useState<OpcaoSuporte[]>([])
  // Papéis fora das famílias do tipo de plano: aparecem num grupo à parte e podem ser escolhidos (só aviso).
  const [outros, setOutros] = useState<OpcaoSuporte[]>([])
  const [carregando, setCarregando] = useState(false)
  // Por que a busca não achou nada (cadastro sem preço, tipo errado ou fora das famílias do tipo de plano).
  const [motivo, setMotivo] = useState<string | null>(null)
  const familias = useMemo(() => (permitidos ?? []).map((p) => p.value), [permitidos])
  const restringe = familias.length > 0

  // Famílias de suporte (modo `suporte`): lista do cadastro de suportes, como antes.
  useEffect(() => {
    if (modo !== 'suporte') return
    let cancelado = false
    const t = debounced.trim()
    setCarregando(true)
    api
      .get('/orcamento-grafico/suportes', { params: { limit: 50, ...(t.length >= 2 ? { busca: t } : {}) } })
      .then(({ data }) => {
        if (cancelado) return
        const lista = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []
        setOpcoes(
          (restringe ? (permitidos ?? []) : lista
            .filter((s: { id?: unknown }) => typeof s?.id === 'string')
            .map((s: { id: string; descricao?: string; codigo?: string }) => ({ value: s.id, label: s.descricao || s.codigo || s.id }))) as OpcaoSuporte[],
        )
      })
      .catch(() => {
        if (!cancelado) setOpcoes([])
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
  }, [debounced, restringe, permitidos, modo])

  useEffect(() => {
    if (modo !== 'papel') return
    let cancelado = false
    const t = debounced.trim()
    setCarregando(true)
    const base = { tipo: 'PAPEL', comPreco: 'true', limit: 100, ...(t.length >= 2 ? { busca: t } : {}) }
    // Todas as famílias do tipo de plano numa consulta só (antes eram só as 20 primeiras, e famílias como
    // "Stora Enzo Bobina" ficavam de fora mesmo sendo permitidas).
    const pedidos = restringe
      ? [api.get('/orcamento-grafico/precos-mp', { params: { ...base, suporteIds: familias.join(',') } })]
      : [api.get('/orcamento-grafico/precos-mp', { params: base })]
    // Com restrição e busca digitada, traz também os papéis de qualquer família (grupo "Outros papéis").
    const pedidoOutros = restringe && t.length >= 2 ? api.get('/orcamento-grafico/precos-mp', { params: base }) : null
    Promise.all([Promise.all(pedidos), pedidoOutros ?? Promise.resolve(null)])
      .then(([respostas, respOutros]) => {
        if (cancelado) return
        const vistos = new Set<string>()
        const lista: OpcaoSuporte[] = []
        for (const { data } of respostas) {
          const itens: PapelApi[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []
          for (const p of itens) {
            if (typeof p?.id !== 'string' || vistos.has(p.id)) continue
            vistos.add(p.id)
            lista.push({ value: p.id, label: rotuloPapel(p) })
          }
        }
        lista.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
        const fora: OpcaoSuporte[] = []
        if (respOutros) {
          const data = respOutros.data
          const itens: PapelApi[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []
          for (const p of itens) {
            if (typeof p?.id !== 'string' || vistos.has(p.id)) continue
            vistos.add(p.id)
            fora.push({ value: p.id, label: rotuloPapel(p) })
          }
          fora.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
        }
        setOpcoes(lista)
        setOutros(fora)
        setMotivo(null)
        if (lista.length === 0 && fora.length === 0 && t.length >= 2) void diagnosticarBusca(t, restringe, () => cancelado, setMotivo)
      })
      .catch(() => {
        if (!cancelado) { setOpcoes([]); setOutros([]) }
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
  }, [debounced, restringe, familias, modo])

  // Lista plana (para achar o nome escolhido) e lista em grupos (para a tela).
  const todas = useMemo(() => {
    const base = [...opcoes, ...outros]
    return value && !base.some((o) => o.value === value) ? [{ value, label: nomeAtual || 'Suporte selecionado' }, ...base] : base
  }, [opcoes, outros, value, nomeAtual])
  const dados = useMemo(() => {
    const atual = value && ![...opcoes, ...outros].some((o) => o.value === value) ? [{ value, label: nomeAtual || 'Suporte selecionado' }] : []
    if (!outros.length) return [...atual, ...opcoes]
    return [
      ...(atual.length ? [{ group: 'Selecionado', items: atual }] : []),
      ...(opcoes.length ? [{ group: 'Do catálogo deste tipo de plano', items: opcoes }] : []),
      { group: 'Outros papéis (fora do catálogo do tipo de plano)', items: outros },
    ]
  }, [opcoes, outros, value, nomeAtual])
  const escolhidoForaDoCatalogo = !!value && outros.some((o) => o.value === value)

  return (
    <Select
      label={label}
      placeholder={carregando ? 'Carregando…' : 'Buscar papel (nome ou gramatura)'}
      searchable
      clearable
      data={dados}
      value={value}
      onChange={(id) => onChange(id, id ? (todas.find((o) => o.value === id)?.label.split(' · ')[0] ?? null) : null)}
      onSearchChange={setTermo}
      nothingFoundMessage={carregando ? 'Carregando…' : (motivo ?? 'Nenhum papel com preço encontrado')}
      filter={({ options, search }) => {
        // Por palavras, igual à busca do servidor: "stora 276" acha "Stora Enzo Bobina 276".
        const palavras = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
        if (!palavras.length) return options
        const casa = (l: string) => palavras.every((p) => l.toLowerCase().includes(p))
        return options
          .map((o) => ('group' in o ? { ...o, items: o.items.filter((i) => casa(i.label)) } : o))
          .filter((o) => ('group' in o ? o.items.length > 0 : casa(o.label)))
      }}
      description={escolhidoForaDoCatalogo ? 'Papel fora do catálogo deste tipo de plano. Confira se está correto.' : undefined}
      error={error}
      disabled={disabled}
      required={required}
    />
  )
}
