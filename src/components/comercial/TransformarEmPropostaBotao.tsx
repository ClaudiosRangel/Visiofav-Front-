'use client'
/**
 * Orçamento em rascunho → proposta direta.
 *
 * O orçamento não converte em pedido: ele vira uma proposta (Pedido/Proposta interna, "direta") e o pedido é
 * efetivado lá, no Comercial. Aqui o usuário escolhe o responsável (representante ou vendedor), que pode ser
 * alterado depois na proposta. Se o orçamento já está ligado a uma proposta, o botão leva até ela.
 */
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Group, Modal, Select, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconFileArrowRight, IconInfoCircle, IconExternalLink } from '@tabler/icons-react'
import { api } from '@/lib/api'

interface Props {
  orcamentoId: string
  status: string
  onFeito?: () => void | Promise<void>
}

interface Opcao { value: string; label: string }

export default function TransformarEmPropostaBotao({ orcamentoId, status, onFeito }: Props) {
  const router = useRouter()
  const [proposta, setProposta] = useState<{ id: string; numero: number } | null | undefined>(undefined)
  const [aberto, setAberto] = useState(false)
  const [representantes, setRepresentantes] = useState<Opcao[]>([])
  const [vendedores, setVendedores] = useState<Opcao[]>([])
  const [escolha, setEscolha] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const carregar = useCallback(() => {
    api.get(`/orcamento-grafico/comercial/orcamentos/${orcamentoId}/proposta`)
      .then((r) => setProposta(r.data?.proposta ?? null))
      .catch(() => setProposta(null))
  }, [orcamentoId])

  useEffect(() => { carregar() }, [carregar, status])

  useEffect(() => {
    if (!aberto) return
    api.get('/orcamento-grafico/pedidos-proposta/opcoes-origem')
      .then(({ data }) => {
        setRepresentantes((data?.representantes ?? []).map((r: { id: string; nome: string }) => ({ value: `rep:${r.id}`, label: r.nome })))
        setVendedores((data?.vendedores ?? []).map((v: { id: string; nome: string }) => ({ value: `ven:${v.id}`, label: v.nome })))
      })
      .catch(() => { setRepresentantes([]); setVendedores([]) })
  }, [aberto])

  async function transformar() {
    setEnviando(true)
    try {
      const body: Record<string, string> = {}
      if (escolha?.startsWith('rep:')) body.representanteId = escolha.slice(4)
      if (escolha?.startsWith('ven:')) body.vendedorId = escolha.slice(4)
      const { data } = await api.post(`/orcamento-grafico/comercial/orcamentos/${orcamentoId}/transformar-em-proposta`, body)
      notifications.show({ color: 'green', title: 'Proposta criada', message: `Pedido/Proposta nº ${data?.numero ?? ''} criado a partir deste orçamento.` })
      setAberto(false)
      await onFeito?.()
      if (data?.pedidoPropostaId) router.push(`/orcamento-grafico/pedidos/${data.pedidoPropostaId}`)
    } catch (e) {
      const m = (e as { response?: { data?: { message?: string } } }).response?.data?.message
      notifications.show({ color: 'red', title: 'Não foi possível', message: m || 'Falha ao transformar o orçamento em proposta.' })
    } finally {
      setEnviando(false)
    }
  }

  if (proposta === undefined) return null

  if (proposta) {
    return (
      <Button variant="light" color="teal" leftSection={<IconExternalLink size={16} />} onClick={() => router.push(`/orcamento-grafico/pedidos/${proposta.id}`)}>
        Proposta nº {proposta.numero}
      </Button>
    )
  }
  if (status !== 'RASCUNHO') return null

  const dados = [
    ...(representantes.length ? [{ group: 'Representantes', items: representantes }] : []),
    ...(vendedores.length ? [{ group: 'Vendedores', items: vendedores }] : []),
  ]

  return (
    <>
      <Button color="teal" leftSection={<IconFileArrowRight size={16} />} onClick={() => { setEscolha(null); setAberto(true) }}>
        Transformar em proposta
      </Button>
      <Modal opened={aberto} onClose={() => setAberto(false)} title="Transformar em proposta" centered>
        <Stack gap="md">
          <Alert variant="light" color="blue" icon={<IconInfoCircle size={16} />}>
            O orçamento vira uma proposta direta em Pedidos/Propostas. O pedido é efetivado lá, depois do aceite do cliente.
          </Alert>
          <Select
            label="Responsável pela proposta"
            description="Representante ou vendedor. Pode ser alterado depois. O percentual de comissão não muda por aqui."
            placeholder="Selecione (opcional)"
            searchable
            clearable
            nothingFoundMessage="Nenhum encontrado"
            data={dados}
            value={escolha}
            onChange={setEscolha}
          />
          <Text size="xs" c="dimmed">Sem responsável, a proposta fica como venda interna.</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setAberto(false)}>Cancelar</Button>
            <Button color="teal" loading={enviando} onClick={() => void transformar()}>Transformar</Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
