'use client'

/** Select com busca no servidor (produtos ou clientes da empresa). */
import { useEffect, useState } from 'react'
import { Select } from '@mantine/core'
import { api } from '@/lib/api'

export interface BuscaRegistroProps {
  endpoint: '/produtos' | '/clientes'
  label: string
  value: string | null
  rotuloAtual?: string | null
  onChange: (id: string | null, rotulo: string | null) => void
  disabled?: boolean
}

type Linha = { id: string; codigo?: string; nome?: string; razaoSocial?: string; cpfCnpj?: string; uf?: string }

const rotulo = (l: Linha) =>
  l.razaoSocial ? `${l.razaoSocial}${l.uf ? ` (${l.uf})` : ''}` : [l.codigo, l.nome].filter(Boolean).join(' - ')

export default function BuscaRegistro({ endpoint, label, value, rotuloAtual, onChange, disabled }: BuscaRegistroProps) {
  const [busca, setBusca] = useState('')
  const [opcoes, setOpcoes] = useState<Array<{ value: string; label: string }>>([])

  useEffect(() => {
    if (value && rotuloAtual && !opcoes.some((o) => o.value === value)) setOpcoes((o) => [{ value, label: rotuloAtual }, ...o])
  }, [value, rotuloAtual, opcoes])

  useEffect(() => {
    const t = setTimeout(() => {
      if (busca.trim().length < 2) return
      api
        .get(endpoint, { params: { search: busca.trim(), limit: 20 } })
        .then(({ data }) => {
          const lista = (Array.isArray(data) ? data : data?.data ?? []) as Linha[]
          const novas = lista.map((l) => ({ value: l.id, label: rotulo(l) }))
          setOpcoes((atual) => {
            const sel = atual.find((o) => o.value === value)
            return sel && !novas.some((o) => o.value === sel.value) ? [sel, ...novas] : novas
          })
        })
        .catch(() => setOpcoes([]))
    }, 300)
    return () => clearTimeout(t)
  }, [busca, endpoint, value])

  return (
    <Select
      label={label}
      placeholder="Digite ao menos 2 letras"
      searchable
      clearable
      data={opcoes}
      value={value}
      searchValue={busca}
      onSearchChange={setBusca}
      onChange={(v) => onChange(v, v ? opcoes.find((o) => o.value === v)?.label ?? null : null)}
      nothingFoundMessage={busca.trim().length < 2 ? 'Digite para buscar' : 'Nada encontrado'}
      disabled={disabled}
      filter={({ options }) => options}
    />
  )
}
