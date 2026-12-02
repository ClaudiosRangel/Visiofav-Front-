'use client'
/**
 * Ficha Master (rascunho) do Pedido/Proposta, editável pelo Orçamento e pelo Pedido/Proposta
 * (a Pré-impressão usa a própria tela). Alimenta o rascunho desde o início; a publicação no cadastro
 * do produto continua só na aprovação da arte. A imagem da faca é exclusiva da Pré-impressão e aqui
 * só aparece para leitura. `setor` informa a tela de origem (regra de bloqueio do fluxo).
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Group, Loader, NumberInput, Select, SimpleGrid, Stack, Text, TextInput, Textarea } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconLock } from '@tabler/icons-react'
import { api } from '@/lib/api'
import SiglaAcabadoField from './SiglaAcabadoField'
import type { SetorFluxo } from './usePedidoFluxo'

interface Dim { tipo: string; larguraMm: number | ''; alturaMm: number | ''; profundidadeMm: number | '' }
interface Form {
  cartao: string; gramatura: string; numCores: number | ''
  coresDescricao: string; acabamentos: string; observacoes: string
  numeroMatriz: string; dimensoes: Dim[]
}
const VAZIO: Form = { cartao: '', gramatura: '', numCores: '', coresDescricao: '', acabamentos: '', observacoes: '', numeroMatriz: '', dimensoes: [] }
const TIPOS_DIM = [
  { value: 'PRODUTO_FINAL', label: 'Produto final' },
  { value: 'PLANIFICADO', label: 'Planificado' },
  { value: 'FOLHA', label: 'Folha' },
]

interface Props {
  pedidoId: string
  setor: Extract<SetorFluxo, 'COMERCIAL' | 'ORCAMENTO'>
  somenteLeitura?: boolean
  onSalvo?: () => void
  /** PCP: grava neste endpoint (sem regra de setor) e mostra a sigla só para leitura. */
  salvarEm?: string
}

