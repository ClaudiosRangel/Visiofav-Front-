'use client'

/**
 * Dados de programação da OP de um item de orçamento (entrega, prioridade, faca, situação do cartão...).
 * Substitui o que o PDF do Calcgraf trazia. Usado em Pedidos em Andamento (PCP) e na tela do orçamento:
 * os dois gravam o MESMO registro, e a emissão da OP lê dele.
 */
import { useCallback, useEffect, useState } from 'react'
import {
  ActionIcon, Alert, Badge, Button, Group, Loader, Modal, NumberInput, SegmentedControl, Select, SimpleGrid, Stack,
  Switch, Text, TextInput, Textarea,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconDatabaseSearch, IconPlus, IconTrash } from '@tabler/icons-react'
import { api } from '@/lib/api'

const BASE = '/pcp/dados-op'

interface Entrega { data: string; quantidade: number | '' }
interface Dados {
  prioridade: string
  dataEntrega: string | null
  entregas: Array<{ data: string; quantidade: number }>
  tipoOp: string | null
  facaSituacao: string
  numeroMatriz: string | null
  cartaoSituacao: string
  cartaoDescricao: string | null
  cartaoKgEstoque: number | null
  cartaoKgEncomendado: number | null
  cartaoOrigem: 'MANUAL' | 'WMS'
  excedentePerc: number | null
  opReserva: boolean
  tipoColagem: string | null
  pasta?: string | null
  observacoes: string | null
  obsImpressao?: string | null
  obsAcabamentos?: string | null
  obsMateriais?: string | null
}
interface Visao {
  item: { id: string; sequencia: number; descricao: string | null; quantidade: number; orcamentoNumero: number | null; clienteNome: string | null }
  dados: Dados
  salvo: boolean
  pendencias: string[]
  avisos: string[]
  sugestoes: {
    tipoOp: string | null; facaSituacao: string | null; numeroMatriz: string | null; cartaoDescricao: string | null; necessarioKg: number | null
    /** De onde veio cada dado pré-preenchido. */
    origens?: string[]
  }
  op: { id: string; numero: number; status: string } | null
}
interface Saldo {
  encontrado: boolean
  mensagem: string | null
  origem: 'WMS' | 'ERP' | 'NENHUM' | null
  fisicoKg: number | null
  reservadoKg: number | null
  disponivelKg: number | null
  necessarioKg: number | null
  produto: string | null
  sugestao: { situacao: string; kgEstoque: number | null; kgEncomendado: number | null } | null
}

const PRIORIDADES = [
  { value: 'BAIXA', label: 'Baixa' }, { value: 'NORMAL', label: 'Normal' },
  { value: 'ALTA', label: 'Alta' }, { value: 'URGENTE', label: 'Urgente' },
]
const TIPOS_OP = [
  { value: 'NOVO', label: 'Novo' }, { value: 'REPETICAO', label: 'Repetição' },
  { value: 'ALTERACAO', label: 'Alteração' }, { value: 'PILOTO', label: 'Piloto' },
]
const PASTAS = [
  { value: 'PADRAO', label: 'Padrão' }, { value: 'CONTRATUAL', label: 'Contratual' }, { value: 'AMOSTRA', label: 'Amostra' },
]
const FACAS = [
  { value: 'NAO_INFORMADA', label: 'Não informada' }, { value: 'NOVA', label: 'Faca nova' }, { value: 'EXISTENTE', label: 'Faca existente' },
]
const CARTAO = [
  { value: 'NAO_INFORMADO', label: 'Não informado' }, { value: 'EM_ESTOQUE', label: 'Em estoque' },
  { value: 'PARCIAL', label: 'Parte em estoque' }, { value: 'ENCOMENDADO', label: 'Encomendado' },
]

const msg = (e: any, padrao: string) => e?.response?.data?.message || padrao
const kg = (n: number | null) => (n == null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }))

