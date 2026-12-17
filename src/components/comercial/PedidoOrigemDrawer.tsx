'use client'
/**
 * Botão + gaveta do Orçamento para abrir o Pedido/Proposta de origem: solicitação completa
 * (somente leitura), imagens e envios do cliente, e a Ficha Master (rascunho) com a Sigla Acabado.
 * É daqui que o Orçamento começa a alimentar a Ficha Master. Sem pedido vinculado, não renderiza.
 */
import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Center, Drawer, Group, Loader, SimpleGrid, Stack, Tabs, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconClipboardText } from '@tabler/icons-react'
import { api } from '@/lib/api'
import EntregaPedidoBloco from './EntregaPedidoBloco'
import ExplicacaoArteBloco from './ExplicacaoArteBloco'
import FichaMasterPedidoPanel from './FichaMasterPedidoPanel'
import MateriaisPedidoPanel from './MateriaisPedidoPanel'
import { usePedidoFluxo } from './usePedidoFluxo'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Proposta = Record<string, any>

function sim(v: unknown) { return v ? 'Sim' : 'Não' }

function Dados({ p }: { p: Proposta }) {
  const itens: Array<[string, unknown]> = [
    ['Cliente', p.clienteNome], ['CNPJ', p.clienteCpfCnpj], ['Telefone', p.clienteTelefone],
    ['Mercado', p.mercado], ['UF / Cidade', [p.ufOrigem, p.cidade].filter(Boolean).join(' / ')],
    ['Entrega', p.tipoEntrega], ['Data de entrega', p.dataEntrega ? new Date(String(p.dataEntrega).slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR') : null],
    ['Fracionada (dias)', p.entregaFracionadaDias],
    ['Prazo de pagamento', p.prazoPagamento], ['Produto', p.produtoNome],
    ['Tipo de embalagem', p.tipoEmbalagem], ['Quantidade', p.quantidade], ['Tiragens', p.tiragensTexto],
    ['Cartão', p.cartao], ['Gramatura', p.gramatura], ['Medidas (C x L x A)', p.medidasTexto],
    ['Variações de arte', p.variacoesArte], ['Exportação', p.exportacao], ['Matriz', p.matriz],
    ['Qtd. por volume', p.quantidadePorVolume], ['Acondicionamento', p.acondicionamento],
    ['Validade', p.dataValidade], ['Nº compra do cliente', p.numeroCompraCliente], ['Alteração na impressão', p.alteracaoImpressao],
    ['FSC', sim(p.cartaoFsc)], ['Corte interno', sim(p.corteInternoVerso)],
    ['Passtime', sim(p.passtime)], ['Acabamento manual', sim(p.acabamentoManual)],
  ]
  const marcados = Array.isArray(p.acabamentosSelecionados) ? p.acabamentosSelecionados.filter((a: Proposta) => a?.marcado) : []
  return (
    <Stack gap="sm">
      <Group gap="xs">
        <Badge>Nº {p.numero}</Badge>
        <Badge variant="light" color="teal">{p.origem}</Badge>
        <Badge variant="light" color="grape">{p.tipoPedido}</Badge>
        {p.siglaAcabado && <Badge variant="light" color="indigo">Sigla {p.siglaAcabado}</Badge>}
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        {itens.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <Text size="xs" c="dimmed">{rotulo}</Text>
            <Text size="sm">{valor != null && valor !== '' ? String(valor) : '—'}</Text>
          </div>
        ))}
      </SimpleGrid>
      <EntregaPedidoBloco pedidoId={p.id} />
      <ExplicacaoArteBloco pedidoId={p.id} texto={p.explicacaoArte} />
      {marcados.length > 0 && (
        <div>
          <Text size="xs" c="dimmed">Acabamentos marcados</Text>
          {marcados.map((a: Proposta, i: number) => (
            <Text key={i} size="sm">• {a.nome}{a.detalhe ? ` — ${a.detalhe}` : ''}</Text>
          ))}
        </div>
      )}
      {p.acabamentos && <div><Text size="xs" c="dimmed">Acabamentos (texto)</Text><Text size="sm">{p.acabamentos}</Text></div>}
      {p.discriminacao && <div><Text size="xs" c="dimmed">Discriminação</Text><Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{p.discriminacao}</Text></div>}
      {p.observacoes && <div><Text size="xs" c="dimmed">Observações</Text><Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{p.observacoes}</Text></div>}
    </Stack>
  )
}

export default function PedidoOrigemDrawer({
  orcamentoId, aberto: abertoExterno, onFechar,
}: {
  orcamentoId: string
  /** Controle externo (ex.: item de menu). Com `aberto` definido, o botão próprio não aparece. */
  aberto?: boolean
  onFechar?: () => void
}) {
  const controlado = abertoExterno !== undefined
  const [abertoInterno, setAbertoInterno] = useState(false)
  const aberto = controlado ? abertoExterno : abertoInterno
  const setAberto = (v: boolean) => { if (controlado) { if (!v) onFechar?.() } else setAbertoInterno(v) }
  const [carregando, setCarregando] = useState(false)
  const [proposta, setProposta] = useState<Proposta | null>(null)
  const [buscado, setBuscado] = useState(false)
  const { bloqueado, recarregar } = usePedidoFluxo({ orcamentoId })

  const abrir = useCallback(async () => {
    setAberto(true)
    void recarregar()
    setCarregando(true)
    try {
      const { data } = await api.get(`/orcamento-grafico/pedidos-proposta/por-orcamento/${orcamentoId}`)
      setProposta(data?.proposta ?? null)
    } catch (e) {
      setProposta(null)
      notifications.show({ color: 'red', message: (e as { response?: { data?: { message?: string } } }).response?.data?.message || 'Não foi possível carregar a solicitação.' })
    } finally {
      setBuscado(true)
      setCarregando(false)
    }
  }, [orcamentoId, recarregar])

  // Aberto por fora (item de menu): carrega ao abrir.
  useEffect(() => {
    if (controlado && abertoExterno) void abrir()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controlado, abertoExterno])

  return (
    <>
      {!controlado && (
        <Button variant="outline" leftSection={<IconClipboardText size={16} />} onClick={abrir}>
          Solicitação e Ficha Master
        </Button>
      )}
      <Drawer opened={aberto} onClose={() => setAberto(false)} position="right" size="xl" title="Solicitação, materiais e Ficha Master">
        {carregando ? (
          <Center py="xl"><Loader /></Center>
        ) : !proposta ? (
          <Text c="dimmed">{buscado ? 'Este orçamento não tem um Pedido/Proposta de origem vinculado.' : ''}</Text>
        ) : (
          <Tabs defaultValue="solicitacao" keepMounted={false}>
            <Tabs.List mb="md">
              <Tabs.Tab value="solicitacao">Solicitação</Tabs.Tab>
              <Tabs.Tab value="materiais">Imagens e envios</Tabs.Tab>
              <Tabs.Tab value="ficha">Ficha Master</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="solicitacao"><Dados p={proposta} /></Tabs.Panel>
            <Tabs.Panel value="materiais"><MateriaisPedidoPanel pedidoId={proposta.id} /></Tabs.Panel>
            <Tabs.Panel value="ficha">
              <FichaMasterPedidoPanel pedidoId={proposta.id} setor="ORCAMENTO" somenteLeitura={bloqueado('ORCAMENTO')} />
            </Tabs.Panel>
          </Tabs>
        )}
      </Drawer>
    </>
  )
}
