'use client'
/**
 * Materiais e envios de um Pedido/Proposta, somente leitura. Lido por Orçamento, Pedido/Proposta,
 * Pré-impressão e PCP:
 *  - imagens enviadas pelo representante/vendedor;
 *  - mockup, arte e faca ATUAIS (só a Pré-impressão alimenta);
 *  - envios do cliente pelo link (observação, alteração de arte/faca, peça piloto), com até 4 imagens.
 * Clique numa imagem abre o visualizador (ampliar, girar, navegar, baixar).
 * `destaque` (Pré-impressão): miniaturas maiores, imagem inteira sem corte.
 */
import { useCallback, useEffect, useState } from 'react'
import { ActionIcon, Alert, Badge, Box, Group, Loader, Modal, Paper, SimpleGrid, Stack, Text, Tooltip } from '@mantine/core'
import {
  IconChevronLeft, IconChevronRight, IconDownload, IconFileTypePdf, IconPhotoOff, IconRotateClockwise, IconZoomIn, IconZoomOut, IconZoomReset,
} from '@tabler/icons-react'
import { api } from '@/lib/api'
import { getAuthToken } from '@/lib/authStorage'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333/api'

interface Anexo { id: string; nome: string; tipo: string; categoria: string }
interface Envio {
  id: string
  tipo: string
  rotuloTipo: string
  texto: string
  autorNome: string | null
  criadoEm: string
  anexos: Array<{ id: string; nome: string; tipo: string }>
}
interface ImagemVisivel { src: string; nome: string; grupo: string }

const COR_TIPO: Record<string, string> = {
  OBSERVACAO: 'gray',
  ALTERACAO_ARTE: 'orange',
  ALTERACAO_FACA: 'red',
  PECA_PILOTO: 'grape',
}

// Fundo xadrez discreto: deixa visível arte/faca com fundo transparente ou branco.
const FUNDO_XADREZ = {
  backgroundColor: 'var(--mantine-color-default)',
  backgroundImage:
    'linear-gradient(45deg, rgba(128,128,128,.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,.12) 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
} as const

function urlAnexo(pedidoId: string, anexoId: string): string {
  return `${API_BASE}/orcamento-grafico/pedidos-proposta/${pedidoId}/anexos/${anexoId}?token=${getAuthToken() ?? ''}`
}

const ehImagem = (tipo: string) => (tipo || '').startsWith('image/')

function Miniatura({
  src, nome, tipo, altura, destaque, onAbrir,
}: { src: string; nome: string; tipo: string; altura: number; destaque: boolean; onAbrir: () => void }) {
  // Formatos que o navegador não desenha (ex.: HEIC, TIFF) caem no cartão de arquivo, com link para baixar.
  const [naoRenderiza, setNaoRenderiza] = useState(false)
  if (ehImagem(tipo) && !naoRenderiza) {
    return (
      <Box
        component="button"
        type="button"
        onClick={onAbrir}
        title={`${nome} (clique para ampliar)`}
        style={{
          ...FUNDO_XADREZ, position: 'relative', width: '100%', height: altura, padding: 4, cursor: 'zoom-in',
          borderRadius: 8, border: '1px solid var(--mantine-color-default-border)', overflow: 'hidden',
          transition: 'transform 150ms, box-shadow 150ms',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = 'var(--mantine-shadow-md)' }}
        onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'none' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={nome} onError={() => setNaoRenderiza(true)}
          style={{ width: '100%', height: '100%', objectFit: destaque ? 'contain' : 'cover', display: 'block' }} />
        <Box style={{ position: 'absolute', right: 6, bottom: 6, background: 'rgba(0,0,0,.55)', color: '#fff', borderRadius: 999, padding: 4, display: 'flex' }}>
          <IconZoomIn size={14} />
        </Box>
      </Box>
    )
  }
  return (
    <a href={src} target="_blank" rel="noreferrer" title={nome}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: altura, textDecoration: 'none', borderRadius: 8, border: '1px solid var(--mantine-color-default-border)', padding: 6 }}>
      <IconFileTypePdf size={destaque ? 44 : 32} color="var(--mantine-color-red-6)" />
      <Text size="xs" ta="center" lineClamp={2}>{nome}</Text>
    </a>
  )
}

function Grupo({ titulo, vazio, children, qtd }: { titulo: string; vazio: string; children: React.ReactNode; qtd: number }) {
  return (
    <div>
      <Group gap="xs" mb={6}>
        <Text fw={600} size="sm">{titulo}</Text>
        <Badge size="xs" variant="light" color={qtd > 0 ? 'blue' : 'gray'}>{qtd}</Badge>
      </Group>
      {qtd === 0 ? <Text size="xs" c="dimmed">{vazio}</Text> : children}
    </div>
  )
}

