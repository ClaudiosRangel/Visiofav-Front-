'use client'
/**
 * Campo "Nº da matriz": escolhe no cadastro de matrizes/facas de corte e vinco (busca por código ou
 * descrição) e grava o CÓDIGO (ex.: 2529B). Um valor antigo digitado à mão continua aparecendo
 * como opção, para não se perder ao abrir o pedido.
 */
import { useEffect, useMemo, useState } from 'react'
import { Select, type SelectProps } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { api } from '@/lib/api'

interface MatrizFaca { id: string; tipo: string; codigo: string; descricao: string | null }

const ROTULO_TIPO: Record<string, string> = { MATRIZ: 'Matriz', SACOLA: 'Sacola', PROVA: 'Prova', PILOTO: 'Piloto' }

interface Props extends Omit<SelectProps, 'data' | 'value' | 'onChange' | 'searchable' | 'onSearchChange'> {
  value: string | null | undefined
  onChange: (codigo: string | null) => void
}

export default function MatrizFacaSelect({ value, onChange, readOnly, disabled, ...rest }: Props) {
  const [busca, setBusca] = useState('')
  const [buscaDeb] = useDebouncedValue(busca, 300)
  const [opcoes, setOpcoes] = useState<MatrizFaca[]>([])
  const atual = (value ?? '').trim() || null

  useEffect(() => {
    if (readOnly || disabled) return
    let cancelado = false
    // Quando o texto da busca é o rótulo da opção já escolhida, procura só pelo código.
    const termo = buscaDeb.split(' · ')[0].trim()
    api.get('/orcamento-grafico/matrizes-faca', { params: { busca: termo || undefined, limit: 40 } })
      .then(({ data }) => { if (!cancelado) setOpcoes(Array.isArray(data?.data) ? data.data : []) })
      .catch(() => { if (!cancelado) setOpcoes([]) })
    return () => { cancelado = true }
  }, [buscaDeb, readOnly, disabled])

  const dados = useMemo(() => {
    const vistos = new Set<string>()
    const itens: Array<{ value: string; label: string }> = []
    for (const o of opcoes) {
      if (vistos.has(o.codigo)) continue
      vistos.add(o.codigo)
      const tipo = o.tipo !== 'MATRIZ' ? ` (${ROTULO_TIPO[o.tipo] ?? o.tipo})` : ''
      itens.push({ value: o.codigo, label: `${o.codigo}${tipo}${o.descricao ? ` · ${o.descricao}` : ''}` })
    }
    if (atual && !vistos.has(atual)) itens.unshift({ value: atual, label: atual })
    return itens
  }, [opcoes, atual])

  return (
    <Select
      label="Nº da matriz"
      placeholder="Busque pelo código ou descrição (ex.: 2529B)"
      nothingFoundMessage="Nenhuma matriz encontrada no cadastro"
      clearable
      {...rest}
      searchable
      readOnly={readOnly}
      disabled={disabled}
      data={dados}
      value={atual}
      onSearchChange={setBusca}
      onChange={(v) => onChange(v)}
      filter={({ options }) => options}
    />
  )
}
