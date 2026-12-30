'use client'
/**
 * Ficha Master do Pedido/Proposta — a mesma tela em todos os setores (Comercial, Orçamento, Pré-impressão e PCP).
 *
 * Todos veem todos os dados. O que cada setor altera:
 *  - Comercial: só a Sigla Acabado (código do acabado);
 *  - Orçamento e Pré-impressão: os dados técnicos, a matriz e a imagem da faca;
 *  - PCP (`salvarEm`): os dados técnicos (com justificativa no histórico do PCP), sem a faca.
 * Toda alteração fica no histórico (botão "Histórico").
 */
import { useCallback, useEffect, useState } from 'react'
import {
  Alert, Badge, Button, FileButton, Group, Image, Loader, Modal, NumberInput, Select, SimpleGrid, Stack, Table, Text, TextInput, Textarea,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconHistory, IconLock, IconPhotoOff, IconTrash, IconUpload } from '@tabler/icons-react'
import { api } from '@/lib/api'
import SiglaAcabadoField from './SiglaAcabadoField'
import MatrizFacaSelect from './MatrizFacaSelect'

export type SetorFicha = 'COMERCIAL' | 'ORCAMENTO' | 'PRE_IMPRESSAO' | 'PCP'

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

interface Historico {
  id: string
  criadoEm: string
  usuario: string | null
  setor: string | null
  justificativa: string | null
  alteracoes: Array<{ campo: string; antes: string; depois: string }>
}

interface Props {
  pedidoId: string
  setor: SetorFicha
  somenteLeitura?: boolean
  onSalvo?: () => void
  /** PCP: grava neste endpoint (sem regra de setor) e mostra a sigla só para leitura. */
  salvarEm?: string
  /** Pré-impressão: mostra a situação do produto (provisório/definitivo) e o botão de torná-lo definitivo. */
  mostrarPublicacao?: boolean
}

function erroDe(e: unknown, padrao: string) {
  const d = (e as { response?: { data?: { message?: string; error?: string } } }).response?.data
  return d?.message || d?.error || padrao
}

