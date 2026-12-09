'use client'

/**
 * Botão animado "Conversas" (representante x Comercial) com o número de mensagens não lidas.
 * Abre uma gaveta com as conversas recentes; clicar numa conversa abre o chat ali mesmo.
 * Usado no topo do Comercial (ERP) e no Portal do Representante.
 */
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ActionIcon, Anchor, Badge, Box, Drawer, Group, Loader, Paper, ScrollArea, Stack, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { IconArrowLeft, IconExternalLink, IconMessageCircle } from '@tabler/icons-react'
import ChatRepresentante from './ChatRepresentante'
import type { AutorTipo, ChatApi, ConversaResumo, ResumoChat } from './chat-api'

const CSS = `
@keyframes vizorChatPulso { 0% { box-shadow: 0 0 0 0 rgba(250,82,82,.55) } 70% { box-shadow: 0 0 0 12px rgba(250,82,82,0) } 100% { box-shadow: 0 0 0 0 rgba(250,82,82,0) } }
@keyframes vizorChatBalanco { 0%,100% { transform: rotate(0) } 20% { transform: rotate(-14deg) } 40% { transform: rotate(12deg) } 60% { transform: rotate(-8deg) } 80% { transform: rotate(5deg) } }
@keyframes vizorChatBrilho { 0% { background-position: 0% 50% } 100% { background-position: 200% 50% } }
.vizor-chat-btn { position: relative; display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border-radius: 999px; font-weight: 600; font-size: 13px; color: #fff; cursor: pointer; border: 0;
  background: linear-gradient(90deg, #228be6, #7950f2, #228be6); background-size: 200% 100%; transition: transform 150ms, filter 150ms; }
.vizor-chat-btn:hover { transform: translateY(-1px); filter: brightness(1.08) }
.vizor-chat-btn.tem-novas { animation: vizorChatPulso 1.8s infinite, vizorChatBrilho 3s linear infinite }
.vizor-chat-btn .vizor-chat-icone.balanca { animation: vizorChatBalanco 900ms ease-in-out }
.vizor-chat-badge { position: absolute; top: -6px; right: -6px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 999px; background: #fa5252; color: #fff; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center; border: 2px solid var(--mantine-color-body) }
.vizor-chat-flutuante { position: fixed; top: 14px; right: 16px; z-index: 300 }
`