/** Visualizador de imagens: zoom (botões ou roda do mouse), girar, navegar entre as imagens e baixar. */
export function VisualizadorImagens({
  imagens, indice, onFechar, onTrocar,
}: { imagens: ImagemVisivel[]; indice: number | null; onFechar: () => void; onTrocar: (i: number) => void }) {
  const [zoom, setZoom] = useState(1)
  const [giro, setGiro] = useState(0)
  const atual = indice != null ? imagens[indice] : null
  useEffect(() => { setZoom(1); setGiro(0) }, [indice])
  useEffect(() => {
    if (indice == null) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && indice < imagens.length - 1) onTrocar(indice + 1)
      if (e.key === 'ArrowLeft' && indice > 0) onTrocar(indice - 1)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [indice, imagens.length, onTrocar])

  return (
    <Modal opened={!!atual} onClose={onFechar} size="90%" radius="md" centered
      title={atual ? (
        <Group gap="xs">
          <Badge variant="light">{atual.grupo}</Badge>
          <Text fw={600} size="sm" truncate="end" maw={420}>{atual.nome}</Text>
          {imagens.length > 1 && <Text size="xs" c="dimmed">{(indice ?? 0) + 1} de {imagens.length}</Text>}
        </Group>
      ) : null}>
      {atual && (
        <Stack gap="sm">
          <Group justify="center" gap="xs">
            <Tooltip label="Diminuir"><ActionIcon variant="light" onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))}><IconZoomOut size={18} /></ActionIcon></Tooltip>
            <Text size="sm" w={52} ta="center">{Math.round(zoom * 100)}%</Text>
            <Tooltip label="Ampliar"><ActionIcon variant="light" onClick={() => setZoom((z) => Math.min(5, z + 0.25))}><IconZoomIn size={18} /></ActionIcon></Tooltip>
            <Tooltip label="Tamanho original"><ActionIcon variant="light" onClick={() => { setZoom(1); setGiro(0) }}><IconZoomReset size={18} /></ActionIcon></Tooltip>
            <Tooltip label="Girar"><ActionIcon variant="light" onClick={() => setGiro((g) => (g + 90) % 360)}><IconRotateClockwise size={18} /></ActionIcon></Tooltip>
            <Tooltip label="Baixar / abrir em nova aba">
              <ActionIcon variant="light" component="a" href={atual.src} target="_blank" rel="noreferrer"><IconDownload size={18} /></ActionIcon>
            </Tooltip>
          </Group>
          <Group wrap="nowrap" gap="xs" align="center">
            <ActionIcon size="xl" variant="subtle" radius="xl" disabled={!indice} onClick={() => onTrocar((indice ?? 0) - 1)} aria-label="Anterior">
              <IconChevronLeft size={26} />
            </ActionIcon>
            <Box
              onWheel={(e) => { setZoom((z) => Math.min(5, Math.max(0.25, z + (e.deltaY < 0 ? 0.15 : -0.15)))) }}
              style={{ ...FUNDO_XADREZ, flex: 1, height: '72vh', overflow: 'auto', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={atual.src} alt={atual.nome}
                style={{
                  maxWidth: zoom <= 1 ? '100%' : 'none', maxHeight: zoom <= 1 ? '100%' : 'none',
                  transform: `scale(${zoom}) rotate(${giro}deg)`, transformOrigin: 'center', transition: 'transform 120ms',
                }} />
            </Box>
            <ActionIcon size="xl" variant="subtle" radius="xl" disabled={(indice ?? 0) >= imagens.length - 1}
              onClick={() => onTrocar((indice ?? 0) + 1)} aria-label="Próxima">
              <IconChevronRight size={26} />
            </ActionIcon>
          </Group>
          <Text size="xs" c="dimmed" ta="center">Use a roda do mouse para ampliar e as setas do teclado para navegar.</Text>
        </Stack>
      )}
    </Modal>
  )
}

