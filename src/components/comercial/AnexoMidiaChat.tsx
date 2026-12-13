'use client'
/** Exibe a imagem ou o áudio de uma mensagem do chat (baixa com autenticação e usa blob URL). */
import { useEffect, useRef, useState } from 'react'
import { Box, Loader, Text } from '@mantine/core'
import type { AnexoChat } from './chat-api'

export default function AnexoMidiaChat({
  anexo, mensagemId, baixar,
}: {
  anexo: AnexoChat
  mensagemId: string
  baixar?: (mensagemId: string, anexoId: string) => Promise<Blob>
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [aberta, setAberta] = useState(false)
  const baixarRef = useRef(baixar)
  baixarRef.current = baixar
  const temBaixar = !!baixar
  const ehAudio = anexo.tipo.startsWith('audio/') || anexo.tipo.startsWith('video/')

  useEffect(() => {
    if (!temBaixar || !baixarRef.current) return
    let ativo = true
    let criada: string | null = null
    baixarRef.current(mensagemId, anexo.id)
      .then((b) => {
        if (!ativo) return
        const tipado = b.type ? b : new Blob([b], { type: anexo.tipo })
        criada = URL.createObjectURL(tipado)
        setUrl(criada)
      })
      .catch(() => { if (ativo) setFalhou(true) })
    return () => { ativo = false; if (criada) URL.revokeObjectURL(criada) }
  }, [temBaixar, mensagemId, anexo.id, anexo.tipo])

  if (falhou) return <Text size="xs" c="red">Não foi possível carregar {ehAudio ? 'o áudio' : 'a imagem'}.</Text>
  if (!url) return <Loader size="xs" />

  if (ehAudio) {
    return <audio controls preload="metadata" src={url} style={{ width: 'min(240px, 100%)', height: 36 }} />
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url} alt={anexo.nome} onClick={() => setAberta(true)}
        style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 8, display: 'block', cursor: 'zoom-in' }}
      />
      {aberta && (
        <Box
          onClick={() => setAberta(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.85)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12, cursor: 'zoom-out',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={anexo.nome} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
        </Box>
      )}
    </>
  )
}
