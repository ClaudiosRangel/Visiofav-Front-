'use client'
/** Mostra a explicação da arte (texto) e os áudios gravados pelo representante, no ERP. */
import { useEffect, useState } from 'react'
import { Group, Loader, Paper, Stack, Text } from '@mantine/core'
import { IconMicrophone } from '@tabler/icons-react'
import { api } from '@/lib/api'

interface AudioInfo { id: string; nome: string; tipo: string }

function Player({ pedidoId, audio }: { pedidoId: string; audio: AudioInfo }) {
  const [url, setUrl] = useState<string | null>(null)
  const [falhou, setFalhou] = useState(false)
  useEffect(() => {
    let ativo = true
    let criada: string | null = null
    api.get(`/orcamento-grafico/pedidos-proposta/${pedidoId}/anexos/${audio.id}`, { responseType: 'blob' })
      .then(({ data }) => {
        if (!ativo) return
        const b = data as Blob
        criada = URL.createObjectURL(b.type ? b : new Blob([b], { type: audio.tipo }))
        setUrl(criada)
      })
      .catch(() => { if (ativo) setFalhou(true) })
    return () => { ativo = false; if (criada) URL.revokeObjectURL(criada) }
  }, [pedidoId, audio.id, audio.tipo])
  if (falhou) return <Text size="xs" c="red">Não foi possível carregar o áudio.</Text>
  if (!url) return <Loader size="xs" />
  return <audio controls preload="metadata" src={url} style={{ width: '100%', maxWidth: 360, height: 36 }} />
}

export default function ExplicacaoArteBloco({
  pedidoId, texto, audios, compacto,
}: {
  pedidoId: string
  texto?: string | null
  /** Se não vier, busca na lista de anexos do pedido. */
  audios?: AudioInfo[]
  compacto?: boolean
}) {
  const [lista, setLista] = useState<AudioInfo[] | null>(audios ?? null)
  useEffect(() => {
    if (audios) { setLista(audios); return }
    let ativo = true
    api.get(`/orcamento-grafico/pedidos-proposta/${pedidoId}/anexos`)
      .then(({ data }) => {
        if (!ativo) return
        const arr = (Array.isArray(data) ? data : data?.anexos ?? []) as Array<AudioInfo & { categoria?: string }>
        setLista(arr.filter((a) => a.categoria === 'AUDIO_EXPLICACAO'))
      })
      .catch(() => { if (ativo) setLista([]) })
    return () => { ativo = false }
  }, [pedidoId, audios])

  const temTexto = !!texto?.trim()
  const temAudio = !!lista && lista.length > 0
  if (!temTexto && !temAudio) return null
  return (
    <Paper withBorder p={compacto ? 'xs' : 'sm'} radius="md" bg="var(--mantine-color-yellow-light)">
      <Stack gap={6}>
        <Group gap={6}>
          <IconMicrophone size={14} />
          <Text size={compacto ? 'xs' : 'sm'} fw={600}>Explicação da arte (representante)</Text>
        </Group>
        {temTexto && <Text size={compacto ? 'xs' : 'sm'} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{texto}</Text>}
        {temAudio && lista!.map((a) => <Player key={a.id} pedidoId={pedidoId} audio={a} />)}
      </Stack>
    </Paper>
  )
}
