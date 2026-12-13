'use client'
/**
 * Gravação de áudio pelo microfone (MediaRecorder). Exige HTTPS e permissão do usuário.
 * Safari/iOS grava em mp4/aac; Chrome/Android em webm/opus: usamos o formato que o aparelho suportar.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

export const MAX_SEG_AUDIO = 180

export interface AudioGravado {
  blob: Blob
  duracaoSeg: number
  nome: string
  url: string
}

function escolherFormato(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null
  const candidatos = [
    { mime: 'audio/webm;codecs=opus', ext: 'webm' },
    { mime: 'audio/webm', ext: 'webm' },
    { mime: 'audio/mp4', ext: 'm4a' },
    { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
  ]
  return candidatos.find((c) => MediaRecorder.isTypeSupported(c.mime)) ?? { mime: '', ext: 'webm' }
}

export function useGravadorAudio() {
  const [gravando, setGravando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [audio, setAudio] = useState<AudioGravado | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const pedacos = useRef<Blob[]>([])
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const inicio = useRef(0)
  const descartar = useRef(false)

  const suportado = typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

  const limparRecursos = useCallback(() => {
    if (timer.current) clearInterval(timer.current)
    timer.current = null
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }, [])

  const parar = useCallback(() => {
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
  }, [])

  const apagar = useCallback(() => {
    setAudio((a) => { if (a) URL.revokeObjectURL(a.url); return null })
    setSegundos(0)
  }, [])

  const iniciar = useCallback(async () => {
    setErro(null)
    if (!suportado) { setErro('Este aparelho/navegador não permite gravar áudio.'); return }
    try {
      apagar()
      const s = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.current = s
      const fmt = escolherFormato()!
      const r = new MediaRecorder(s, fmt.mime ? { mimeType: fmt.mime } : undefined)
      pedacos.current = []
      descartar.current = false
      r.ondataavailable = (e) => { if (e.data.size > 0) pedacos.current.push(e.data) }
      r.onstop = () => {
        const dur = Math.max(1, Math.round((Date.now() - inicio.current) / 1000))
        limparRecursos()
        setGravando(false)
        if (descartar.current || pedacos.current.length === 0) return
        const tipo = r.mimeType || fmt.mime || 'audio/webm'
        const blob = new Blob(pedacos.current, { type: tipo })
        setAudio({ blob, duracaoSeg: dur, nome: `audio.${fmt.ext}`, url: URL.createObjectURL(blob) })
      }
      rec.current = r
      inicio.current = Date.now()
      setSegundos(0)
      r.start()
      setGravando(true)
      timer.current = setInterval(() => {
        const seg = Math.round((Date.now() - inicio.current) / 1000)
        setSegundos(seg)
        if (seg >= MAX_SEG_AUDIO) parar()
      }, 250)
    } catch (e: any) {
      limparRecursos()
      setGravando(false)
      setErro(e?.name === 'NotAllowedError'
        ? 'Permita o uso do microfone para gravar.'
        : 'Não foi possível acessar o microfone.')
    }
  }, [apagar, limparRecursos, parar, suportado])

  const cancelar = useCallback(() => {
    descartar.current = true
    parar()
    limparRecursos()
    setGravando(false)
    setSegundos(0)
  }, [limparRecursos, parar])

  useEffect(() => () => {
    descartar.current = true
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
    limparRecursos()
  }, [limparRecursos])

  return { suportado, gravando, segundos, audio, erro, iniciar, parar, cancelar, apagar }
}

export function formatarSegundos(total: number) {
  const m = Math.floor(total / 60)
  const s = Math.floor(total % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}
