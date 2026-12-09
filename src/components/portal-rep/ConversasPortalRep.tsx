'use client'

/** Conversas com o Comercial no Portal do Representante: botão flutuante e cartão por orçamento. */
import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Button, Card, Collapse, Group, Text } from '@mantine/core'
import { IconChevronDown, IconChevronUp, IconMessageCircle } from '@tabler/icons-react'
import BotaoConversas from '@/components/comercial/BotaoConversas'
import ChatRepresentante from '@/components/comercial/ChatRepresentante'
import { chatApiDe, type ResumoChat } from '@/components/comercial/chat-api'
import { portalRepApi } from '@/data/hooks/portal-rep-app/portal-rep-api'

export const apiConversaRep = (solicitacaoId: string) => chatApiDe(portalRepApi, `/acompanhamento/${solicitacaoId}/mensagens`)

const CHAVE_RESUMO = ['chat-rep-resumo', 'REPRESENTANTE']
const buscarResumo = async () => (await portalRepApi.get<ResumoChat>('/acompanhamento/mensagens/resumo')).data

export default function ConversasPortalRep() {
  return (
    <BotaoConversas
      meuTipo="REPRESENTANTE"
      flutuante
      buscarResumo={buscarResumo}
      apiDaConversa={apiConversaRep}
      linkDaConversa={(c) => ({ href: `/portal-rep/orcamentos/${c.solicitacaoId}`, rotulo: 'Abrir orçamento' })}
    />
  )
}

/** Cartão "Conversa com o Comercial" no detalhe do orçamento, com as não lidas. */
export function CartaoChatComercial({ solicitacaoId }: { solicitacaoId: string }) {
  const qc = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const resumo = useQuery({ queryKey: CHAVE_RESUMO, queryFn: buscarResumo, refetchInterval: 30_000 })
  const naoLidas = resumo.data?.conversas.find((c) => c.solicitacaoId === solicitacaoId)?.naoLidas ?? 0
  const api = useMemo(() => apiConversaRep(solicitacaoId), [solicitacaoId])
  const atualizar = () => { void qc.invalidateQueries({ queryKey: CHAVE_RESUMO }) }

  return (
    <Card padding="md" withBorder
      style={naoLidas > 0 && !aberto ? { borderColor: 'var(--mantine-color-red-5)', boxShadow: '0 0 0 3px var(--mantine-color-red-light)' } : undefined}>
      <style>{`@keyframes vizorChatPulsoBadge { 0%,100% { transform: scale(1) } 50% { transform: scale(1.12) } }`}</style>
      <Group justify="space-between" wrap="nowrap">
        <Group gap="xs" wrap="nowrap">
          <IconMessageCircle size={20} color="var(--mantine-color-blue-6)" />
          <Text fw={600}>Conversa com o Comercial</Text>
          {naoLidas > 0 && (
            <Badge color="red" variant="filled" style={{ animation: 'vizorChatPulsoBadge 1.6s infinite' }}>
              {naoLidas} nova{naoLidas > 1 ? 's' : ''}
            </Badge>
          )}
        </Group>
        <Button size="xs" variant={aberto ? 'subtle' : naoLidas > 0 ? 'filled' : 'light'} color={naoLidas > 0 && !aberto ? 'red' : undefined}
          rightSection={aberto ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />} onClick={() => setAberto((v) => !v)}>
          {aberto ? 'Recolher' : naoLidas > 0 ? 'Ler' : 'Abrir'}
        </Button>
      </Group>
      <Collapse in={aberto}>
        {aberto && <div style={{ marginTop: 12 }}><ChatRepresentante meuTipo="REPRESENTANTE" api={api} onAtualizou={atualizar} /></div>}
      </Collapse>
    </Card>
  )
}
