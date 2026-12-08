'use client'

import { useEffect, useRef, useState } from 'react'
import { Select, Text, Group } from '@mantine/core'
import { api } from '@/lib/api'
import { qtd } from '../_lib'

export interface ProdutoOpcao {
  id: string
  codigo: string
  nome: string
  unidade: string
  saldo: number
  reservado: number
  disponivel: number
  custoMedio: number
}

export interface OpOpcao {
  id: string
  numero: number
  referencia: string | null
  status: string
  cliente: string | null
  produto: string | null
}

/** Busca de produto com saldo e disponível ao lado (consulta no servidor ao digitar). */
export function ProdutoSelect({
  value,
  onChange,
  localId,
  label = 'Produto',
  required,
}: {
  value: string | null
  onChange: (id: string | null, p: ProdutoOpcao | null) => void
  localId?: string | null
  label?: string
  required?: boolean
}) {
  const [lista, setLista] = useState<ProdutoOpcao[]>([])
  const [busca, setBusca] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      api
        .get('/almoxarifado/produtos', { params: { busca: busca || undefined, localId: localId || undefined } })
        .then(({ data }) => setLista((antigo) => {
          const sel = antigo.find((p) => p.id === value)
          return sel && !data.some((p: ProdutoOpcao) => p.id === sel.id) ? [sel, ...data] : data
        }))
        .catch(() => setLista([]))
    }, 250)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [busca, localId, value])

  return (
    <Select
      label={label}
      required={required}
      placeholder="Digite o código ou nome do material"
      searchable
      clearable
      value={value}
      searchValue={busca}
      onSearchChange={setBusca}
      filter={({ options }) => options}
      nothingFoundMessage="Nenhum produto encontrado"
      data={lista.map((p) => ({ value: p.id, label: `${p.codigo} — ${p.nome}` }))}
      onChange={(v) => onChange(v, lista.find((p) => p.id === v) ?? null)}
      renderOption={({ option }) => {
        const p = lista.find((x) => x.id === option.value)
        return (
          <Group justify="space-between" wrap="nowrap" w="100%" gap="xs">
            <Text size="sm" lineClamp={1}>{option.label}</Text>
            {p && <Text size="xs" c={p.disponivel > 0 ? 'teal' : 'red'} style={{ whiteSpace: 'nowrap' }}>{qtd(p.disponivel)} {p.unidade} disp.</Text>}
          </Group>
        )
      }}
    />
  )
}

/** Busca de OP por número ou referência do sistema de origem. */
export function OpSelect({
  value,
  onChange,
  label = 'Ordem de Produção',
  required,
  description,
}: {
  value: string | null
  onChange: (id: string | null, op: OpOpcao | null) => void
  label?: string
  required?: boolean
  description?: string
}) {
  const [lista, setLista] = useState<OpOpcao[]>([])
  const [busca, setBusca] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      api
        .get('/almoxarifado/ops', { params: { busca: busca || undefined } })
        .then(({ data }) => setLista((antigo) => {
          const sel = antigo.find((p) => p.id === value)
          return sel && !data.some((p: OpOpcao) => p.id === sel.id) ? [sel, ...data] : data
        }))
        .catch(() => setLista([]))
    }, 250)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [busca, value])

  const rotulo = (o: OpOpcao) => `OP ${o.referencia ?? o.numero}${o.cliente ? ` · ${o.cliente}` : ''}`

  return (
    <Select
      label={label}
      description={description}
      required={required}
      placeholder="Número da OP"
      searchable
      clearable
      value={value}
      searchValue={busca}
      onSearchChange={setBusca}
      filter={({ options }) => options}
      nothingFoundMessage="Nenhuma OP encontrada"
      data={lista.map((o) => ({ value: o.id, label: rotulo(o) }))}
      onChange={(v) => onChange(v, lista.find((o) => o.id === v) ?? null)}
      renderOption={({ option }) => {
        const o = lista.find((x) => x.id === option.value)
        return (
          <div>
            <Text size="sm" fw={600}>OP {o?.referencia ?? o?.numero}</Text>
            {o && <Text size="xs" c="dimmed" lineClamp={1}>{[o.cliente, o.produto].filter(Boolean).join(' · ') || o.status}</Text>}
          </div>
        )
      }}
    />
  )
}