export default function DadosOpModal({
  itemId, aberto, onClose, onMudou,
}: {
  itemId: string | null
  aberto: boolean
  onClose: () => void
  /** Chamado ao salvar ou gerar a OP, para a tela de origem recarregar. */
  onMudou?: () => void
}) {
  const [visao, setVisao] = useState<Visao | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [d, setD] = useState<Dados | null>(null)
  const [entregas, setEntregas] = useState<Entrega[]>([])
  const [salvando, setSalvando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [buscandoSaldo, setBuscandoSaldo] = useState(false)
  const [saldo, setSaldo] = useState<Saldo | null>(null)
  const [erros, setErros] = useState<string[]>([])

  const carregar = useCallback(async () => {
    if (!itemId) return
    setCarregando(true); setSaldo(null); setErros([])
    try {
      const { data } = await api.get<Visao>(`${BASE}/item/${itemId}`)
      setVisao(data)
      // Sem dados salvos, pré-preenche com o que o pedido/orçamento já sabe.
      const base = { ...data.dados }
      if (!data.salvo) {
        if (data.sugestoes.tipoOp) base.tipoOp = data.sugestoes.tipoOp
        if (data.sugestoes.facaSituacao) base.facaSituacao = data.sugestoes.facaSituacao
        if (data.sugestoes.numeroMatriz && base.facaSituacao === 'EXISTENTE') base.numeroMatriz = data.sugestoes.numeroMatriz
        if (data.sugestoes.cartaoDescricao) base.cartaoDescricao = data.sugestoes.cartaoDescricao
      }
      setD(base)
      setEntregas(base.entregas.map((e) => ({ data: e.data, quantidade: e.quantidade })))
    } catch (e) {
      notifications.show({ title: 'Dados da OP', message: msg(e, 'Falha ao carregar.'), color: 'red' })
      onClose()
    } finally { setCarregando(false) }
  }, [itemId, onClose])

  useEffect(() => { if (aberto) void carregar() }, [aberto, carregar])

  const set = <K extends keyof Dados>(k: K, v: Dados[K]) => setD((x) => (x ? { ...x, [k]: v } : x))

  function corpo() {
    if (!d) return null
    return {
      ...d,
      entregas: entregas
        .filter((e) => e.data && Number(e.quantidade) > 0)
        .map((e) => ({ data: e.data, quantidade: Number(e.quantidade) })),
    }
  }

  async function buscarSaldo() {
    if (!itemId) return
    setBuscandoSaldo(true)
    try {
      const { data } = await api.get<Saldo>(`${BASE}/item/${itemId}/saldo-cartao`)
      setSaldo(data)
      if (data.encontrado && data.sugestao && d) {
        setD({
          ...d,
          cartaoSituacao: data.sugestao.situacao,
          cartaoKgEstoque: data.sugestao.kgEstoque,
          cartaoKgEncomendado: data.sugestao.kgEncomendado,
          cartaoOrigem: 'WMS',
        })
      }
    } catch (e) {
      notifications.show({ title: 'Saldo do cartão', message: msg(e, 'Falha ao consultar o saldo.'), color: 'red' })
    } finally { setBuscandoSaldo(false) }
  }

  async function salvar(): Promise<boolean> {
    const c = corpo()
    if (!c || !itemId) return false
    setSalvando(true); setErros([])
    try {
      await api.put(`${BASE}/item/${itemId}`, c)
      onMudou?.()
      return true
    } catch (e: any) {
      setErros(e?.response?.data?.erros ?? [msg(e, 'Falha ao salvar.')])
      return false
    } finally { setSalvando(false) }
  }

  async function gerar() {
    const c = corpo()
    if (!c || !itemId) return
    setGerando(true); setErros([])
    try {
      const { data } = await api.post(`${BASE}/item/${itemId}/gerar-op`, { dados: c })
      notifications.show({ title: 'OP gerada', message: `Ordem de Produção ${data?.op?.numero ?? ''} criada e enviada à Programação.`, color: 'green' })
      if (data?.avisos?.length) notifications.show({ title: 'Avisos', message: data.avisos.join('\n'), color: 'yellow' })
      onMudou?.()
      onClose()
    } catch (e: any) {
      setErros(e?.response?.data?.erros ?? [msg(e, 'Falha ao gerar a OP.')])
    } finally { setGerando(false) }
  }

  const jaTemOp = !!visao?.op
  const exigeKgEstoque = d?.cartaoSituacao === 'EM_ESTOQUE' || d?.cartaoSituacao === 'PARCIAL'
  const exigeKgEncomendado = d?.cartaoSituacao === 'ENCOMENDADO' || d?.cartaoSituacao === 'PARCIAL'

  return (
    <Modal opened={aberto} onClose={onClose} size="xl" centered
      title={visao ? `Dados da OP — item ${visao.item.sequencia}${visao.item.orcamentoNumero ? ` do orçamento ${visao.item.orcamentoNumero}` : ''}` : 'Dados da OP'}>
      {carregando || !d || !visao ? <Loader size="sm" /> : (
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            {visao.item.clienteNome ? `${visao.item.clienteNome} · ` : ''}{visao.item.descricao || 'Item'} · {visao.item.quantidade.toLocaleString('pt-BR')} un
          </Text>
          {jaTemOp && (
            <Alert color="blue">
              Este item já tem a OP {visao.op!.numero} ({visao.op!.status}). Ao gerar de novo, a OP é reemitida com estes dados.
            </Alert>
          )}
          {erros.length > 0 && <Alert color="red">{erros.map((x) => <div key={x}>{x}</div>)}</Alert>}
          {!visao.salvo && (visao.sugestoes.origens?.length ?? 0) > 0 && (
            <Alert color="teal" title="Preenchido com o que o pedido já tem">
              {visao.sugestoes.origens!.map((x) => <div key={x}>{x}</div>)}
              <div>Confira e clique em Salvar ou Gerar OP.</div>
            </Alert>
          )}

          <Text fw={600} size="sm">Entrega e prioridade</Text>
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <TextInput label="Data de entrega" type="date" withAsterisk value={d.dataEntrega ?? ''}
              onChange={(e) => set('dataEntrega', e.currentTarget.value || null)} />
            <Select label="Prioridade" allowDeselect={false} data={PRIORIDADES} value={d.prioridade} onChange={(v) => v && set('prioridade', v)} />
            <Select label="Tipo da OP" clearable data={TIPOS_OP} value={d.tipoOp} onChange={(v) => set('tipoOp', v)}
              description={visao.sugestoes.tipoOp ? 'Sugerido pelo pedido' : undefined} />
            <Select label="Pasta de impressão" clearable data={PASTAS} value={d.pasta ?? null} onChange={(v) => set('pasta', v)}
              description="Vazio: amostra para mostruário e padrão nos demais. Sai impresso na OP." />
          </SimpleGrid>
          <div>
            <Group justify="space-between" mb={4}>
              <Text size="sm" fw={500}>Entregas parciais (opcional)</Text>
              <Button size="compact-xs" variant="light" leftSection={<IconPlus size={12} />}
                onClick={() => setEntregas((a) => [...a, { data: '', quantidade: '' }])}>Adicionar</Button>
            </Group>
            {entregas.length === 0 && <Text size="xs" c="dimmed">Sem parciais: a OP terá uma entrega com o total na data acima.</Text>}
            <Stack gap={6}>
              {entregas.map((e, i) => (
                <Group key={i} gap="xs" wrap="nowrap" align="flex-end">
                  <TextInput type="date" label={i === 0 ? 'Data' : undefined} value={e.data}
                    onChange={(ev) => { const v = ev.currentTarget.value; setEntregas((a) => a.map((x, j) => (j === i ? { ...x, data: v } : x))) }} />
                  <NumberInput label={i === 0 ? 'Quantidade' : undefined} min={0} value={e.quantidade} thousandSeparator="."
                    decimalSeparator="," onChange={(v) => setEntregas((a) => a.map((x, j) => (j === i ? { ...x, quantidade: v === '' ? '' : Number(v) } : x)))} />
                  <ActionIcon color="red" variant="subtle" aria-label="Remover entrega" onClick={() => setEntregas((a) => a.filter((_, j) => j !== i))}>
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              ))}
            </Stack>
          </div>

          <Text fw={600} size="sm">Faca / matriz</Text>
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <Select label="Situação" allowDeselect={false} data={FACAS} value={d.facaSituacao} onChange={(v) => v && set('facaSituacao', v)} />
            {d.facaSituacao === 'EXISTENTE' && (
              <TextInput label="Nº da matriz" withAsterisk placeholder="Ex.: 2529B" value={d.numeroMatriz ?? ''}
                onChange={(e) => set('numeroMatriz', e.currentTarget.value)} />
            )}
          </SimpleGrid>

          <Text fw={600} size="sm">Cartão (estoque)</Text>
          <TextInput label="Cartão" value={d.cartaoDescricao ?? ''} onChange={(e) => set('cartaoDescricao', e.currentTarget.value)}
            description="Aparece na observação da OP (ex.: Nz Fibra Longa 183g)." />
          <Group justify="space-between" align="flex-end">
            <SegmentedControl value={d.cartaoSituacao} onChange={(v) => set('cartaoSituacao', v)} data={CARTAO} />
            <Button variant="light" leftSection={<IconDatabaseSearch size={16} />} loading={buscandoSaldo} onClick={buscarSaldo}>
              Buscar saldo do WMS
            </Button>
          </Group>
          {saldo && (
            saldo.encontrado ? (
              <Alert color="teal" title={`Saldo encontrado (${saldo.origem === 'WMS' ? 'WMS' : 'estoque ERP'})`}>
                {saldo.produto && <div>{saldo.produto}</div>}
                <div>Físico {kg(saldo.fisicoKg)} kg · reservado {kg(saldo.reservadoKg)} kg · disponível {kg(saldo.disponivelKg)} kg</div>
                <div>Necessário para esta OP: {kg(saldo.necessarioKg)} kg. Os campos abaixo foram preenchidos; confira antes de gerar.</div>
              </Alert>
            ) : (
              <Alert color="yellow" title="Saldo não encontrado">{saldo.mensagem}{saldo.necessarioKg ? ` Necessário: ${kg(saldo.necessarioKg)} kg.` : ''}</Alert>
            )
          )}
          {(exigeKgEstoque || exigeKgEncomendado) && (
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              {exigeKgEstoque && (
                <NumberInput label="Kg em estoque" withAsterisk min={0} decimalScale={2} decimalSeparator="," value={d.cartaoKgEstoque ?? ''}
                  onChange={(v) => { set('cartaoKgEstoque', v === '' ? null : Number(v)); set('cartaoOrigem', 'MANUAL') }} />
              )}
              {exigeKgEncomendado && (
                <NumberInput label="Kg encomendado" withAsterisk min={0} decimalScale={2} decimalSeparator="," value={d.cartaoKgEncomendado ?? ''}
                  onChange={(v) => { set('cartaoKgEncomendado', v === '' ? null : Number(v)); set('cartaoOrigem', 'MANUAL') }} />
              )}
            </SimpleGrid>
          )}
          {d.cartaoOrigem === 'WMS' && <Badge variant="light" color="teal" w="fit-content">Quantidades vindas do WMS</Badge>}
          {visao.sugestoes.necessarioKg != null && (
            <Text size="xs" c="dimmed">Necessário pelo cálculo: {kg(visao.sugestoes.necessarioKg)} kg.</Text>
          )}

          <Text fw={600} size="sm">Outros</Text>
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <NumberInput label="Excedente (%)" min={0} max={100} decimalScale={2} decimalSeparator="," value={d.excedentePerc ?? ''}
              onChange={(v) => set('excedentePerc', v === '' ? null : Number(v))} />
            <TextInput label="Tipo de colagem" placeholder="Ex.: Colagem Lateral" value={d.tipoColagem ?? ''}
              onChange={(e) => set('tipoColagem', e.currentTarget.value || null)} description="Só vale nas etapas de colagem." />
            <Switch mt={28} label="OP reserva" checked={d.opReserva} onChange={(e) => set('opReserva', e.currentTarget.checked)} />
          </SimpleGrid>
          <Textarea label="Observações para a produção" autosize minRows={2} maxLength={4000} value={d.observacoes ?? ''}
            onChange={(e) => set('observacoes', e.currentTarget.value || null)} />

          <Text fw={600} size="sm">Observações da folha da OP</Text>
          <Text size="xs" c="dimmed" mt={-10}>
            Saem impressas na OP logo abaixo de cada bloco. {jaTemOp ? 'Com a OP já gerada, basta salvar: a próxima impressão da OP já traz o texto novo.' : ''}
          </Text>
          <Textarea label="Obs. da impressão" autosize minRows={2} maxLength={2000} value={d.obsImpressao ?? ''}
            placeholder="Ex.: conferir registro de cor com a prova aprovada"
            onChange={(e) => set('obsImpressao', e.currentTarget.value || null)} />
          <Textarea label="Obs. dos acabamentos" autosize minRows={2} maxLength={2000} value={d.obsAcabamentos ?? ''}
            placeholder="Ex.: acondicionamento em pallet"
            onChange={(e) => set('obsAcabamentos', e.currentTarget.value || null)} />
          <Textarea label="Obs. dos materiais" autosize minRows={2} maxLength={2000} value={d.obsMateriais ?? ''}
            placeholder="Ex.: usar sobra do lote anterior antes de abrir bobina nova"
            onChange={(e) => set('obsMateriais', e.currentTarget.value || null)} />

          {visao.avisos.length > 0 && visao.salvo && (
            <Alert color="yellow">{visao.avisos.map((x) => <div key={x}>{x}</div>)}</Alert>
          )}

          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>Fechar</Button>
            <Button variant="light" loading={salvando} onClick={async () => { if (await salvar()) { notifications.show({ message: 'Dados da OP salvos.', color: 'green' }); await carregar() } }}>
              Salvar
            </Button>
            <Button color="indigo" loading={gerando} onClick={gerar}>{jaTemOp ? 'Reemitir OP' : 'Gerar OP'}</Button>
          </Group>
        </Stack>
      )}
    </Modal>
  )
}
