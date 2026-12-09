'use client'

/** Botão de conversas com o representante, no topo do Comercial (ERP). */
import { api } from '@/lib/api'
import BotaoConversas from './BotaoConversas'
import { chatApiDe, type ResumoChat } from './chat-api'

export const apiConversaComercial = (solicitacaoId: string) =>
  chatApiDe(api, `/orcamento-grafico/mensagens-rep/solicitacao/${solicitacaoId}`)

export default function ConversasComercial() {
  return (
    <BotaoConversas
      meuTipo="COMERCIAL"
      buscarResumo={async () => (await api.get<ResumoChat>('/orcamento-grafico/mensagens-rep/resumo')).data}
      apiDaConversa={apiConversaComercial}
      linkDaConversa={(c) =>
        c.orcamentoGraficoId
          ? { href: `/orcamento-grafico/${c.orcamentoGraficoId}`, rotulo: `Abrir orçamento${c.numeroOrcamento ? ` ${c.numeroOrcamento}` : ''}` }
          : c.pedidoPropostaId
            ? { href: `/orcamento-grafico/pedidos/${c.pedidoPropostaId}`, rotulo: 'Abrir pedido/proposta' }
            : null
      }
    />
  )
}
