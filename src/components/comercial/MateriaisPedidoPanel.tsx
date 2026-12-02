'use client'
/**
 * Materiais e envios de um Pedido/Proposta, somente leitura. Lido por Orçamento, Pedido/Proposta,
 * Pré-impressão e PCP:
 *  - imagens enviadas pelo representante/vendedor;
 *  - mockup, arte e faca ATUAIS (só a Pré-impressão alimenta);
 *  - envios do cliente pelo link (observação, alteração de arte/faca, peça piloto), com até 4 imagens.
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Group, Loader, Paper, SimpleGrid, Stack, Text } from '@mantine/core'
import { IconFileTypePdf, IconPhotoOff } from '@tabler/icons-react'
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

const COR_TIPO: Record<string, string> = {
  OBSERVACAO: 'gray',
  ALTERACAO_ARTE: 'orange',
  ALTERACAO_FACA: 'red',
  PECA_PILOTO: 'grape',
}

function urlAnexo(pedidoId: string, anexoId: string): string {
  return `${API_BASE}/orcamento-grafico/pedidos-proposta/${pedidoId}/anexos/${anexoId}?token=${getAuthToken() ?? ''}`
}

function Miniatura({ pedidoId, anexo }: { pedidoId: string; anexo: { id: string; nome: string; tipo: string } }) {
  const src = urlAnexo(pedidoId, anexo.id)
  // Formatos que o navegador não desenha (ex.: HEIC, TIFF) caem no cartão de arquivo, com link para baixar.
  const [naoRenderiza, setNaoRenderiza] = useState(false)
  if ((anexo.tipo || '').startsWith('image/') && !naoRenderiza) {
    return (
      <a href={src} target="_blank" rel="noreferrer" title={anexo.nome}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={anexo.nome} onError={() => setNaoRenderiza(true)}
          style={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--mantine-color-default-border)' }} />
      </a>
    )
  }
  return (
    <a href={src} target="_blank" rel="noreferrer" title={anexo.nome}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 110, textDecoration: 'none', borderRadius: 6, border: '1px solid var(--mantine-color-default-border)', padding: 6 }}>
      <IconFileTypePdf size={32} color="var(--mantine-color-red-6)" />
      <Text size="xs" ta="center" lineClamp={2}>{anexo.nome}</Text>
    </a>
  )
}

function Grupo({ titulo, vazio, children, qtd }: { titulo: string; vazio: string; children: React.ReactNode; qtd: number }) {
  return (
    <div>
      <Group gap="xs" mb={4}>
        <Text fw={600} size="sm">{titulo}</Text>
        <Badge size="xs" variant="light" color={qtd > 0 ? 'blue' : 'gray'}>{qtd}</Badge>
      </Group>
      {qtd === 0 ? <Text size="xs" c="dimmed">{vazio}</Text> : children}
    </div>
  )
}

export default function MateriaisPedidoPanel({ pedidoId, atualizarEm }: { pedidoId: string; atualizarEm?: number }) {
  const [anexos, setAnexos] = useState<Anexo[]>([])
  const [envios, setEnvios] = useState<Envio[]>([])
  const [faca, setFaca] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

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

  return (
    <Stack gap="md">
      <Grupo titulo="Enviado pelo representante / vendedor" vazio="Nenhuma imagem enviada." qtd={doRepresentante.length}>
        <SimpleGrid cols={{ base: 2, sm: 4 }}>
          {doRepresentante.map((a) => <Miniatura key={a.id} pedidoId={pedidoId} anexo={a} />)}
        </SimpleGrid>
      </Grupo>

      <Grupo titulo="Mockup atual (Pré-impressão)" vazio="Ainda sem mockup." qtd={mockups.length}>
        <SimpleGrid cols={{ base: 2, sm: 4 }}>
          {mockups.map((a) => <Miniatura key={a.id} pedidoId={pedidoId} anexo={a} />)}
        </SimpleGrid>
      </Grupo>

      <Grupo titulo="Arte atual (Pré-impressão)" vazio="Ainda sem arte." qtd={artes.length}>
        <SimpleGrid cols={{ base: 2, sm: 4 }}>
          {artes.map((a) => <Miniatura key={a.id} pedidoId={pedidoId} anexo={a} />)}
        </SimpleGrid>
      </Grupo>

      <Grupo titulo="Faca atual (Pré-impressão)" vazio="Ainda sem imagem da faca." qtd={faca ? 1 : 0}>
        {faca ? (
          <a href={faca} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={faca} alt="Faca" style={{ maxWidth: 220, maxHeight: 160, objectFit: 'contain', borderRadius: 6, border: '1px solid var(--mantine-color-default-border)' }} />
          </a>
        ) : <IconPhotoOff size={18} />}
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
                <SimpleGrid cols={{ base: 2, sm: 4 }} mt="xs">
                  {e.anexos.map((a) => <Miniatura key={a.id} pedidoId={pedidoId} anexo={a} />)}
                </SimpleGrid>
              )}
            </Paper>
          ))}
        </Stack>
      </Grupo>
    </Stack>
  )
}
