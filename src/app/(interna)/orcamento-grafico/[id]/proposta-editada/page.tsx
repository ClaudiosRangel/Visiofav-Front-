'use client'

/**
 * Editor da proposta comercial: cria uma nova proposta (PDF) a partir da original do orçamento.
 * O usuário altera só os textos e organiza os blocos (ordem, ocultar, duplicar, texto livre).
 * A tabela de quantidades e valores é travada (vem do orçamento). À direita, prévia do PDF.
 * Abre como nova (`/orcamento-grafico/:id/proposta-editada`) ou para alterar (`?editar=<propostaId>`).
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import {
  ActionIcon, Alert, Badge, Box, Button, Card, Checkbox, Group, Loader, Menu, Paper, ScrollArea, Stack, Table,
  Text, Textarea, TextInput, Title, Tooltip,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  IconAlertTriangle, IconArrowLeft, IconCopy, IconDeviceFloppy, IconEye, IconEyeOff, IconGripVertical, IconLock,
  IconPlus, IconRefresh, IconTrash,
} from '@tabler/icons-react'
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { api } from '@/lib/api'

type TipoBloco = 'LOGO' | 'CABECALHO' | 'TEXTO' | 'CAMPOS' | 'TABELA_VALORES' | 'ASSINATURA'
interface Bloco {
  id: string
  tipo: TipoBloco
  visivel: boolean
  nome?: string
  titulo?: string
  texto?: string
  textoDireita?: string
  campos?: Array<{ rotulo: string; valor: string }>
  tabela?: { colunas: string[]; linhas: string[][] }
}

const ROTULO_TIPO: Record<TipoBloco, string> = {
  LOGO: 'Logo', CABECALHO: 'Cabeçalho', TEXTO: 'Texto', CAMPOS: 'Campos', TABELA_VALORES: 'Valores', ASSINATURA: 'Assinatura',
}

const novoId = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const msgErro = (e: any, padrao: string) => e?.response?.data?.message || padrao

function nomeBloco(b: Bloco) {
  return b.nome || b.titulo || ROTULO_TIPO[b.tipo]
}

function ItemLista({ bloco, selecionado, onSelecionar, onAlternar, onDuplicar, onExcluir }: {
  bloco: Bloco; selecionado: boolean
  onSelecionar: () => void; onAlternar: () => void; onDuplicar: () => void; onExcluir: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: bloco.id })
  const travado = bloco.tipo === 'TABELA_VALORES'
  return (
    <Paper ref={setNodeRef} withBorder p={6} radius="sm"
      style={{
        transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : bloco.visivel ? 1 : 0.55,
        cursor: 'pointer',
        borderColor: selecionado ? 'var(--mantine-color-blue-filled)' : undefined,
        background: selecionado ? 'var(--mantine-color-blue-light)' : undefined,
      }}
      onClick={onSelecionar}>
      <Group gap={6} wrap="nowrap">
        <ActionIcon variant="subtle" color="gray" size="sm" {...attributes} {...listeners} aria-label="Arrastar para reordenar"
          onClick={(e) => e.stopPropagation()} style={{ cursor: 'grab' }}>
          <IconGripVertical size={16} />
        </ActionIcon>
        <Box style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" fw={500} truncate>{nomeBloco(bloco)}</Text>
          <Text size="xs" c="dimmed">{ROTULO_TIPO[bloco.tipo]}</Text>
        </Box>
        {travado ? (
          <Tooltip label="Valores vêm do orçamento e não podem ser alterados"><IconLock size={16} color="var(--mantine-color-dimmed)" /></Tooltip>
        ) : (
          <Group gap={2} wrap="nowrap" onClick={(e) => e.stopPropagation()}>
            <Tooltip label={bloco.visivel ? 'Ocultar no PDF' : 'Mostrar no PDF'}>
              <ActionIcon variant="subtle" size="sm" color="gray" onClick={onAlternar}>
                {bloco.visivel ? <IconEye size={16} /> : <IconEyeOff size={16} />}
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Duplicar"><ActionIcon variant="subtle" size="sm" color="gray" onClick={onDuplicar}><IconCopy size={16} /></ActionIcon></Tooltip>
            <Tooltip label="Excluir"><ActionIcon variant="subtle" size="sm" color="red" onClick={onExcluir}><IconTrash size={16} /></ActionIcon></Tooltip>
          </Group>
        )}
      </Group>
    </Paper>
  )
}

function EditorBloco({ bloco, onChange }: { bloco: Bloco; onChange: (b: Bloco) => void }) {
  const set = (p: Partial<Bloco>) => onChange({ ...bloco, ...p })
  const dica = <Text size="xs" c="dimmed">Use **texto** para negrito. Cada linha do campo vira uma linha no PDF.</Text>
  return (
    <Stack gap="xs">
      <TextInput size="xs" label="Nome do bloco (só no editor)" value={bloco.nome ?? ''} onChange={(e) => set({ nome: e.currentTarget.value })} />
      {bloco.tipo === 'LOGO' && <Text size="sm" c="dimmed">Logo da empresa cadastrado em Configurações. Arraste para mudar a posição ou oculte.</Text>}
      {bloco.tipo === 'TABELA_VALORES' && bloco.tabela && (
        <>
          <Alert color="gray" variant="light" icon={<IconLock size={16} />}>Quantidades e valores vêm do orçamento e não podem ser editados aqui.</Alert>
          <Table withTableBorder fz="xs">
            <Table.Thead><Table.Tr>{bloco.tabela.colunas.map((c) => <Table.Th key={c}>{c}</Table.Th>)}</Table.Tr></Table.Thead>
            <Table.Tbody>{bloco.tabela.linhas.map((l, i) => <Table.Tr key={i}>{l.map((c, j) => <Table.Td key={j}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
          </Table>
        </>
      )}
      {(bloco.tipo === 'TEXTO' || bloco.tipo === 'CAMPOS' || bloco.tipo === 'ASSINATURA') && (
        <TextInput size="xs" label={bloco.tipo === 'ASSINATURA' ? 'Texto abaixo da linha' : 'Título (opcional, em negrito)'}
          value={bloco.titulo ?? ''} onChange={(e) => set({ titulo: e.currentTarget.value })} />
      )}
      {bloco.tipo === 'CABECALHO' && (
        <>
          <Textarea size="xs" label="Lado esquerdo" autosize minRows={2} value={bloco.texto ?? ''} onChange={(e) => set({ texto: e.currentTarget.value })} />
          <Textarea size="xs" label="Lado direito" autosize minRows={2} value={bloco.textoDireita ?? ''} onChange={(e) => set({ textoDireita: e.currentTarget.value })} />
          {dica}
        </>
      )}
      {bloco.tipo === 'TEXTO' && (
        <>
          <Textarea size="xs" label="Texto" autosize minRows={3} maxRows={18} value={bloco.texto ?? ''} onChange={(e) => set({ texto: e.currentTarget.value })} />
          {dica}
        </>
      )}
      {bloco.tipo === 'CAMPOS' && (
        <Stack gap={6}>
          <Text size="xs" fw={500}>Campos</Text>
          {(bloco.campos ?? []).map((c, i) => (
            <Group key={i} gap={6} align="flex-start" wrap="nowrap">
              <TextInput size="xs" placeholder="Rótulo" value={c.rotulo} style={{ width: 140 }}
                onChange={(e) => set({ campos: bloco.campos!.map((x, j) => (j === i ? { ...x, rotulo: e.currentTarget.value } : x)) })} />
              <Textarea size="xs" placeholder="Valor" autosize minRows={1} value={c.valor} style={{ flex: 1 }}
                onChange={(e) => set({ campos: bloco.campos!.map((x, j) => (j === i ? { ...x, valor: e.currentTarget.value } : x)) })} />
              <ActionIcon variant="subtle" color="gray" size="sm" disabled={i === 0} aria-label="Subir campo"
                onClick={() => set({ campos: arrayMove(bloco.campos!, i, i - 1) })}>↑</ActionIcon>
              <ActionIcon variant="subtle" color="red" size="sm" aria-label="Remover campo"
                onClick={() => set({ campos: bloco.campos!.filter((_, j) => j !== i) })}><IconTrash size={14} /></ActionIcon>
            </Group>
          ))}
          <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} w="fit-content"
            onClick={() => set({ campos: [...(bloco.campos ?? []), { rotulo: '', valor: '' }] })}>Adicionar campo</Button>
        </Stack>
      )}
    </Stack>
  )
}

export default function PropostaEditadaPage() {
  return (
    <Suspense fallback={<Group justify="center" p="xl"><Loader /></Group>}>
      <EditorProposta />
    </Suspense>
  )
}

function EditorProposta() {
  const { id: orcamentoId } = useParams<{ id: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const editarId = search.get('editar')

  const [carregando, setCarregando] = useState(true)
  const [permitido, setPermitido] = useState<boolean | null>(null)
  const [nome, setNome] = useState('')
  const [ativa, setAtiva] = useState(true)
  const [blocos, setBlocos] = useState<Bloco[]>([])
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null)
  const [propostaId, setPropostaId] = useState<string | null>(editarId)
  const [desatualizada, setDesatualizada] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [alterado, setAlterado] = useState(false)

  const [previaUrl, setPreviaUrl] = useState<string | null>(null)
  const [gerandoPrevia, setGerandoPrevia] = useState(false)
  const urlAnterior = useRef<string | null>(null)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  useEffect(() => {
    api.get('/orcamento-grafico/comercial/permissoes/minha')
      .then(({ data }) => setPermitido(Boolean(data?.isAdmin || data?.podeEditarProposta)))
      .catch(() => setPermitido(false))
  }, [])

  useEffect(() => {
    if (permitido !== true) { if (permitido === false) setCarregando(false); return }
    const url = editarId
      ? `/orcamento-grafico/${orcamentoId}/propostas-editadas/${editarId}`
      : `/orcamento-grafico/${orcamentoId}/propostas-editadas/rascunho`
    api.get(url)
      .then(({ data }) => {
        setNome(data.nome); setAtiva(!!data.ativa); setBlocos(data.blocos ?? [])
        setDesatualizada(!!data.desatualizada)
        setSelecionadoId(data.blocos?.[0]?.id ?? null)
      })
      .catch((e) => notifications.show({ title: 'Proposta', message: msgErro(e, 'Falha ao carregar a proposta'), color: 'red' }))
      .finally(() => setCarregando(false))
  }, [permitido, editarId, orcamentoId])

  const gerarPrevia = useCallback(async (lista: Bloco[]) => {
    if (lista.length === 0) return
    setGerandoPrevia(true)
    try {
      const { data } = await api.post(`/orcamento-grafico/${orcamentoId}/propostas-editadas/previa`,
        { blocos: lista, ...(propostaId ? { propostaId } : {}) }, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
      if (urlAnterior.current) URL.revokeObjectURL(urlAnterior.current)
      urlAnterior.current = url
      setPreviaUrl(url)
    } catch (e: any) {
      let m = 'Falha ao gerar a prévia'
      try { m = JSON.parse(await e?.response?.data?.text?.())?.message || m } catch { /* mantém */ }
      notifications.show({ title: 'Prévia', message: m, color: 'red' })
    } finally { setGerandoPrevia(false) }
  }, [orcamentoId, propostaId])

  // Prévia automática ~1s depois da última alteração.
  useEffect(() => {
    if (carregando || blocos.length === 0) return
    const t = setTimeout(() => void gerarPrevia(blocos), 1000)
    return () => clearTimeout(t)
  }, [blocos, carregando, gerarPrevia])

  useEffect(() => () => { if (urlAnterior.current) URL.revokeObjectURL(urlAnterior.current) }, [])

  const atualizar = (lista: Bloco[]) => { setBlocos(lista); setAlterado(true) }
  const selecionado = useMemo(() => blocos.find((b) => b.id === selecionadoId) ?? null, [blocos, selecionadoId])

  function onDragEnd(ev: DragEndEvent) {
    const { active, over } = ev
    if (!over || active.id === over.id) return
    const de = blocos.findIndex((b) => b.id === active.id)
    const para = blocos.findIndex((b) => b.id === over.id)
    atualizar(arrayMove(blocos, de, para))
  }

  function adicionar(tipo: 'TEXTO' | 'CAMPOS' | 'ASSINATURA') {
    const b: Bloco = tipo === 'TEXTO'
      ? { id: novoId(), tipo, visivel: true, nome: 'Texto livre', texto: '' }
      : tipo === 'CAMPOS'
        ? { id: novoId(), tipo, visivel: true, nome: 'Campos', campos: [{ rotulo: '', valor: '' }] }
        : { id: novoId(), tipo, visivel: true, nome: 'Assinatura', titulo: 'Assinatura' }
    const idx = selecionado ? blocos.findIndex((x) => x.id === selecionado.id) + 1 : blocos.length
    const lista = [...blocos]
    lista.splice(idx, 0, b)
    atualizar(lista)
    setSelecionadoId(b.id)
  }

  async function salvar(atualizarValores = false) {
    if (!nome.trim()) { notifications.show({ message: 'Informe o nome da proposta.', color: 'red' }); return }
    setSalvando(true)
    try {
      if (propostaId) {
        await api.put(`/orcamento-grafico/${orcamentoId}/propostas-editadas/${propostaId}`, { nome: nome.trim(), blocos, ativa, ...(atualizarValores ? { atualizarValores: true } : {}) })
        if (atualizarValores) {
          const { data } = await api.get(`/orcamento-grafico/${orcamentoId}/propostas-editadas/${propostaId}`)
          setBlocos(data.blocos); setDesatualizada(!!data.desatualizada)
        }
      } else {
        const { data } = await api.post(`/orcamento-grafico/${orcamentoId}/propostas-editadas`, { nome: nome.trim(), blocos, ativa })
        setPropostaId(data.id)
        router.replace(`/orcamento-grafico/${orcamentoId}/proposta-editada?editar=${data.id}`)
      }
      setAlterado(false)
      notifications.show({ title: 'Proposta', message: atualizarValores ? 'Valores atualizados com o orçamento.' : 'Proposta salva.', color: 'green' })
    } catch (e) {
      notifications.show({ title: 'Proposta', message: msgErro(e, 'Falha ao salvar'), color: 'red' })
    } finally { setSalvando(false) }
  }

  if (carregando) return <Group justify="center" p="xl"><Loader /></Group>
  if (permitido === false) {
    return (
      <Stack p="md">
        <Alert color="orange" title="Sem permissão">Você não tem permissão para editar a proposta. Peça a um administrador (Comercial → Permissões → Editar proposta).</Alert>
        <Button variant="default" w="fit-content" leftSection={<IconArrowLeft size={16} />} onClick={() => router.push(`/orcamento-grafico/${orcamentoId}`)}>Voltar ao orçamento</Button>
      </Stack>
    )
  }

  return (
    <Stack gap="sm" p="md" style={{ height: 'calc(100vh - 80px)' }}>
      <Group justify="space-between" wrap="nowrap">
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
          <ActionIcon variant="default" onClick={() => router.push(`/orcamento-grafico/${orcamentoId}`)} aria-label="Voltar"><IconArrowLeft size={18} /></ActionIcon>
          <Title order={4}>{propostaId ? 'Editar proposta' : 'Nova proposta a partir da original'}</Title>
          {alterado && <Badge color="orange" variant="light">Alterações não salvas</Badge>}
        </Group>
        <Group gap="sm" wrap="nowrap">
          <TextInput size="xs" placeholder="Nome da proposta" value={nome} onChange={(e) => { setNome(e.currentTarget.value); setAlterado(true) }} w={260} />
          <Checkbox size="xs" label="Usar no envio" checked={ativa} onChange={(e) => { setAtiva(e.currentTarget.checked); setAlterado(true) }} />
          <Button leftSection={<IconDeviceFloppy size={16} />} loading={salvando} onClick={() => void salvar()}>Salvar</Button>
        </Group>
      </Group>

      {desatualizada && (
        <Alert color="orange" variant="light" icon={<IconAlertTriangle size={16} />} title="Valores desatualizados">
          <Group justify="space-between" wrap="nowrap">
            <Text size="sm">O orçamento foi recalculado depois que esta proposta foi salva. A tabela ainda mostra os valores antigos.</Text>
            <Button size="xs" variant="light" color="orange" leftSection={<IconRefresh size={14} />} loading={salvando} onClick={() => void salvar(true)}>
              Atualizar valores
            </Button>
          </Group>
        </Alert>
      )}

      <Group align="stretch" gap="sm" wrap="nowrap" style={{ flex: 1, minHeight: 0 }}>
        <Card withBorder padding="xs" style={{ width: 280, display: 'flex', flexDirection: 'column' }}>
          <Group justify="space-between" mb={6}>
            <Text size="sm" fw={600}>Blocos</Text>
            <Menu position="bottom-end" withinPortal>
              <Menu.Target><Button size="xs" variant="light" leftSection={<IconPlus size={14} />}>Adicionar</Button></Menu.Target>
              <Menu.Dropdown>
                <Menu.Item onClick={() => adicionar('TEXTO')}>Texto livre</Menu.Item>
                <Menu.Item onClick={() => adicionar('CAMPOS')}>Campos (rótulo: valor)</Menu.Item>
                <Menu.Item onClick={() => adicionar('ASSINATURA')}>Linha de assinatura</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
          <ScrollArea style={{ flex: 1 }}>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={blocos.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                <Stack gap={4}>
                  {blocos.map((b) => (
                    <ItemLista key={b.id} bloco={b} selecionado={b.id === selecionadoId}
                      onSelecionar={() => setSelecionadoId(b.id)}
                      onAlternar={() => atualizar(blocos.map((x) => (x.id === b.id ? { ...x, visivel: !x.visivel } : x)))}
                      onDuplicar={() => {
                        const i = blocos.findIndex((x) => x.id === b.id)
                        const copia = { ...b, id: novoId(), nome: `${nomeBloco(b)} (cópia)`, campos: b.campos?.map((c) => ({ ...c })) }
                        const lista = [...blocos]; lista.splice(i + 1, 0, copia); atualizar(lista); setSelecionadoId(copia.id)
                      }}
                      onExcluir={() => {
                        atualizar(blocos.filter((x) => x.id !== b.id))
                        if (selecionadoId === b.id) setSelecionadoId(null)
                      }} />
                  ))}
                </Stack>
              </SortableContext>
            </DndContext>
          </ScrollArea>
        </Card>

        <Card withBorder padding="sm" style={{ width: 380, overflow: 'auto' }}>
          {selecionado ? (
            <EditorBloco bloco={selecionado} onChange={(nb) => atualizar(blocos.map((x) => (x.id === nb.id ? nb : x)))} />
          ) : (
            <Text size="sm" c="dimmed">Selecione um bloco na lista para editar o texto.</Text>
          )}
        </Card>

        <Card withBorder padding={0} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <Group justify="space-between" px="sm" py={6} style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
            <Text size="sm" fw={600}>Prévia do PDF</Text>
            <Group gap={6}>
              {gerandoPrevia && <Loader size="xs" />}
              <Button size="xs" variant="subtle" leftSection={<IconRefresh size={14} />} onClick={() => void gerarPrevia(blocos)}>Atualizar</Button>
            </Group>
          </Group>
          {previaUrl
            ? <iframe title="Prévia da proposta" src={previaUrl} style={{ flex: 1, border: 0, width: '100%' }} />
            : <Group justify="center" p="xl" style={{ flex: 1 }}><Loader /></Group>}
        </Card>
      </Group>
    </Stack>
  )
}
