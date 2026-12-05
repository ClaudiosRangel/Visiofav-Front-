'use client'

/**
 * Seleção de cliente com busca no servidor (razão social, fantasia, CNPJ/CPF ou código).
 * Não carrega a lista inteira: a empresa pode ter milhares de clientes e um `limit` fixo
 * escondia parte deles. Mostra os primeiros em ordem alfabética e busca conforme digita.
 * O cliente já selecionado é buscado pelo id para o rótulo aparecer mesmo fora da página.
 */
import { useMemo, useRef, useState } from 'react'
import { Loader, Select, type SelectProps } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

interface ClienteLista {
  id: string
  razaoSocial: string
  nomeFantasia?: string | null
  cpfCnpj?: string | null
  codigoCalcgraf?: number | null
}

export interface SelectClienteProps extends Omit<SelectProps, 'data' | 'value' | 'onChange' | 'searchable' | 'searchValue' | 'onSearchChange'> {
  value: string | null | undefined
  onChange: (id: string | null) => void
  /** Só clientes ativos (padrão). */
  somenteAtivos?: boolean
  limite?: number
}

function rotulo(c: ClienteLista): string {
  const cod = c.codigoCalcgraf != null ? `${c.codigoCalcgraf} - ` : ''
  const doc = c.cpfCnpj ? ` (${c.cpfCnpj})` : ''
  return `${cod}${c.razaoSocial}${doc}`
}

export function SelectCliente({ value, onChange, somenteAtivos = true, limite = 50, ...props }: SelectClienteProps) {
  const [busca, setBusca] = useState('')
  const [buscaDebounced] = useDebouncedValue(busca, 300)
  const [selecionadoCache, setSelecionadoCache] = useState<ClienteLista | null>(null)
  const rotuloSelecionadoRef = useRef<string | null>(null)

  // Ao selecionar, o Select coloca o rótulo no campo de busca: isso não é uma busca.
  const rotuloSelecionado = rotuloSelecionadoRef.current
  const termo = buscaDebounced === rotuloSelecionado ? '' : buscaDebounced.trim()
  const lista = useQuery<ClienteLista[]>({
    queryKey: ['clientes-busca', termo, somenteAtivos, limite],
    queryFn: async () => {
      const { data } = await api.get('/clientes', {
        params: { limit: limite, ...(termo ? { busca: termo } : {}), ...(somenteAtivos ? { status: 'true' } : {}) },
      })
      return (data?.data ?? []) as ClienteLista[]
    },
    staleTime: 60_000,
  })

  // Rótulo do cliente selecionado quando ele não está na página carregada (ex.: pedido em edição).
  const precisaSelecionado = !!value && !(lista.data ?? []).some((c) => c.id === value) && selecionadoCache?.id !== value
  const selecionado = useQuery<ClienteLista | null>({
    queryKey: ['cliente-por-id', value],
    enabled: precisaSelecionado,
    queryFn: async () => {
      const { data } = await api.get(`/clientes/${value}`)
      return (data ?? null) as ClienteLista | null
    },
    staleTime: 5 * 60_000,
  })

  const opcoes = useMemo(() => {
    const mapa = new Map<string, ClienteLista>()
    for (const c of lista.data ?? []) mapa.set(c.id, c)
    const atual = selecionadoCache?.id === value ? selecionadoCache : selecionado.data
    if (value && atual && !mapa.has(atual.id)) mapa.set(atual.id, atual)
    return Array.from(mapa.values()).map((c) => ({ value: c.id, label: rotulo(c) }))
  }, [lista.data, selecionado.data, selecionadoCache, value])
  const atualSel = value ? opcoes.find((o) => o.value === value) : undefined
  rotuloSelecionadoRef.current = atualSel?.label ?? (selecionadoCache && selecionadoCache.id === value ? rotulo(selecionadoCache) : null)

  return (
    <Select
      {...props}
      data={opcoes}
      value={value || null}
      searchable
      clearable={props.clearable ?? true}
      // A filtragem é feita no servidor; aqui só mostra o que veio.
      filter={({ options }) => options}
      searchValue={busca}
      onSearchChange={setBusca}
      nothingFoundMessage={lista.isFetching ? 'Buscando...' : 'Nenhum cliente encontrado'}
      rightSection={lista.isFetching ? <Loader size={14} /> : props.rightSection}
      placeholder={props.placeholder ?? 'Digite nome, CNPJ ou código'}
      onChange={(id) => {
        const c = (lista.data ?? []).find((x) => x.id === id) ?? null
        if (c) setSelecionadoCache(c)
        onChange(id)
      }}
    />
  )
}

export default SelectCliente