export default function FichaMasterPedidoPanel({ pedidoId, setor, somenteLeitura, onSalvo, salvarEm }: Props) {
  const [form, setForm] = useState<Form>(VAZIO)
  const [sigla, setSigla] = useState<string | null>(null)
  const [faca, setFaca] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.get(`/orcamento-grafico/pedidos-proposta/${pedidoId}/ficha-rascunho`)
      const r = data?.rascunho ?? {}
      setForm({
        cartao: r.cartao ?? '', gramatura: r.gramatura ?? '', numCores: r.numCores ?? '',
        coresDescricao: r.coresDescricao ?? '', acabamentos: r.acabamentos ?? '', observacoes: r.observacoes ?? '',
        numeroMatriz: data?.numeroMatriz ?? '',
        dimensoes: (r.dimensoes ?? []).map((x: Dim) => ({
          tipo: x.tipo, larguraMm: x.larguraMm ?? '', alturaMm: x.alturaMm ?? '', profundidadeMm: x.profundidadeMm ?? '',
        })),
      })
      setSigla(data?.siglaAcabado ?? null)
      setFaca(data?.imagemFaca ?? null)
    } catch (e) {
      setErro((e as { response?: { data?: { message?: string } } }).response?.data?.message || 'Não foi possível carregar a Ficha Master.')
    } finally {
      setCarregando(false)
    }
  }, [pedidoId])

  useEffect(() => { void carregar() }, [carregar])

  async function salvar() {
    setSalvando(true)
    const n = (v: number | '') => (v === '' ? null : v)
    try {
      await api.put(
        salvarEm ?? `/orcamento-grafico/pedidos-proposta/${pedidoId}/ficha-rascunho`,
        {
          rascunho: {
            cartao: form.cartao || null, gramatura: form.gramatura || null, numCores: n(form.numCores),
            coresDescricao: form.coresDescricao || null, acabamentos: form.acabamentos || null,
            observacoes: form.observacoes || null,
            dimensoes: form.dimensoes.map((d) => ({ tipo: d.tipo, larguraMm: n(d.larguraMm), alturaMm: n(d.alturaMm), profundidadeMm: n(d.profundidadeMm) })),
          },
          numeroMatriz: form.numeroMatriz.trim() || null,
        },
        salvarEm ? undefined : { params: { setor } },
      )
      notifications.show({ color: 'green', message: 'Ficha Master (rascunho) salva.' })
      onSalvo?.()
    } catch (e) {
      const m = (e as { response?: { data?: { message?: string; error?: string } } }).response?.data
      notifications.show({ color: 'red', title: 'Ficha Master', message: m?.message || m?.error || 'Não foi possível salvar.' })
    } finally {
      setSalvando(false)
    }
  }

  if (carregando) return <Loader size="sm" />
  if (erro) return <Alert color="red">{erro}</Alert>

  const ro = !!somenteLeitura
  return (
    <Stack gap="sm">
      {ro && (
        <Alert color="orange" variant="light" icon={<IconLock size={16} />} p="xs">
          {salvarEm
            ? 'Os dados só podem ser alterados depois da aprovação do cliente e da geração da OP.'
            : 'Este setor está aguardando a conclusão da etapa em andamento. A ficha está somente para leitura.'}
        </Alert>
      )}
      {salvarEm ? (
        <Text size="sm"><strong>Sigla Acabado:</strong> {sigla || '—'}</Text>
      ) : (
        <SiglaAcabadoField pedidoId={pedidoId} setor={setor} valor={sigla} disabled={ro} onChanged={setSigla} />
      )}
      <SimpleGrid cols={{ base: 1, sm: 3 }}>
        <TextInput label="Cartão" value={form.cartao} readOnly={ro} onChange={(e) => setForm({ ...form, cartao: e.currentTarget.value })} />
        <TextInput label="Gramatura" value={form.gramatura} readOnly={ro} onChange={(e) => setForm({ ...form, gramatura: e.currentTarget.value })} />
        <NumberInput label="Nº de cores" min={0} max={20} value={form.numCores} readOnly={ro} onChange={(v) => setForm({ ...form, numCores: v === '' ? '' : Number(v) })} />
      </SimpleGrid>
      <TextInput label="Cores (descrição)" value={form.coresDescricao} readOnly={ro} onChange={(e) => setForm({ ...form, coresDescricao: e.currentTarget.value })} />
      <Textarea label="Acabamentos" autosize minRows={2} value={form.acabamentos} readOnly={ro} onChange={(e) => setForm({ ...form, acabamentos: e.currentTarget.value })} />
      <TextInput label="Nº da matriz" placeholder="ex.: 2529B" value={form.numeroMatriz} readOnly={ro} onChange={(e) => setForm({ ...form, numeroMatriz: e.currentTarget.value })} />
      <div>
        <Text size="sm" fw={500} mb={4}>Dimensões (mm)</Text>
        <Stack gap={6}>
          {form.dimensoes.map((d, i) => (
            <Group key={i} gap="xs" wrap="nowrap" align="flex-end">
              <Select style={{ width: 150 }} data={TIPOS_DIM} value={d.tipo} readOnly={ro} allowDeselect={false}
                onChange={(v) => setForm({ ...form, dimensoes: form.dimensoes.map((x, j) => (j === i ? { ...x, tipo: v ?? x.tipo } : x)) })} />
              {(['larguraMm', 'alturaMm', 'profundidadeMm'] as const).map((campo) => (
                <NumberInput key={campo} style={{ flex: 1 }} min={0} readOnly={ro}
                  placeholder={campo === 'larguraMm' ? 'Largura' : campo === 'alturaMm' ? 'Altura' : 'Profundidade'}
                  value={d[campo]}
                  onChange={(v) => setForm({ ...form, dimensoes: form.dimensoes.map((x, j) => (j === i ? { ...x, [campo]: v === '' ? '' : Number(v) } : x)) })} />
              ))}
              {!ro && (
                <Button size="xs" variant="subtle" color="red" onClick={() => setForm({ ...form, dimensoes: form.dimensoes.filter((_, j) => j !== i) })}>Remover</Button>
              )}
            </Group>
          ))}
          {!ro && form.dimensoes.length < 10 && (
            <Button size="xs" variant="light" style={{ alignSelf: 'flex-start' }}
              onClick={() => setForm({ ...form, dimensoes: [...form.dimensoes, { tipo: 'PRODUTO_FINAL', larguraMm: '', alturaMm: '', profundidadeMm: '' }] })}>
              Adicionar dimensão
            </Button>
          )}
        </Stack>
      </div>
      <Textarea label="Observações técnicas" autosize minRows={2} value={form.observacoes} readOnly={ro} onChange={(e) => setForm({ ...form, observacoes: e.currentTarget.value })} />
      {faca && (
        <div>
          <Text size="sm" fw={500} mb={4}>Faca atual (somente a Pré-impressão altera)</Text>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={faca} alt="Faca" style={{ maxWidth: 200, maxHeight: 140, objectFit: 'contain', borderRadius: 6, border: '1px solid var(--mantine-color-default-border)' }} />
        </div>
      )}
      {!ro && (
        <Group justify="flex-end">
          <Button loading={salvando} onClick={salvar}>Salvar Ficha Master</Button>
        </Group>
      )}
    </Stack>
  )
}
