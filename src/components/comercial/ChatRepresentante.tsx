'use client'

/**
 * Conversa entre o representante e o Comercial sobre um orçamento/pedido (reunião 02/02/2026).
 * Genérico: quem usa informa como listar/enviar (portal e ERP têm clientes de API diferentes).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Group, Loader, Paper, ScrollArea, Stack, Text, Textarea } from '@mantine/core'
import { IconSend } from '@tabler/icons-react'

export interface MensagemChat { id: string; autorTipo: 'REPRESENTANTE' | 'COMERCIAL'; autorNome: string; texto: string; criadoEm: string }

export default function ChatRepresentante({
  meuTipo, listar, enviar,
}: {
  meuTipo: 'REPRESENTANTE' | 'COMERCIAL'
  listar: () => Promise<MensagemChat[]>
  enviar: (texto: string) => Promise<void>
}) {
  const [msgs, setMsgs] = useState<MensagemChat[]>([])
  const [loading, setLoading] = useState(true)
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const fim = useRef<HTMLDivElement>(null)

  const carregar = useCallback(async () => {
    try { setMsgs(await listar()) } catch { /* mantém o que já tem */ } finally { setLoading(false) }
  }, [listar])

  useEffect(() => {
    void carregar()
    const t = setInterval(() => { void carregar() }, 20000)
    return () => clearInterval(t)
  }, [carregar])

  useEffect(() => { fim.current?.scrollIntoView({ block: 'nearest' }) }, [msgs.length])

  async function mandar() {
    const t = texto.trim()
    if (!t) return
    setEnviando(true); setErro(null)
    try {
      await enviar(t)
      setTexto('')
      await carregar()
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível enviar a mensagem.')
    } finally { setEnviando(false) }
  }

  return (
    <Stack gap="xs">
      <ScrollArea h={220} type="auto">
        {loading ? <Loader size="xs" /> : msgs.length === 0 ? (
          <Text size="sm" c="dimmed">Nenhuma mensagem ainda. Use este espaço para tirar dúvidas.</Text>
        ) : (
          <Stack gap={6} pr="xs">
            {msgs.map((m) => {
              const minha = m.autorTipo === meuTipo
              return (
                <Group key={m.id} justify={minha ? 'flex-end' : 'flex-start'}>
                  <Paper p="xs" radius="md" withBorder maw="80%"
                    style={{ background: minha ? 'var(--mantine-color-blue-light)' : undefined }}>
                    <Text size="xs" c="dimmed">{m.autorNome} · {new Date(m.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</Text>
                    <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{m.texto}</Text>
                  </Paper>
                </Group>
              )
            })}
            <div ref={fim} />
          </Stack>
        )}
      </ScrollArea>
      <Textarea placeholder="Escreva sua mensagem" autosize minRows={2} maxRows={5} maxLength={2000}
        value={texto} onChange={(e) => setTexto(e.currentTarget.value)} error={erro} />
      <Group justify="flex-end">
        <Button size="xs" leftSection={<IconSend size={14} />} loading={enviando} onClick={mandar} disabled={!texto.trim()}>Enviar</Button>
      </Group>
    </Stack>
  )
}
