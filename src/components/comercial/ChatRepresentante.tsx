'use client'

/**
 * Conversa entre o representante e o Comercial sobre um orçamento/pedido.
 * Genérico: quem usa informa a API da conversa (portal e ERP têm clientes HTTP diferentes).
 * Recursos: reações (Amei, Joia, Beleza), editar e excluir a própria mensagem enquanto o outro
 * lado não viu, indicação de "visto" e "editada".
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActionIcon, Box, Button, Group, Loader, Menu, Paper, ScrollArea, Stack, Text, Textarea, Tooltip, UnstyledButton } from '@mantine/core'
import { IconCheck, IconChecks, IconDotsVertical, IconMicrophone, IconMoodSmile, IconPaperclip, IconPencil, IconPlayerStopFilled, IconSend, IconTrash, IconX } from '@tabler/icons-react'
import AnexoMidiaChat from './AnexoMidiaChat'
import { formatarSegundos, useGravadorAudio } from './useGravadorAudio'
import { REACOES, emojiDe, type AutorTipo, type ChatApi, type MensagemChat, type Reacao } from './chat-api'

export type { MensagemChat } from './chat-api'

function horario(iso: string) {
  const d = new Date(iso)
  const hoje = new Date()
  const mesmoDia = d.toDateString() === hoje.toDateString()
  return mesmoDia
    ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

function Bolha({
  m, minha, outroTipo, api, onMudou,
}: {
  m: MensagemChat
  minha: boolean
  outroTipo: AutorTipo
  api: ChatApi
  onMudou: () => Promise<void>
}) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(m.texto)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const meuTipo: AutorTipo = outroTipo === 'COMERCIAL' ? 'REPRESENTANTE' : 'COMERCIAL'
  const minhaReacao = m.reacoes?.[meuTipo]
  const reacoesVisiveis = [m.reacoes?.REPRESENTANTE, m.reacoes?.COMERCIAL].filter(Boolean) as Reacao[]

  async function acao(fn: () => Promise<void>) {
    setOcupado(true); setErro(null)
    try { await fn(); await onMudou() } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível concluir.')
      await onMudou()
    } finally { setOcupado(false) }
  }

  return (
    <Group justify={minha ? 'flex-end' : 'flex-start'} wrap="nowrap" align="flex-end" gap={4}
      style={{ animation: 'vizorChatEntrada 180ms ease-out' }}>
      {!minha && api.reagir && (
        <Box style={{ order: 2 }}>
          <Menu position="top" withArrow shadow="md">
            <Menu.Target>
              <Tooltip label="Reagir" withArrow openDelay={300}>
                <ActionIcon variant="subtle" color="gray" size="sm" radius="xl"><IconMoodSmile size={16} /></ActionIcon>
              </Tooltip>
            </Menu.Target>
            <Menu.Dropdown p={4}>
              <Group gap={2}>
                {REACOES.map((r) => (
                  <Tooltip key={r.valor} label={r.rotulo} withArrow>
                    <UnstyledButton
                      onClick={() => void acao(() => api.reagir!(m.id, minhaReacao === r.valor ? null : r.valor))}
                      style={{
                        fontSize: 22, lineHeight: 1, padding: 6, borderRadius: 999,
                        background: minhaReacao === r.valor ? 'var(--mantine-color-blue-light)' : undefined,
                        transition: 'transform 120ms',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.25)' }}
                      onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)' }}
                    >
                      {r.emoji}
                    </UnstyledButton>
                  </Tooltip>
                ))}
              </Group>
            </Menu.Dropdown>
          </Menu>
        </Box>
      )}

      <Box maw="80%" style={{ position: 'relative' }}>
        <Paper
          px="sm" py={6} radius="lg" withBorder={!minha} shadow={minha ? 'xs' : undefined}
          style={{
            background: minha ? 'var(--mantine-color-blue-filled)' : 'var(--mantine-color-default)',
            color: minha ? 'white' : undefined,
            borderBottomRightRadius: minha ? 4 : undefined,
            borderBottomLeftRadius: minha ? undefined : 4,
          }}
        >
          <Group justify="space-between" gap="xs" wrap="nowrap">
            <Text size="xs" fw={600} c={minha ? 'rgba(255,255,255,0.85)' : 'dimmed'} truncate="end">{m.autorNome}</Text>
            {minha && m.podeAlterar && (api.editar || api.excluir) && !editando && (
              <Menu position="bottom-end" withArrow shadow="md">
                <Menu.Target>
                  <ActionIcon variant="transparent" size="xs" c="white" aria-label="Opções da mensagem"><IconDotsVertical size={14} /></ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  {api.editar && <Menu.Item leftSection={<IconPencil size={14} />} onClick={() => { setTexto(m.texto); setEditando(true) }}>Editar</Menu.Item>}
                  {api.excluir && (
                    <Menu.Item color="red" leftSection={<IconTrash size={14} />}
                      onClick={() => { if (confirm('Excluir esta mensagem?')) void acao(() => api.excluir!(m.id)) }}>
                      Excluir
                    </Menu.Item>
                  )}
                </Menu.Dropdown>
              </Menu>
            )}
          </Group>

          {editando ? (
            <Stack gap={4} mt={4}>
              <Textarea autosize minRows={1} maxRows={5} maxLength={2000} value={texto}
                onChange={(e) => setTexto(e.currentTarget.value)} styles={{ input: { color: 'var(--mantine-color-text)' } }} />
              <Group gap={4} justify="flex-end">
                <ActionIcon size="sm" variant="white" color="gray" onClick={() => setEditando(false)} aria-label="Cancelar"><IconX size={14} /></ActionIcon>
                <ActionIcon size="sm" variant="white" color="blue" loading={ocupado} disabled={!texto.trim()}
                  onClick={() => void acao(async () => { await api.editar!(m.id, texto.trim()); setEditando(false) })} aria-label="Salvar">
                  <IconCheck size={14} />
                </ActionIcon>
              </Group>
            </Stack>
          ) : (
            <Stack gap={4}>
              {(m.anexos ?? []).map((a) => (
                <AnexoMidiaChat key={a.id} anexo={a} mensagemId={m.id} baixar={api.baixarAnexo} />
              ))}
              {m.texto.trim() !== '' && (
                <Text size="sm" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.texto}</Text>
              )}
            </Stack>
          )}

          <Group gap={4} justify="flex-end" mt={2} wrap="nowrap">
            {m.editadaEm && <Text size="10px" c={minha ? 'rgba(255,255,255,0.75)' : 'dimmed'} fs="italic">editada</Text>}
            <Text size="10px" c={minha ? 'rgba(255,255,255,0.75)' : 'dimmed'}>{horario(m.criadoEm)}</Text>
            {minha && (
              <Tooltip label={m.lidaEm ? `Vista em ${horario(m.lidaEm)}` : 'Ainda não vista'} withArrow>
                <span style={{ display: 'inline-flex', color: m.lidaEm ? '#a5f3fc' : 'rgba(255,255,255,0.75)' }}>
                  {m.lidaEm ? <IconChecks size={14} /> : <IconCheck size={14} />}
                </span>
              </Tooltip>
            )}
          </Group>
        </Paper>

        {reacoesVisiveis.length > 0 && (
          <Group gap={2} style={{ position: 'absolute', bottom: -12, [minha ? 'left' : 'right']: 8 }}>
            <Paper radius="xl" px={6} py={0} shadow="xs" withBorder style={{ fontSize: 14, lineHeight: '20px' }}>
              {reacoesVisiveis.map((r, i) => <span key={i}>{emojiDe(r)}</span>)}
            </Paper>
          </Group>
        )}
        {erro && <Text size="xs" c="red" mt={4}>{erro}</Text>}
      </Box>
    </Group>
  )
}

export default function ChatRepresentante({
  meuTipo, api, listar, enviar, altura = 300, onAtualizou,
}: {
  meuTipo: AutorTipo
  /** API completa da conversa (com editar/excluir/reagir). */
  api?: ChatApi
  /** Compatibilidade: só listar/enviar. */
  listar?: () => Promise<MensagemChat[]>
  enviar?: (texto: string) => Promise<void>
  altura?: number
  /** Chamado depois de cada carga (ex.: para atualizar o contador de não lidas). */
  onAtualizou?: () => void
}) {
  const chat: ChatApi = api ?? { listar: listar!, enviar: enviar! }
  const outroTipo: AutorTipo = meuTipo === 'COMERCIAL' ? 'REPRESENTANTE' : 'COMERCIAL'
  const [msgs, setMsgs] = useState<MensagemChat[]>([])
  const [loading, setLoading] = useState(true)
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const fim = useRef<HTMLDivElement>(null)
  const arquivoRef = useRef<HTMLInputElement>(null)
  const [imagem, setImagem] = useState<File | null>(null)
  const [previa, setPrevia] = useState<string | null>(null)
  const gravador = useGravadorAudio()
  const aceitaAnexo = !!chat.enviarAnexo
  useEffect(() => {
    if (!imagem) { setPrevia(null); return }
    const u = URL.createObjectURL(imagem)
    setPrevia(u)
    return () => URL.revokeObjectURL(u)
  }, [imagem])
  const listarRef = useRef(chat.listar)
  listarRef.current = chat.listar
  const onAtualizouRef = useRef(onAtualizou)
  onAtualizouRef.current = onAtualizou

  const carregar = useCallback(async () => {
    try { setMsgs(await listarRef.current()); onAtualizouRef.current?.() } catch { /* mantém o que já tem */ } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    void carregar()
    const t = setInterval(() => { void carregar() }, 15000)
    return () => clearInterval(t)
  }, [carregar])

  useEffect(() => { fim.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [msgs.length])

  const temAnexoPendente = !!imagem || !!gravador.audio
  const podeEnviar = !!texto.trim() || temAnexoPendente

  function escolherImagem(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (!f) return
    if (!f.type.startsWith('image/') || f.type === 'image/svg+xml') { setErro('Escolha uma imagem (PNG, JPG...).'); return }
    if (f.size > 10 * 1024 * 1024) { setErro('A imagem passa do limite de 10MB.'); return }
    setErro(null)
    gravador.apagar()
    setImagem(f)
  }

  async function mandar() {
    const t = texto.trim()
    if (!t && !temAnexoPendente) return
    setEnviando(true); setErro(null)
    try {
      if (gravador.audio && chat.enviarAnexo) {
        await chat.enviarAnexo(gravador.audio.blob, gravador.audio.nome, t, gravador.audio.duracaoSeg)
        gravador.apagar()
      } else if (imagem && chat.enviarAnexo) {
        await chat.enviarAnexo(imagem, imagem.name || 'imagem.jpg', t)
        setImagem(null)
      } else {
        await chat.enviar(t)
      }
      setTexto('')
      await carregar()
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível enviar a mensagem.')
    } finally { setEnviando(false) }
  }

  return (
    <Stack gap="xs">
      <style>{`@keyframes vizorChatEntrada { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }`}</style>
      <ScrollArea h={altura} type="auto" offsetScrollbars>
        {loading ? <Loader size="xs" /> : msgs.length === 0 ? (
          <Stack align="center" gap={4} py="xl">
            <Text size="sm" c="dimmed">Nenhuma mensagem ainda.</Text>
            <Text size="xs" c="dimmed">Use este espaço para tirar dúvidas sobre o orçamento.</Text>
          </Stack>
        ) : (
          <Stack gap={14} pr="xs" py={4}>
            {msgs.map((m) => (
              <Bolha key={m.id} m={m} minha={m.autorTipo === meuTipo} outroTipo={outroTipo} api={chat} onMudou={carregar} />
            ))}
            <div ref={fim} />
          </Stack>
        )}
      </ScrollArea>
      {(previa || gravador.audio) && (
        <Group gap="xs" wrap="nowrap" align="center">
          {previa && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previa} alt="Prévia" style={{ height: 56, borderRadius: 8, objectFit: 'cover' }} />
          )}
          {gravador.audio && <audio controls src={gravador.audio.url} style={{ height: 36, maxWidth: '100%' }} />}
          <ActionIcon variant="subtle" color="gray" aria-label="Remover anexo"
            onClick={() => { setImagem(null); gravador.apagar() }}><IconTrash size={16} /></ActionIcon>
        </Group>
      )}
      {gravador.gravando ? (
        <Group gap="xs" wrap="nowrap" align="center">
          <Box style={{ width: 10, height: 10, borderRadius: 999, background: 'var(--mantine-color-red-6)', animation: 'vizorChatEntrada 600ms ease-in-out infinite alternate' }} />
          <Text size="sm" fw={600}>Gravando {formatarSegundos(gravador.segundos)}</Text>
          <Box style={{ flex: 1 }} />
          <Button variant="default" radius="xl" onClick={gravador.cancelar}>Cancelar</Button>
          <Button color="red" radius="xl" leftSection={<IconPlayerStopFilled size={14} />} onClick={gravador.parar}>Parar</Button>
        </Group>
      ) : (
      <Group align="flex-end" gap="xs" wrap="nowrap">
        {aceitaAnexo && (
          <>
            <input ref={arquivoRef} type="file" accept="image/*" hidden onChange={escolherImagem} />
            <Tooltip label="Enviar imagem" withArrow>
              <ActionIcon size={36} radius="xl" variant="default" aria-label="Enviar imagem" onClick={() => arquivoRef.current?.click()}>
                <IconPaperclip size={18} />
              </ActionIcon>
            </Tooltip>
            {gravador.suportado && (
              <Tooltip label="Gravar áudio" withArrow>
                <ActionIcon size={36} radius="xl" variant="default" aria-label="Gravar áudio"
                  onClick={() => { setImagem(null); void gravador.iniciar() }}>
                  <IconMicrophone size={18} />
                </ActionIcon>
              </Tooltip>
            )}
          </>
        )}
        <Textarea
          style={{ flex: 1 }}
          placeholder="Escreva sua mensagem (Enter envia, Shift+Enter quebra linha)"
          autosize minRows={1} maxRows={5} maxLength={2000} radius="xl"
          value={texto} onChange={(e) => setTexto(e.currentTarget.value)} error={erro ?? gravador.erro}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void mandar() }
          }}
        />
        <Button radius="xl" leftSection={<IconSend size={14} />} loading={enviando} onClick={mandar} disabled={!podeEnviar}>Enviar</Button>
      </Group>
      )}
    </Stack>
  )
}
