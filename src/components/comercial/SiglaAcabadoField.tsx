'use client'
/**
 * Sigla Acabado do Pedido/Proposta: escolhe entre as existentes (cadastro de produtos acabados) ou
 * cadastra uma nova na hora. Ao escolher, grava no pedido; o backend propaga para os itens do
 * orçamento e para a Ficha Master. `setor` informa a tela de origem (regra de bloqueio do fluxo).
 */
import { useEffect, useMemo, useState } from 'react'
import { ActionIcon, Button, Group, Modal, Select, Stack, TextInput, Tooltip } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import { api } from '@/lib/api'
import type { SetorFluxo } from './usePedidoFluxo'

interface Acabado { id: string; codigo: string; nome: string }

interface Props {
  pedidoId: string
  setor: SetorFluxo
  valor: string | null
  disabled?: boolean
  onChanged?: (sigla: string | null) => void
}

export default function SiglaAcabadoField({ pedidoId, setor, valor, disabled, onChanged }: Props) {
  const [atual, setAtual] = useState<string | null>(valor)
  const [busca, setBusca] = useState('')
  const [buscaDeb] = useDebouncedValue(busca, 300)
  const [opcoes, setOpcoes] = useState<Acabado[]>([])
  const [salvando, setSalvando] = useState(false)
  const [novaAberta, setNovaAberta] = useState(false)
  const [novoCodigo, setNovoCodigo] = useState('')
  const [novaDescricao, setNovaDescricao] = useState('')
  const [criando, setCriando] = useState(false)

  useEffect(() => { setAtual(valor) }, [valor])

  useEffect(() => {
    let cancelado = false
    const termo = buscaDeb.trim()
    Promise.all([
      api.get('/orcamento-grafico/acabados', { params: { codigo: termo || undefined, limit: 30 } }),
      termo ? api.get('/orcamento-grafico/acabados', { params: { descricao: termo, limit: 30 } }) : Promise.resolve({ data: { data: [] } }),
    ])
      .then(([porCodigo, porNome]) => {
        if (cancelado) return
        const mapa = new Map<string, Acabado>()
        for (const a of [...(porCodigo.data?.data ?? []), ...(porNome.data?.data ?? [])] as Acabado[]) mapa.set(a.id, a)
        setOpcoes([...mapa.values()])
      })
      .catch(() => { if (!cancelado) setOpcoes([]) })
    return () => { cancelado = true }
  }, [buscaDeb])

  const dados = useMemo(() => {
    const itens = opcoes.map((o) => ({ value: o.codigo, label: `${o.codigo} - ${o.nome}` }))
    if (atual && !itens.some((i) => i.value === atual)) itens.unshift({ value: atual, label: atual })
    return itens
  }, [opcoes, atual])

  async function gravar(sigla: string | null) {
    setSalvando(true)
    try {
      const { data } = await api.put(`/orcamento-grafico/pedidos-proposta/${pedidoId}/sigla`, { siglaAcabado: sigla }, { params: { setor } })
      setAtual(data?.siglaAcabado ?? null)
      onChanged?.(data?.siglaAcabado ?? null)
      notifications.show({
        color: 'green',
        message: sigla
          ? `Sigla ${sigla} gravada${data?.itensAtualizados ? ` em ${data.itensAtualizados} item(ns) do orçamento` : ''}.`
          : 'Sigla removida.',
      })
    } catch (e) {
      const m = (e as { response?: { data?: { message?: string } } }).response?.data?.message
      notifications.show({ color: 'red', title: 'Sigla Acabado', message: m || 'Não foi possível gravar a sigla.' })
    } finally {
      setSalvando(false)
    }
  }

  const [buscandoCodigo, setBuscandoCodigo] = useState(false)
  /** Sugere a última sequência numérica válida + 1 (o usuário ainda pode alterar). */
  async function sugerirCodigo() {
    setBuscandoCodigo(true)
    try {
      const { data } = await api.get<{ codigo: string }>('/orcamento-grafico/acabados/proximo-codigo')
      if (data?.codigo) setNovoCodigo(data.codigo)
    } catch { /* sem sugestão: o usuário digita */ } finally { setBuscandoCodigo(false) }
  }
  function abrirNova() {
    setNovoCodigo('')
    setNovaDescricao('')
    setNovaAberta(true)
    void sugerirCodigo()
  }

  async function criar() {
    setCriando(true)
    try {
      const { data } = await api.post<Acabado>('/orcamento-grafico/acabados', { codigo: novoCodigo.trim(), descricao: novaDescricao.trim() })
      setNovaAberta(false)
      setNovoCodigo('')
      setNovaDescricao('')
      setOpcoes((o) => [data, ...o])
      await gravar(data.codigo)
    } catch (e) {
      const r = (e as { response?: { data?: { message?: string; code?: string } } }).response?.data
      // Outro usuário usou o código ao mesmo tempo: sugere o próximo livre.
      if (r?.code === 'SIGLA_DUPLICADA') void sugerirCodigo()
      notifications.show({ color: 'red', title: 'Nova sigla', message: r?.message || 'Não foi possível cadastrar a sigla.' })
    } finally {
      setCriando(false)
    }
  }

  return (
    <>
      <Group align="flex-end" gap="xs" wrap="nowrap">
        <Select
          style={{ flex: 1 }}
          label="Sigla Acabado"
          placeholder="Busque por código ou descrição"
          searchable
          clearable
          nothingFoundMessage="Nenhuma sigla encontrada. Use + para cadastrar."
          data={dados}
          value={atual}
          disabled={disabled || salvando}
          onSearchChange={setBusca}
          onChange={(v) => { void gravar(v) }}
          filter={({ options }) => options}
        />
        <Tooltip label="Cadastrar nova sigla">
          <ActionIcon size="lg" variant="light" aria-label="Nova sigla" disabled={disabled} onClick={abrirNova}>
            <IconPlus size={18} />
          </ActionIcon>
        </Tooltip>
      </Group>

      <Modal opened={novaAberta} onClose={() => setNovaAberta(false)} title="Nova sigla" centered>
        <Stack gap="sm">
          <TextInput label="Código (sigla)" withAsterisk maxLength={60} value={novoCodigo}
            description="Sugerido: próximo número após o último código cadastrado."
            placeholder={buscandoCodigo ? 'Buscando próximo código…' : undefined}
            onChange={(e) => setNovoCodigo(e.currentTarget.value)} />
          <TextInput label="Descrição" withAsterisk maxLength={200} value={novaDescricao} onChange={(e) => setNovaDescricao(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setNovaAberta(false)}>Cancelar</Button>
            <Button loading={criando} disabled={!novoCodigo.trim() || !novaDescricao.trim()} onClick={criar}>Cadastrar e usar</Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
