'use client'
/**
 * Campo "Nº da matriz": escolhe no cadastro de matrizes/facas de corte e vinco (busca por código ou
 * descrição) e grava o CÓDIGO (ex.: 2529B). O "+" cadastra uma matriz nova (com o próximo código do
 * tipo sugerido) e já a seleciona. Um valor antigo digitado à mão continua aparecendo como opção.
 */
import { useEffect, useMemo, useState } from 'react'
import { ActionIcon, Button, Group, Modal, SegmentedControl, Select, Stack, TextInput, Tooltip, type SelectProps } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import { api } from '@/lib/api'

interface MatrizFaca { id: string; tipo: string; codigo: string; descricao: string | null }

const ROTULO_TIPO: Record<string, string> = { MATRIZ: 'Matriz', SACOLA: 'Sacola', PROVA: 'Prova', PILOTO: 'Piloto' }
const TIPOS = Object.entries(ROTULO_TIPO).map(([value, label]) => ({ value, label }))

interface Props extends Omit<SelectProps, 'data' | 'value' | 'onChange' | 'searchable' | 'onSearchChange'> {
  value: string | null | undefined
  onChange: (codigo: string | null) => void
}

export default function MatrizFacaSelect({ value, onChange, readOnly, disabled, style, ...rest }: Props) {
  const [busca, setBusca] = useState('')
  const [buscaDeb] = useDebouncedValue(busca, 300)
  const [opcoes, setOpcoes] = useState<MatrizFaca[]>([])
  const atual = (value ?? '').trim() || null
  const bloqueado = !!readOnly || !!disabled

  const [novaAberta, setNovaAberta] = useState(false)
  const [novoTipo, setNovoTipo] = useState('MATRIZ')
  const [novoCodigo, setNovoCodigo] = useState('')
  const [novaDescricao, setNovaDescricao] = useState('')
  const [buscandoCodigo, setBuscandoCodigo] = useState(false)
  const [criando, setCriando] = useState(false)

  useEffect(() => {
    if (bloqueado) return
    let cancelado = false
    // Quando o texto da busca é o rótulo da opção já escolhida, procura só pelo código.
    const termo = buscaDeb.split(' · ')[0].split(' (')[0].trim()
    api.get('/orcamento-grafico/matrizes-faca', { params: { busca: termo || undefined, limit: 40 } })
      .then(({ data }) => { if (!cancelado) setOpcoes(Array.isArray(data?.data) ? data.data : []) })
      .catch(() => { if (!cancelado) setOpcoes([]) })
    return () => { cancelado = true }
  }, [buscaDeb, bloqueado])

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

  async function sugerirCodigo(tipo: string) {
    setBuscandoCodigo(true)
    try {
      const { data } = await api.get<{ codigo: string }>('/orcamento-grafico/matrizes-faca/proximo-codigo', { params: { tipo } })
      if (data?.codigo) setNovoCodigo(data.codigo)
    } catch { /* sem sugestão: o usuário digita */ } finally { setBuscandoCodigo(false) }
  }
  function abrirNova() {
    setNovoTipo('MATRIZ'); setNovoCodigo(''); setNovaDescricao(busca.trim() && !dados.length ? busca.trim() : '')
    setNovaAberta(true)
    void sugerirCodigo('MATRIZ')
  }
  async function criar() {
    setCriando(true)
    try {
      const { data } = await api.post<MatrizFaca>('/orcamento-grafico/matrizes-faca', {
        tipo: novoTipo, codigo: novoCodigo.trim(), descricao: novaDescricao.trim() || null,
      })
      setOpcoes((o) => [data, ...o])
      onChange(data.codigo)
      setNovaAberta(false)
      notifications.show({ color: 'green', message: `Matriz ${data.codigo} cadastrada e selecionada. Salve a ficha para gravar.` })
    } catch (e) {
      const r = (e as { response?: { data?: { message?: string; code?: string } } }).response?.data
      if (r?.code === 'MATRIZ_DUPLICADA') void sugerirCodigo(novoTipo)
      notifications.show({ color: 'red', title: 'Nova matriz', message: r?.message || 'Não foi possível cadastrar a matriz.' })
    } finally { setCriando(false) }
  }

  return (
    <>
      <Group align="flex-end" gap="xs" wrap="nowrap" style={style}>
        <Select
          label="Nº da matriz"
          placeholder="Busque pelo código ou descrição (ex.: 2529B)"
          nothingFoundMessage="Nenhuma matriz encontrada. Use + para cadastrar."
          clearable
          {...rest}
          style={{ flex: 1 }}
          searchable
          readOnly={readOnly}
          disabled={disabled}
          data={dados}
          value={atual}
          onSearchChange={setBusca}
          onChange={(v) => onChange(v)}
          filter={({ options }) => options}
        />
        {!bloqueado && (
          <Tooltip label="Cadastrar nova matriz">
            <ActionIcon size="lg" variant="light" aria-label="Nova matriz" onClick={abrirNova}><IconPlus size={18} /></ActionIcon>
          </Tooltip>
        )}
      </Group>

      <Modal opened={novaAberta} onClose={() => setNovaAberta(false)} title="Nova matriz" centered>
        <Stack gap="sm">
          <SegmentedControl fullWidth data={TIPOS} value={novoTipo}
            onChange={(t) => { setNovoTipo(t); void sugerirCodigo(t) }} />
          <TextInput label="Código" withAsterisk maxLength={20} value={novoCodigo}
            description="Sugerido: próximo número do tipo escolhido."
            placeholder={buscandoCodigo ? 'Buscando próximo código…' : undefined}
            onChange={(e) => setNovoCodigo(e.currentTarget.value)} />
          <TextInput label="Descrição" maxLength={300} placeholder="Ex.: Caixa Chocotone Nestlé"
            value={novaDescricao} onChange={(e) => setNovaDescricao(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setNovaAberta(false)}>Cancelar</Button>
            <Button loading={criando} disabled={!novoCodigo.trim()} onClick={criar}>Cadastrar e usar</Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
