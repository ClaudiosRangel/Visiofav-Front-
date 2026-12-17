'use client'

/**
 * Cartão "Conversa com o representante" para o orçamento e o pedido/proposta (ERP).
 * Mostra o número de mensagens não lidas e abre o chat. Some quando o documento
 * não veio do Portal do Representante.
 */
import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ActionIcon, Badge, Button, Collapse, Group, Indicator, Modal, Paper, Text, Tooltip } from '@mantine/core'
import { IconChevronDown, IconChevronUp, IconMessageCircle } from '@tabler/icons-react'
import { api } from '@/lib/api'
import ChatRepresentante from './ChatRepresentante'
import { apiConversaComercial } from './ConversasComercial'

/**
 * Botão compacto (barra de ações do orçamento) com o contador de não lidas; abre o chat numa janela.
 * Não aparece quando o orçamento não veio do Portal do Representante.
 */
export function BotaoChatDocumento({ origem, soIcone = false }: { origem: { tipo: 'orcamento' | 'pedido'; id: string }; soIcone?: boolean }) {
  const qc = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const url = origem.tipo === 'orcamento'
    ? `/orcamento-grafico/mensagens-rep/orcamento/${origem.id}`
    : `/orcamento-grafico/mensagens-rep/pedido/${origem.id}/nao-lidas`
  const info = useQuery({
    queryKey: ['chat-rep-doc', origem.tipo, origem.id],
    queryFn: async () => (await api.get<{ solicitacaoId: string | null; naoLidas: number }>(url)).data,
    refetchInterval: 30_000,
    retry: false,
  })
  const solicitacaoId = info.data?.solicitacaoId ?? null
  const naoLidas = info.data?.naoLidas ?? 0
  const chatApi = useMemo(() => (solicitacaoId ? apiConversaComercial(solicitacaoId) : null), [solicitacaoId])
  if (!solicitacaoId || !chatApi) return null

  const atualizar = () => {
    void qc.invalidateQueries({ queryKey: ['chat-rep-doc', origem.tipo, origem.id] })
    void qc.invalidateQueries({ queryKey: ['chat-rep-resumo', 'COMERCIAL'] })
  }

  return (
    <>
      <style>{`@keyframes vizorChatPulsoBadge { 0%,100% { transform: scale(1) } 50% { transform: scale(1.12) } }`}</style>
      <Indicator label={naoLidas > 99 ? '99+' : naoLidas} size={18} color="red" disabled={naoLidas === 0} offset={4}
        styles={{ indicator: { animation: naoLidas > 0 ? 'vizorChatPulsoBadge 1.6s infinite' : undefined, fontWeight: 700 } }}>
        {soIcone ? (
          <Tooltip label={naoLidas > 0 ? 'Mensagens novas do representante' : 'Conversa com o representante'}>
            <ActionIcon variant={naoLidas > 0 ? 'filled' : 'light'} color={naoLidas > 0 ? 'red' : 'blue'} size="lg"
              aria-label="Conversa com o representante" onClick={() => setAberto(true)}>
              <IconMessageCircle size={18} />
            </ActionIcon>
          </Tooltip>
        ) : (
          <Button variant={naoLidas > 0 ? 'filled' : 'light'} color={naoLidas > 0 ? 'red' : 'blue'}
            leftSection={<IconMessageCircle size={16} />} onClick={() => setAberto(true)}>
            Representante
          </Button>
        )}
      </Indicator>
      <Modal opened={aberto} onClose={() => { setAberto(false); atualizar() }} size="lg" radius="md"
        title={<Group gap="xs"><IconMessageCircle size={20} /><Text fw={700}>Conversa com o representante</Text></Group>}>
        {aberto && <ChatRepresentante meuTipo="COMERCIAL" api={chatApi} altura={380} onAtualizou={atualizar} />}
      </Modal>
    </>
  )
}

export default function PainelChatRepresentante({
  origem, abertoInicial = false,
}: {
  origem: { tipo: 'orcamento' | 'pedido'; id: string }
  abertoInicial?: boolean
}) {
  const qc = useQueryClient()
  const [aberto, setAberto] = useState(abertoInicial)
  const url = origem.tipo === 'orcamento'
    ? `/orcamento-grafico/mensagens-rep/orcamento/${origem.id}`
    : `/orcamento-grafico/mensagens-rep/pedido/${origem.id}/nao-lidas`

  const info = useQuery({
    queryKey: ['chat-rep-doc', origem.tipo, origem.id],
    queryFn: async () => (await api.get<{ solicitacaoId: string | null; naoLidas: number }>(url)).data,
    refetchInterval: 30_000,
    retry: false,
  })
  const solicitacaoId = info.data?.solicitacaoId ?? null
  const naoLidas = info.data?.naoLidas ?? 0
  const chatApi = useMemo(() => (solicitacaoId ? apiConversaComercial(solicitacaoId) : null), [solicitacaoId])

  if (!solicitacaoId || !chatApi) return null

  const atualizar = () => {
    void qc.invalidateQueries({ queryKey: ['chat-rep-doc', origem.tipo, origem.id] })
    void qc.invalidateQueries({ queryKey: ['chat-rep-resumo', 'COMERCIAL'] })
  }

  return (
    <Paper p="md" withBorder radius="md"
      style={naoLidas > 0 && !aberto ? { borderColor: 'var(--mantine-color-red-5)', boxShadow: '0 0 0 3px var(--mantine-color-red-light)' } : undefined}>
      <Group justify="space-between" wrap="nowrap">
        <Group gap="xs" wrap="nowrap">
          <IconMessageCircle size={20} color="var(--mantine-color-blue-6)" />
          <Text fw={600}>Conversa com o representante</Text>
          {naoLidas > 0 && (
            <Badge color="red" variant="filled" style={{ animation: 'vizorChatPulsoBadge 1.6s infinite' }}>
              {naoLidas} nova{naoLidas > 1 ? 's' : ''}
            </Badge>
          )}
        </Group>
        <Button size="xs" variant={aberto ? 'subtle' : naoLidas > 0 ? 'filled' : 'light'} color={naoLidas > 0 && !aberto ? 'red' : undefined}
          rightSection={aberto ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
          onClick={() => setAberto((v) => !v)}>
          {aberto ? 'Recolher' : naoLidas > 0 ? 'Ler mensagens' : 'Abrir conversa'}
        </Button>
      </Group>
      <style>{`@keyframes vizorChatPulsoBadge { 0%,100% { transform: scale(1) } 50% { transform: scale(1.12) } }`}</style>
      <Collapse in={aberto}>
        {aberto && (
          <div style={{ marginTop: 12 }}>
            <ChatRepresentante meuTipo="COMERCIAL" api={chatApi} onAtualizou={atualizar} />
          </div>
        )}
      </Collapse>
    </Paper>
  )
}
