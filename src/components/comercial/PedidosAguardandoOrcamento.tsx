'use client'
/**
 * Fluxo "Orçamento primeiro": pedidos que chegaram ao Orçamento (junto com o Pedido/Proposta) e ainda
 * não viraram orçamento, por exemplo quando o tipo de embalagem não foi reconhecido. "Iniciar orçamento"
 * cria o orçamento em "A orçar"; se o tipo não casar, pede para escolher. Some quando não há pendências.
 */
import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Group, Modal, Paper, Select, Stack, Table, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconInbox, IconPlayerPlay } from '@tabler/icons-react'
import { api } from '@/lib/api'

interface Pedido {
  id: string
  numero: number
  clienteNome: string | null
  produtoNome: string | null
  tipoEmbalagem: string | null
  quantidade: number | null
  origem: string
  criadoEm: string
  quemEnviaProposta?: 'REPRESENTANTE' | 'EMPRESA' | null
}
interface Tipo { id: string; descricao: string }

const ORIGEM: Record<string, string> = { REPRESENTANTE: 'Representante', VENDEDOR: 'Vendedor', INTERNA: 'Interna' }

export default function PedidosAguardandoOrcamento({ onCriado }: { onCriado: () => void }) {
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [tipos, setTipos] = useState<Tipo[]>([])
  const [iniciando, setIniciando] = useState<string | null>(null)
  const [alvoTipo, setAlvoTipo] = useState<Pedido | null>(null)
  const [tipoSel, setTipoSel] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get<{ data: Pedido[] }>('/orcamento-grafico/comercial/pedidos-a-orcar')
      setPedidos(data?.data ?? [])
    } catch {
      setPedidos([])
    }
  }, [])

  useEffect(() => { void carregar() }, [carregar])

  async function carregarTipos() {
    if (tipos.length > 0) return
    try {
      const { data } = await api.get('/orcamento-grafico/tipos-embalagem', { params: { limit: 100 } })
      setTipos((data?.data ?? []).map((t: Tipo) => ({ id: t.id, descricao: t.descricao })))
    } catch { /* o seletor fica vazio; a mensagem do servidor orienta */ }
  }

  async function iniciar(p: Pedido, tipoEmbalagemIdOverride?: string) {
    setIniciando(p.id)
    try {
      const { data } = await api.post(`/orcamento-grafico/comercial/pedidos/${p.id}/iniciar-orcamento`, { tipoEmbalagemIdOverride })
      notifications.show({ color: 'green', message: `Orçamento ${data?.numero ?? ''} criado e disponível em "A orçar".` })
      setAlvoTipo(null)
      setTipoSel(null)
      await carregar()
      onCriado()
    } catch (e) {
      const d = (e as { response?: { data?: { code?: string; message?: string; error?: string } } }).response?.data
      if (d?.code === 'TIPO_EMBALAGEM_NAO_RESOLVIDO') {
        await carregarTipos()
        setAlvoTipo(p)
      } else {
        notifications.show({ color: 'red', title: 'Iniciar orçamento', message: d?.message || d?.error || 'Não foi possível iniciar o orçamento.' })
      }
    } finally {
      setIniciando(null)
    }
  }

  if (pedidos.length === 0) return null

  return (
    <Paper withBorder p="md">
      <Group justify="space-between" mb="xs">
        <Group gap="xs">
          <IconInbox size={18} />
          <Text fw={700}>Pedidos recebidos aguardando orçamento</Text>
          <Badge color="orange" variant="light">{pedidos.length}</Badge>
        </Group>
        <Text size="xs" c="dimmed">Chegaram pelo fluxo (Orçamento primeiro). Inicie para entrar em &quot;A orçar&quot;.</Text>
      </Group>
      <Table striped highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Pedido</Table.Th>
            <Table.Th>Cliente</Table.Th>
            <Table.Th>Produto / embalagem</Table.Th>
            <Table.Th ta="right">Quantidade</Table.Th>
            <Table.Th>Origem</Table.Th>
            <Table.Th>Envio ao cliente</Table.Th>
            <Table.Th>Recebido</Table.Th>
            <Table.Th>Ações</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {pedidos.map((p) => (
            <Table.Tr key={p.id}>
              <Table.Td fw={600}>{p.numero}</Table.Td>
              <Table.Td>{p.clienteNome || '—'}</Table.Td>
              <Table.Td>{p.produtoNome || p.tipoEmbalagem || '—'}</Table.Td>
              <Table.Td ta="right">{p.quantidade?.toLocaleString('pt-BR') ?? '—'}</Table.Td>
              <Table.Td>{ORIGEM[p.origem] ?? p.origem}</Table.Td>
              <Table.Td>
                {p.quemEnviaProposta === 'REPRESENTANTE'
                  ? <Badge color="grape" variant="light">Representante envia</Badge>
                  : p.quemEnviaProposta === 'EMPRESA'
                    ? <Badge color="teal" variant="light">Orçamento envia</Badge>
                    : <Text size="xs" c="dimmed">—</Text>}
              </Table.Td>
              <Table.Td>{new Date(p.criadoEm).toLocaleDateString('pt-BR')}</Table.Td>
              <Table.Td>
                <Group gap={6} wrap="nowrap">
                  <Button size="compact-sm" color="indigo" leftSection={<IconPlayerPlay size={15} />}
                    loading={iniciando === p.id} onClick={() => void iniciar(p)}>
                    Iniciar orçamento
                  </Button>
                  <Button size="compact-sm" variant="subtle" component="a" href={`/orcamento-grafico/pedidos/${p.id}`}>
                    Ver pedido
                  </Button>
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>

      <Modal opened={!!alvoTipo} onClose={() => { setAlvoTipo(null); setTipoSel(null) }} title="Selecione o Tipo de Embalagem" centered>
        <Stack>
          <Text size="sm" c="dimmed">
            Não foi possível identificar o tipo de embalagem{alvoTipo?.tipoEmbalagem ? ` "${alvoTipo.tipoEmbalagem}"` : ''}. Escolha um tipo cadastrado para gerar o orçamento.
          </Text>
          <Select label="Tipo de Embalagem" placeholder="Selecione" searchable
            data={tipos.map((t) => ({ value: t.id, label: t.descricao }))} value={tipoSel} onChange={setTipoSel} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => { setAlvoTipo(null); setTipoSel(null) }}>Cancelar</Button>
            <Button disabled={!tipoSel || !alvoTipo} loading={!!alvoTipo && iniciando === alvoTipo.id}
              onClick={() => alvoTipo && tipoSel && void iniciar(alvoTipo, tipoSel)}>
              Gerar orçamento
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Paper>
  )
}