function quando(iso: string) {
  const d = new Date(iso)
  const diffMin = Math.round((Date.now() - d.getTime()) / 60000)
  if (diffMin < 1) return 'agora'
  if (diffMin < 60) return `${diffMin} min`
  if (diffMin < 24 * 60) return `${Math.round(diffMin / 60)} h`
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

export default function BotaoConversas({
  meuTipo, buscarResumo, apiDaConversa, linkDaConversa, flutuante = false, rotulo = 'Conversas',
}: {
  meuTipo: AutorTipo
  buscarResumo: () => Promise<ResumoChat>
  apiDaConversa: (solicitacaoId: string) => ChatApi
  linkDaConversa?: (c: ConversaResumo) => { href: string; rotulo: string } | null
  flutuante?: boolean
  rotulo?: string
}) {
  const qc = useQueryClient()
  const chave = ['chat-rep-resumo', meuTipo]
  const [aberto, setAberto] = useState(false)
  const [conversa, setConversa] = useState<ConversaResumo | null>(null)
  const [balanca, setBalanca] = useState(false)
  const anterior = useRef<number | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: chave,
    queryFn: buscarResumo,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  })
  const total = data?.totalNaoLidas ?? 0
  const semPermissao = (error as any)?.response?.status === 403

  // Balança o ícone quando chega mensagem nova.
  useEffect(() => {
    const subiu = anterior.current != null && total > anterior.current
    anterior.current = total
    if (!subiu) return
    setBalanca(true)
    const t = setTimeout(() => setBalanca(false), 950)
    return () => clearTimeout(t)
  }, [total])

  const atualizar = () => { void qc.invalidateQueries({ queryKey: chave }) }
  const conversas = data?.conversas ?? []

  if (semPermissao) return null

  return (
    <>
      <style>{CSS}</style>
      <Box className={flutuante ? 'vizor-chat-flutuante' : undefined}>
        <Tooltip label={total > 0 ? `${total} mensagem(ns) não lida(s)` : 'Conversas com o ' + (meuTipo === 'COMERCIAL' ? 'representante' : 'Comercial')} withArrow>
          <button type="button" className={`vizor-chat-btn${total > 0 ? ' tem-novas' : ''}`} onClick={() => { setConversa(null); setAberto(true) }} aria-label="Abrir conversas">
            <IconMessageCircle size={18} className={`vizor-chat-icone${balanca ? ' balanca' : ''}`} />
            <span className="hidden sm:inline">{rotulo}</span>
            {total > 0 && <span className="vizor-chat-badge">{total > 99 ? '99+' : total}</span>}
          </button>
        </Tooltip>
      </Box>

      <Drawer
        opened={aberto}
        onClose={() => { setAberto(false); setConversa(null); atualizar() }}
        position="right"
        size="md"
        title={
          conversa ? (
            <Group gap="xs" wrap="nowrap">
              <ActionIcon variant="subtle" onClick={() => { setConversa(null); atualizar() }} aria-label="Voltar"><IconArrowLeft size={18} /></ActionIcon>
              <div style={{ minWidth: 0 }}>
                <Text fw={700} truncate="end">{conversa.clienteNome || 'Cliente'}</Text>
                <Text size="xs" c="dimmed" truncate="end">
                  {conversa.numeroOrcamento ? `Orçamento ${conversa.numeroOrcamento} · ` : ''}{conversa.descricao || ''}
                </Text>
              </div>
            </Group>
          ) : (
            <Group gap="xs"><IconMessageCircle size={20} /><Text fw={700}>Conversas</Text>{total > 0 && <Badge color="red" variant="filled" size="sm">{total} nova(s)</Badge>}</Group>
          )
        }
      >
        {conversa ? (
          <Stack gap="sm">
            {linkDaConversa?.(conversa) && (() => {
              const l = linkDaConversa(conversa)!
              return (
                <Anchor component={Link} href={l.href} size="sm" onClick={() => setAberto(false)}>
                  <Group gap={4}><IconExternalLink size={14} />{l.rotulo}</Group>
                </Anchor>
              )
            })()}
            <ChatRepresentante key={conversa.solicitacaoId} meuTipo={meuTipo} api={apiDaConversa(conversa.solicitacaoId)} altura={420} onAtualizou={atualizar} />
          </Stack>
        ) : isLoading ? (
          <Loader size="sm" />
        ) : conversas.length === 0 ? (
          <Stack align="center" py="xl" gap={4}>
            <IconMessageCircle size={36} color="var(--mantine-color-dimmed)" />
            <Text c="dimmed" size="sm">Nenhuma conversa ainda.</Text>
          </Stack>
        ) : (
          <ScrollArea h="calc(100vh - 110px)" type="auto">
            <Stack gap={6}>
              {conversas.map((c) => (
                <UnstyledButton key={c.solicitacaoId} onClick={() => setConversa(c)}>
                  <Paper withBorder p="sm" radius="md"
                    style={{
                      borderLeft: c.naoLidas > 0 ? '4px solid var(--mantine-color-red-6)' : undefined,
                      background: c.naoLidas > 0 ? 'var(--mantine-color-red-light)' : undefined,
                      transition: 'transform 120ms',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateX(-2px)' }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'none' }}>
                    <Group justify="space-between" wrap="nowrap" align="flex-start">
                      <div style={{ minWidth: 0 }}>
                        <Text fw={c.naoLidas > 0 ? 700 : 600} size="sm" truncate="end">{c.clienteNome || 'Cliente'}</Text>
                        <Text size="xs" c="dimmed" truncate="end">
                          {c.numeroOrcamento ? `Orçamento ${c.numeroOrcamento} · ` : ''}{c.descricao || ''}
                        </Text>
                        <Text size="xs" mt={2} lineClamp={2} fw={c.naoLidas > 0 ? 600 : 400}>
                          {c.ultimaAutorTipo === meuTipo ? 'Você: ' : ''}{c.ultimaMensagem}
                        </Text>
                      </div>
                      <Stack gap={4} align="flex-end">
                        <Text size="10px" c="dimmed">{quando(c.ultimaEm)}</Text>
                        {c.naoLidas > 0 && <Badge color="red" variant="filled" size="sm" circle={c.naoLidas < 10}>{c.naoLidas}</Badge>}
                      </Stack>
                    </Group>
                  </Paper>
                </UnstyledButton>
              ))}
            </Stack>
          </ScrollArea>
        )}
      </Drawer>
    </>
  )
}