export default function FichaMasterPedidoPanel({ pedidoId, setor, somenteLeitura, onSalvo, salvarEm, mostrarPublicacao }: Props) {
  const [form, setForm] = useState<Form>(VAZIO)
  const [sigla, setSigla] = useState<string | null>(null)
  const [faca, setFaca] = useState<string | null>(null)
  const [facaOriginal, setFacaOriginal] = useState<string | null>(null)
  const [info, setInfo] = useState<{ produtoId: string | null; aprovada: boolean; publicadaEm: string | null; provisorio: boolean }>(
    { produtoId: null, aprovada: false, publicadaEm: null, provisorio: false },
  )
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [publicando, setPublicando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [historicoAberto, setHistoricoAberto] = useState(false)
  const [historico, setHistorico] = useState<Historico[] | null>(null)

  const aplicar = useCallback((data: any) => {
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
    setFacaOriginal(data?.imagemFaca ?? null)
    setInfo({ produtoId: data?.produtoId ?? null, aprovada: !!data?.artePorClienteAprovada, publicadaEm: data?.publicadaEm ?? null, provisorio: !!data?.produtoProvisorio })
  }, [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.get(`/orcamento-grafico/pedidos-proposta/${pedidoId}/ficha-rascunho`)
      aplicar(data)
    } catch (e) {
      setErro(erroDe(e, 'Não foi possível carregar a Ficha Master.'))
    } finally {
      setCarregando(false)
    }
  }, [pedidoId, aplicar])

  useEffect(() => { void carregar() }, [carregar])

  const ro = !!somenteLeitura
  const comercial = setor === 'COMERCIAL'
  const camposRo = ro || comercial
  const podeFaca = !ro && (setor === 'PRE_IMPRESSAO' || setor === 'ORCAMENTO')

  async function salvar() {
    setSalvando(true)
    const n = (v: number | '') => (v === '' ? null : v)
    try {
      const { data } = await api.put(
        salvarEm ?? `/orcamento-grafico/pedidos-proposta/${pedidoId}/ficha-rascunho`,
        {
          rascunho: {
            cartao: form.cartao || null, gramatura: form.gramatura || null, numCores: n(form.numCores),
            coresDescricao: form.coresDescricao || null, acabamentos: form.acabamentos || null,
            observacoes: form.observacoes || null,
            dimensoes: form.dimensoes.map((d) => ({ tipo: d.tipo, larguraMm: n(d.larguraMm), alturaMm: n(d.alturaMm), profundidadeMm: n(d.profundidadeMm) })),
          },
          numeroMatriz: form.numeroMatriz.trim() || null,
          ...(podeFaca && faca !== facaOriginal ? { imagemFaca: faca } : {}),
        },
        salvarEm ? undefined : { params: { setor } },
      )
      if (data?.rascunho) aplicar(data)
      else await carregar()
      notifications.show({ color: 'green', message: 'Ficha Master salva.' })
      onSalvo?.()
    } catch (e) {
      notifications.show({ color: 'red', title: 'Ficha Master', message: erroDe(e, 'Não foi possível salvar.') })
    } finally {
      setSalvando(false)
    }
  }

  async function publicar() {
    setPublicando(true)
    try {
      await api.post(`/orcamento-grafico/pedidos-proposta/${pedidoId}/ficha-rascunho/publicar`)
      await carregar()
      notifications.show({ color: 'green', message: 'Ficha publicada na Ficha Master do produto.' })
    } catch (e) {
      notifications.show({ color: 'orange', title: 'Não foi possível publicar', message: erroDe(e, 'Falha') })
    } finally {
      setPublicando(false)
    }
  }

  function escolherImagem(file: File | null) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      notifications.show({ color: 'red', message: 'Escolha um arquivo de imagem.' })
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      notifications.show({ color: 'red', message: 'A imagem deve ter no máximo 5 MB.' })
      return
    }
    const r = new FileReader()
    r.onload = () => setFaca(r.result as string)
    r.readAsDataURL(file)
  }

  async function abrirHistorico() {
    setHistoricoAberto(true)
    setHistorico(null)
    try {
      const { data } = await api.get(`/orcamento-grafico/pedidos-proposta/${pedidoId}/ficha-historico`)
      setHistorico(data?.historico ?? [])
    } catch {
      setHistorico([])
    }
  }

  if (carregando) return <Loader size="sm" />
  if (erro) return <Alert color="red">{erro}</Alert>

  return (
    <Stack gap="sm">
      <Group justify="space-between" wrap="wrap">
        <Group gap="xs">
          {mostrarPublicacao && (info.publicadaEm ? (
            <Badge color="teal" variant="light">Produto definitivo</Badge>
          ) : info.provisorio ? (
            <Badge color="orange" variant="light">Produto provisório (aguarda aprovação)</Badge>
          ) : (
            <Badge color="yellow" variant="light">Rascunho</Badge>
          ))}
        </Group>
        <Button size="xs" variant="subtle" leftSection={<IconHistory size={14} />} onClick={() => void abrirHistorico()}>Histórico</Button>
      </Group>

      {ro && (
        <Alert color="orange" variant="light" icon={<IconLock size={16} />} p="xs">
          {salvarEm
            ? 'Os dados só podem ser alterados depois da aprovação do cliente e da geração da OP.'
            : 'Este setor está aguardando a conclusão da etapa em andamento. A ficha está somente para leitura.'}
        </Alert>
      )}
      {!ro && comercial && (
        <Alert color="blue" variant="light" p="xs">
          No Comercial a Ficha Master recebe só a Sigla Acabado. Os demais dados são preenchidos pelo Orçamento, pela Pré-impressão e pelo PCP.
        </Alert>
      )}

      {salvarEm ? (
        <Text size="sm"><strong>Sigla Acabado:</strong> {sigla || '—'}</Text>
      ) : (
        <SiglaAcabadoField pedidoId={pedidoId} setor={setor === 'PCP' ? 'COMERCIAL' : setor} valor={sigla} disabled={ro} onChanged={setSigla} />
      )}

      <SimpleGrid cols={{ base: 1, sm: 3 }}>
        <TextInput label="Cartão" value={form.cartao} readOnly={camposRo} onChange={(e) => setForm({ ...form, cartao: e.currentTarget.value })} />
        <TextInput label="Gramatura" value={form.gramatura} readOnly={camposRo} onChange={(e) => setForm({ ...form, gramatura: e.currentTarget.value })} />
        <NumberInput label="Nº de cores" min={0} max={20} value={form.numCores} readOnly={camposRo} onChange={(v) => setForm({ ...form, numCores: v === '' ? '' : Number(v) })} />
      </SimpleGrid>
      <TextInput label="Cores (descrição)" value={form.coresDescricao} readOnly={camposRo} onChange={(e) => setForm({ ...form, coresDescricao: e.currentTarget.value })} />
      <Textarea label="Acabamentos" autosize minRows={2} value={form.acabamentos} readOnly={camposRo} onChange={(e) => setForm({ ...form, acabamentos: e.currentTarget.value })} />
      <MatrizFacaSelect value={form.numeroMatriz} readOnly={camposRo} onChange={(v) => setForm({ ...form, numeroMatriz: v ?? '' })} />

      <div>
        <Text size="sm" fw={500} mb={4}>Imagem da faca</Text>
        {faca ? (
          <Image src={faca} alt="Faca" h={200} fit="contain" radius="md" p={6}
            style={{ border: '1px solid var(--mantine-color-default-border)', background: 'var(--mantine-color-default)' }} />
        ) : (
          <Group justify="center" h={110} style={{ border: '1px dashed var(--mantine-color-default-border)', borderRadius: 8 }}>
            <Stack gap={2} align="center">
              <IconPhotoOff size={24} opacity={0.5} />
              <Text size="xs" c="dimmed">Sem imagem da faca</Text>
            </Stack>
          </Group>
        )}
        {podeFaca && (
          <Group gap="xs" mt="xs">
            <FileButton accept="image/png,image/jpeg,image/webp" onChange={escolherImagem}>
              {(props) => <Button {...props} size="xs" variant="light" leftSection={<IconUpload size={14} />}>{faca ? 'Trocar imagem' : 'Inserir imagem'}</Button>}
            </FileButton>
            {faca && <Button size="xs" variant="subtle" color="red" leftSection={<IconTrash size={14} />} onClick={() => setFaca(null)}>Retirar</Button>}
            {faca !== facaOriginal && <Text size="xs" c="orange">Salve a ficha para gravar a imagem.</Text>}
          </Group>
        )}
        {!podeFaca && !ro && <Text size="xs" c="dimmed" mt={4}>A imagem da faca é inserida pela Pré-impressão ou pelo Orçamento.</Text>}
      </div>

      <div>
        <Text size="sm" fw={500} mb={4}>Dimensões (mm)</Text>
        <Stack gap={6}>
          {form.dimensoes.length === 0 && camposRo && <Text size="xs" c="dimmed">—</Text>}
          {form.dimensoes.map((d, i) => (
            <Group key={i} gap="xs" wrap="nowrap" align="flex-end">
              <Select style={{ width: 150 }} data={TIPOS_DIM} value={d.tipo} readOnly={camposRo} allowDeselect={false}
                onChange={(v) => setForm({ ...form, dimensoes: form.dimensoes.map((x, j) => (j === i ? { ...x, tipo: v ?? x.tipo } : x)) })} />
              {(['larguraMm', 'alturaMm', 'profundidadeMm'] as const).map((campo) => (
                <NumberInput key={campo} style={{ flex: 1 }} min={0} readOnly={camposRo}
                  placeholder={campo === 'larguraMm' ? 'Largura' : campo === 'alturaMm' ? 'Altura' : 'Profundidade'}
                  value={d[campo]}
                  onChange={(v) => setForm({ ...form, dimensoes: form.dimensoes.map((x, j) => (j === i ? { ...x, [campo]: v === '' ? '' : Number(v) } : x)) })} />
              ))}
              {!camposRo && (
                <Button size="xs" variant="subtle" color="red" onClick={() => setForm({ ...form, dimensoes: form.dimensoes.filter((_, j) => j !== i) })}>Remover</Button>
              )}
            </Group>
          ))}
          {!camposRo && form.dimensoes.length < 10 && (
            <Button size="xs" variant="light" style={{ alignSelf: 'flex-start' }}
              onClick={() => setForm({ ...form, dimensoes: [...form.dimensoes, { tipo: 'PRODUTO_FINAL', larguraMm: '', alturaMm: '', profundidadeMm: '' }] })}>
              Adicionar dimensão
            </Button>
          )}
        </Stack>
      </div>
      <Textarea label="Observações técnicas" autosize minRows={2} value={form.observacoes} readOnly={camposRo} onChange={(e) => setForm({ ...form, observacoes: e.currentTarget.value })} />

      <Group justify="space-between">
        <Text size="xs" c="dimmed">
          {mostrarPublicacao ? (info.aprovada ? 'Arte aprovada pelo cliente.' : 'Aguardando aprovação da arte pelo cliente.') : ''}
        </Text>
        <Group gap="xs">
          {mostrarPublicacao && info.aprovada && !info.publicadaEm && info.produtoId && (
            <Button size="xs" color="teal" variant="light" loading={publicando} onClick={() => void publicar()}>Tornar produto definitivo</Button>
          )}
          {!camposRo && <Button loading={salvando} onClick={() => void salvar()}>Salvar Ficha Master</Button>}
        </Group>
      </Group>

      <Modal opened={historicoAberto} onClose={() => setHistoricoAberto(false)} title="Histórico da Ficha Master" size="xl" centered>
        {historico === null ? (
          <Loader size="sm" />
        ) : historico.length === 0 ? (
          <Text size="sm" c="dimmed">Nenhuma alteração registrada.</Text>
        ) : (
          <Table striped withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Quando</Table.Th>
                <Table.Th>Setor / usuário</Table.Th>
                <Table.Th>Campo</Table.Th>
                <Table.Th>Antes</Table.Th>
                <Table.Th>Depois</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {historico.flatMap((h) =>
                (h.alteracoes.length ? h.alteracoes : [{ campo: '—', antes: '—', depois: '—' }]).map((a, i) => (
                  <Table.Tr key={`${h.id}-${i}`}>
                    <Table.Td>{i === 0 ? new Date(h.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}</Table.Td>
                    <Table.Td>{i === 0 ? `${h.setor ?? '—'} · ${h.usuario ?? '—'}${h.justificativa ? ` (${h.justificativa})` : ''}` : ''}</Table.Td>
                    <Table.Td>{a.campo}</Table.Td>
                    <Table.Td>{a.antes}</Table.Td>
                    <Table.Td>{a.depois}</Table.Td>
                  </Table.Tr>
                )),
              )}
            </Table.Tbody>
          </Table>
        )}
      </Modal>
    </Stack>
  )
}