export default function MateriaisPedidoPanel({
  pedidoId, atualizarEm, destaque = false,
}: { pedidoId: string; atualizarEm?: number; destaque?: boolean }) {
  const [anexos, setAnexos] = useState<Anexo[]>([])
  const [envios, setEnvios] = useState<Envio[]>([])
  const [faca, setFaca] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [aberta, setAberta] = useState<number | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const [a, e, f] = await Promise.all([
        api.get<Anexo[]>(`/orcamento-grafico/pedidos-proposta/${pedidoId}/anexos`),
        api.get<Envio[]>(`/orcamento-grafico/pedidos-proposta/${pedidoId}/envios-cliente`),
        api.get(`/orcamento-grafico/pedidos-proposta/${pedidoId}/ficha-rascunho`).catch(() => ({ data: null })),
      ])
      setAnexos(Array.isArray(a.data) ? a.data : [])
      setEnvios(Array.isArray(e.data) ? e.data : [])
      setFaca(f.data?.imagemFaca ?? null)
    } catch (err) {
      setErro((err as { response?: { data?: { message?: string } } }).response?.data?.message || 'Não foi possível carregar os materiais.')
    } finally {
      setCarregando(false)
    }
  }, [pedidoId])

  useEffect(() => { void carregar() }, [carregar, atualizarEm])

  if (carregando) return <Loader size="sm" />
  if (erro) return <Alert color="red">{erro}</Alert>

  const doRepresentante = anexos.filter((a) => a.categoria === 'GERAL')
  const mockups = anexos.filter((a) => a.categoria === 'MOCKUP')
  const artes = anexos.filter((a) => a.categoria === 'ARTE')

  // Lista única para o visualizador navegar entre todas as imagens do pedido.
  const imagens: ImagemVisivel[] = []
  const indiceDe = new Map<string, number>()
  const registrar = (chave: string, src: string, nome: string, grupo: string) => { indiceDe.set(chave, imagens.length); imagens.push({ src, nome, grupo }) }
  artes.filter((a) => ehImagem(a.tipo)).forEach((a) => registrar(a.id, urlAnexo(pedidoId, a.id), a.nome, 'Arte'))
  if (faca) registrar('faca', faca, 'Faca / matriz', 'Faca')
  mockups.filter((a) => ehImagem(a.tipo)).forEach((a) => registrar(a.id, urlAnexo(pedidoId, a.id), a.nome, 'Mockup'))
  doRepresentante.filter((a) => ehImagem(a.tipo)).forEach((a) => registrar(a.id, urlAnexo(pedidoId, a.id), a.nome, 'Representante'))
  envios.forEach((e) => e.anexos.filter((a) => ehImagem(a.tipo)).forEach((a) => registrar(a.id, urlAnexo(pedidoId, a.id), a.nome, e.rotuloTipo)))

  const alturaPequena = destaque ? 150 : 110
  const alturaGrande = destaque ? 260 : 110
  const colsGrande = destaque ? { base: 1, sm: 2 } : { base: 2, sm: 4 }
  const colsPequena = destaque ? { base: 2, sm: 3 } : { base: 2, sm: 4 }

  const mini = (a: { id: string; nome: string; tipo: string }, altura: number) => (
    <Miniatura key={a.id} src={urlAnexo(pedidoId, a.id)} nome={a.nome} tipo={a.tipo} altura={altura} destaque={destaque}
      onAbrir={() => setAberta(indiceDe.get(a.id) ?? null)} />
  )

  return (
    <Stack gap="md">
      <Grupo titulo="Arte atual (Pré-impressão)" vazio="Ainda sem arte." qtd={artes.length}>
        <SimpleGrid cols={colsGrande}>{artes.map((a) => mini(a, alturaGrande))}</SimpleGrid>
      </Grupo>

      <Grupo titulo="Faca atual (Pré-impressão)" vazio="Ainda sem imagem da faca." qtd={faca ? 1 : 0}>
        {faca ? (
          <SimpleGrid cols={colsGrande}>
            <Miniatura src={faca} nome="Faca / matriz" tipo="image/*" altura={alturaGrande} destaque={destaque}
              onAbrir={() => setAberta(indiceDe.get('faca') ?? null)} />
          </SimpleGrid>
        ) : <IconPhotoOff size={18} />}
      </Grupo>

      <Grupo titulo="Mockup atual (Pré-impressão)" vazio="Ainda sem mockup." qtd={mockups.length}>
        <SimpleGrid cols={colsPequena}>{mockups.map((a) => mini(a, alturaPequena))}</SimpleGrid>
      </Grupo>

      <Grupo titulo="Enviado pelo representante / vendedor" vazio="Nenhuma imagem enviada." qtd={doRepresentante.length}>
        <SimpleGrid cols={colsPequena}>{doRepresentante.map((a) => mini(a, alturaPequena))}</SimpleGrid>
      </Grupo>

      <Grupo titulo="Envios do cliente pelo link" vazio="O cliente ainda não enviou nada pelo link." qtd={envios.length}>
        <Stack gap="xs">
          {envios.map((e) => (
            <Paper key={e.id} withBorder p="sm" radius="md">
              <Group justify="space-between" mb={4} wrap="wrap" gap="xs">
                <Group gap="xs">
                  <Badge color={COR_TIPO[e.tipo] ?? 'gray'} variant="light">{e.rotuloTipo}</Badge>
                  <Text size="sm" fw={500}>{e.autorNome || 'Cliente'}</Text>
                </Group>
                <Text size="xs" c="dimmed">{new Date(e.criadoEm).toLocaleString('pt-BR')}</Text>
              </Group>
              {e.texto && <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{e.texto}</Text>}
              {e.anexos.length > 0 && (
                <SimpleGrid cols={colsPequena} mt="xs">{e.anexos.map((a) => mini(a, alturaPequena))}</SimpleGrid>
              )}
            </Paper>
          ))}
        </Stack>
      </Grupo>

      <VisualizadorImagens imagens={imagens} indice={aberta} onFechar={() => setAberta(null)} onTrocar={setAberta} />
    </Stack>
  )
}
