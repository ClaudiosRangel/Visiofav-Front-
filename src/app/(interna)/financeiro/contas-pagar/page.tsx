'use client'

import { useState, useEffect } from 'react'
import {
  Button, Card, Group, Text, TextInput, NumberInput, Select, Table, Badge,
  ActionIcon, Tooltip, Modal, LoadingOverlay, Pagination, Checkbox,
} from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { IconPlus, IconRefresh, IconCash, IconX, IconArrowBackUp, IconChecks, IconPencil, IconSearch, IconFilterOff, IconTrash } from '@tabler/icons-react'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { notifications } from '@mantine/notifications'
import { modals } from '@mantine/modals'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { titulosApi } from '@/hooks/financeiro/useFinanceiroApi'
import { DocumentoFinanceiroForm } from '@/components/financeiro/DocumentoFinanceiroForm'
import { BaixaTituloModal, type TituloBaixa } from '@/components/financeiro/BaixaTituloModal'
import { BaixaLoteModal } from '@/components/financeiro/BaixaLoteModal'
import { EditarTituloModal } from '@/components/financeiro/EditarTituloModal'
import { HistoricoTituloModal } from '@/components/financeiro/HistoricoTituloModal'
import { AgruparTitulosModal } from '@/components/financeiro/AgruparTitulosModal'
import { IconHistory, IconStack2, IconLayersOff } from '@tabler/icons-react'

const FORMAS = [
  { value: 'DINHEIRO', label: 'Dinheiro' }, { value: 'BOLETO', label: 'Boleto' },
  { value: 'PIX', label: 'PIX' }, { value: 'CARTAO_CREDITO', label: 'Cartão Crédito' },
  { value: 'CHEQUE', label: 'Cheque' }, { value: 'TRANSFERENCIA', label: 'Transferência' },
  { value: 'DEBITO_AUTOMATICO', label: 'Débito Automático' },
]

const statusColors: Record<string, string> = { ABERTA: 'blue', PAGA: 'green', VENCIDA: 'red', SUBSTITUIDA: 'violet', CANCELADA: 'gray' }

const criarSchema = z.object({
  descricao: z.string().min(1, 'Obrigatório').max(300),
  valor: z.number().positive('Valor > 0'),
  dataVencimento: z.date({ required_error: 'Obrigatório' }),
  fornecedorId: z.string().optional(),
  formaPagamento: z.string().optional(),
})

type CriarValues = z.infer<typeof criarSchema>

export default function ContasPagarPage() {
  useModuloGuard('FINANCEIRO')
  useEffect(() => { document.title = 'Vizor - Financeiro - Contas a Pagar' }, [])
  const queryClient = useQueryClient()
  const [criarModal, setCriarModal] = useState(false)
  const [docFormOpen, setDocFormOpen] = useState(false)
  const [baixaTitulo, setBaixaTitulo] = useState<TituloBaixa | null>(null)
  const [statusFilter, setStatusFilter] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selecionados, setSelecionados] = useState<string[]>([])
  const [loteModal, setLoteModal] = useState(false)
  const [editar, setEditar] = useState<any | null>(null)
  const [historico, setHistorico] = useState<string | null>(null)
  const [agrupar, setAgrupar] = useState(false)
  // Filtros
  const [fDescricao, setFDescricao] = useState('')
  const [fFornecedor, setFFornecedor] = useState('')
  const [fNumeroDoc, setFNumeroDoc] = useState('')
  const [fVencIni, setFVencIni] = useState<Date | null>(null)
  const [fVencFim, setFVencFim] = useState<Date | null>(null)
  // Aplicados (só mudam ao clicar em Filtrar, evita requisição a cada tecla)
  const [filtros, setFiltros] = useState<Record<string, string>>({})
  const limit = 20

  function aplicarFiltros() {
    const f: Record<string, string> = {}
    if (fDescricao.trim()) f.descricao = fDescricao.trim()
    if (fFornecedor.trim()) f.fornecedorNome = fFornecedor.trim()
    if (fNumeroDoc.trim()) f.numeroDocumento = fNumeroDoc.trim()
    if (fVencIni) f.vencimentoInicio = fVencIni.toISOString()
    if (fVencFim) f.vencimentoFim = fVencFim.toISOString()
    setFiltros(f)
    setPage(1)
  }

  function limparFiltros() {
    setFDescricao(''); setFFornecedor(''); setFNumeroDoc(''); setFVencIni(null); setFVencFim(null)
    setFiltros({}); setPage(1)
  }

  const { data: response, isLoading, refetch } = useQuery<any>({
    queryKey: ['contas-pagar', { status: statusFilter, page, limit, ...filtros }],
    queryFn: async () => {
      const params: Record<string, unknown> = { page, limit, ...filtros }
      if (statusFilter) params.status = statusFilter
      const { data } = await api.get('/contas-pagar', { params })
      return data
    },
  })

  const { data: fornecedoresData } = useQuery<any>({
    queryKey: ['fornecedores-select'],
    queryFn: async () => { const { data } = await api.get('/fornecedores', { params: { limit: 100, status: 'true' } }); return data },
  })

  const criar = useMutation({
    mutationFn: async (body: any) => { const { data } = await api.post('/contas-pagar', body); return data },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['contas-pagar'] }); setCriarModal(false); notifications.show({ title: 'Sucesso', message: 'Conta criada', color: 'green' }) },
    onError: (err: any) => { notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha', color: 'red' }) },
  })

  const pagar = useMutation({
    mutationFn: async ({ id, ...body }: any) => { const { data } = await api.patch(`/contas-pagar/${id}/pagar`, body); return data },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['contas-pagar'] }); setBaixaTitulo(null); notifications.show({ title: 'Sucesso', message: 'Pagamento registrado', color: 'green' }) },
    onError: (err: any) => { notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha', color: 'red' }) },
  })

  const cancelar = useMutation({
    mutationFn: (id: string) => titulosApi.cancelarPagar(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['contas-pagar'] }); notifications.show({ color: 'green', message: 'Título cancelado' }) },
    onError: (e: any) => notifications.show({ color: 'red', message: e?.response?.data?.message || 'Falha' }),
  })
  const excluir = useMutation({
    mutationFn: async (id: string) => { await api.delete(`/contas-pagar/${id}`) },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['contas-pagar'] }); notifications.show({ color: 'green', message: 'Título excluído' }) },
    onError: (e: any) => notifications.show({ color: 'red', message: e?.response?.data?.message || 'Falha ao excluir' }),
  })
  const estornar = useMutation({
    mutationFn: (id: string) => titulosApi.estornarPagar(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['contas-pagar'] }); notifications.show({ color: 'green', message: 'Pagamento estornado' }) },
    onError: (e: any) => notifications.show({ color: 'red', message: e?.response?.data?.message || 'Falha' }),
  })
  const desagrupar = useMutation({
    mutationFn: async (id: string) => { await api.post(`/financeiro/controle/agrupamento/PAGAR/${id}/desfazer`, {}) },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['contas-pagar'] }); notifications.show({ color: 'green', message: 'Agrupamento desfeito' }) },
    onError: (e: any) => notifications.show({ color: 'red', message: e?.response?.data?.message || 'Falha' }),
  })
  const baixarLote = useMutation({
    mutationFn: (payload: any) => titulosApi.baixarLotePagar({ ids: selecionados, ...payload }),
    onSuccess: (r: any) => {
      queryClient.invalidateQueries({ queryKey: ['contas-pagar'] })
      setLoteModal(false); setSelecionados([])
      notifications.show({ color: 'green', message: `${r.sucesso.length} pago(s), ${r.ignorados.length} ignorado(s)` })
    },
    onError: (e: any) => notifications.show({ color: 'red', message: e?.response?.data?.message || 'Falha' }),
  })

  const criarForm = useForm<CriarValues>({ resolver: zodResolver(criarSchema) })

  const items = response?.data || []
  const total = response?.total || 0
  const totalPages = Math.ceil(total / limit)
  const fornecedorOptions = (fornecedoresData?.data || []).map((f: any) => ({ value: f.id, label: f.razaoSocial }))

  return (
    <div>
      <Text size="xs" c="dimmed" mb={4}>Início / Financeiro / Contas a Pagar</Text>
      <Text size="xl" fw={600} mb="lg">Contas a Pagar</Text>

      <Card pos="relative">
        <LoadingOverlay visible={isLoading} />
        <Group justify="space-between" mb="md">
          <Select placeholder="Status" data={[{ value: 'ABERTA', label: 'Aberta' }, { value: 'PAGA', label: 'Paga' }, { value: 'VENCIDA', label: 'Vencida' }]} value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1) }} clearable className="w-40" />
          <Group>
            {selecionados.length > 0 && (
              <Button color="green" leftSection={<IconChecks size={16} />} onClick={() => setLoteModal(true)}>Pagar {selecionados.length} selecionado(s)</Button>
            )}
            {selecionados.length > 1 && (
              <Button variant="light" leftSection={<IconStack2 size={16} />} onClick={() => setAgrupar(true)}>Agrupar em fatura</Button>
            )}
            <Button variant="default" leftSection={<IconRefresh size={16} />} onClick={() => refetch()}>Atualizar</Button>
            <Button leftSection={<IconPlus size={16} />} onClick={() => setDocFormOpen(true)}>Nova Conta</Button>
          </Group>
        </Group>

        {/* Barra de filtros */}
        <Group align="flex-end" mb="md" gap="sm">
          <TextInput
            label="Descrição"
            placeholder="Buscar por descrição"
            value={fDescricao}
            onChange={(e) => setFDescricao(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && aplicarFiltros()}
            className="w-52"
          />
          <TextInput
            label="Fornecedor"
            placeholder="Nome do fornecedor"
            value={fFornecedor}
            onChange={(e) => setFFornecedor(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && aplicarFiltros()}
            className="w-52"
          />
          <TextInput
            label="Nº Documento"
            placeholder="Número do documento"
            value={fNumeroDoc}
            onChange={(e) => setFNumeroDoc(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && aplicarFiltros()}
            className="w-44"
          />
          <DateInput label="Vencimento de" value={fVencIni} onChange={setFVencIni} clearable className="w-40" />
          <DateInput label="Vencimento até" value={fVencFim} onChange={setFVencFim} clearable className="w-40" />
          <Button leftSection={<IconSearch size={16} />} onClick={aplicarFiltros}>Filtrar</Button>
          <Button variant="subtle" leftSection={<IconFilterOff size={16} />} onClick={limparFiltros}>Limpar</Button>
        </Group>

        <DocumentoFinanceiroForm tipo="pagar" opened={docFormOpen} onClose={() => setDocFormOpen(false)} onSaved={() => queryClient.invalidateQueries({ queryKey: ['contas-pagar'] })} />

        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={40} />
              <Table.Th>Descrição</Table.Th>
              <Table.Th>Nº Doc.</Table.Th>
              <Table.Th>Fornecedor</Table.Th>
              <Table.Th>Valor</Table.Th>
              <Table.Th>Vencimento</Table.Th>
              <Table.Th>Pagamento</Table.Th>
              <Table.Th>Parcela</Table.Th>
              <Table.Th>Status</Table.Th>
              <Table.Th className="w-20">Ações</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((item: any) => {
              const aberto = item.status === 'ABERTA'
              const pago = item.status === 'PAGA'
              const cancelado = item.status === 'CANCELADA'
              return (
              <Table.Tr key={item.id}>
                <Table.Td>
                  {aberto && (
                    <Checkbox
                      checked={selecionados.includes(item.id)}
                      onChange={(e) => setSelecionados((s) => e.currentTarget.checked ? [...s, item.id] : s.filter((x) => x !== item.id))}
                    />
                  )}
                </Table.Td>
                <Table.Td>{item.descricao}</Table.Td>
                <Table.Td className="font-mono text-sm">{item.numeroDocumento || '—'}</Table.Td>
                <Table.Td>{item.fornecedor?.nomeFantasia || item.fornecedor?.razaoSocial || '—'}</Table.Td>
                <Table.Td>{Number(item.valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</Table.Td>
                <Table.Td>{new Date(item.dataVencimento).toLocaleDateString('pt-BR')}</Table.Td>
                <Table.Td>{item.dataPagamento ? new Date(item.dataPagamento).toLocaleDateString('pt-BR') : '—'}</Table.Td>
                <Table.Td>{item.totalParcelas > 1 ? `${item.parcela}/${item.totalParcelas}` : '—'}</Table.Td>
                <Table.Td><Badge color={cancelado ? 'gray' : (statusColors[item.statusCalculado] || 'gray')}>{cancelado ? 'CANCELADA' : item.statusCalculado}</Badge></Table.Td>
                <Table.Td>
                  <Group gap={4}>
                    <Tooltip label="Histórico">
                      <ActionIcon variant="subtle" color="gray" onClick={() => setHistorico(item.id)}>
                        <IconHistory size={18} />
                      </ActionIcon>
                    </Tooltip>
                    {aberto && item.origemLancamento === 'AGRUPAMENTO' && (
                      <Tooltip label="Desfazer agrupamento">
                        <ActionIcon variant="subtle" color="violet" onClick={() => modals.openConfirmModal({ title: 'Desfazer agrupamento', children: <Text size="sm">Os títulos originais voltam a ficar em aberto e esta fatura é cancelada.</Text>, labels: { confirm: 'Desfazer', cancel: 'Voltar' }, onConfirm: () => desagrupar.mutate(item.id) })}>
                          <IconLayersOff size={18} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                    {item.status === 'SUBSTITUIDA' ? null : !pago && !cancelado && (
                      <Tooltip label="Registrar pagamento">
                        <ActionIcon variant="subtle" color="green" onClick={() => setBaixaTitulo({ id: item.id, descricao: item.descricao, valor: Number(item.valor), dataVencimento: item.dataVencimento })}>
                          <IconCash size={18} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                    {pago && (
                      <Tooltip label="Estornar pagamento">
                        <ActionIcon variant="subtle" color="orange" onClick={() => modals.openConfirmModal({ title: 'Estornar', children: <Text size="sm">Estornar o pagamento deste título?</Text>, labels: { confirm: 'Estornar', cancel: 'Cancelar' }, confirmProps: { color: 'orange' }, onConfirm: () => estornar.mutate(item.id) })}>
                          <IconArrowBackUp size={18} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                    {aberto && (
                      <Tooltip label="Editar título">
                        <ActionIcon variant="subtle" color="blue" onClick={() => setEditar(item)}>
                          <IconPencil size={18} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                    {aberto && (
                      <Tooltip label="Cancelar título">
                        <ActionIcon variant="subtle" color="orange" onClick={() => modals.openConfirmModal({ title: 'Cancelar', children: <Text size="sm">Cancelar este título? Ele fica no histórico como CANCELADA.</Text>, labels: { confirm: 'Cancelar título', cancel: 'Voltar' }, confirmProps: { color: 'orange' }, onConfirm: () => cancelar.mutate(item.id) })}>
                          <IconX size={18} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                    {!pago && (
                      <Tooltip label="Excluir definitivamente">
                        <ActionIcon variant="subtle" color="red" onClick={() => modals.openConfirmModal({ title: 'Excluir título', children: <Text size="sm">Excluir este título permanentemente? Ele sai da relação e não poderá ser recuperado.</Text>, labels: { confirm: 'Excluir', cancel: 'Voltar' }, confirmProps: { color: 'red' }, onConfirm: () => excluir.mutate(item.id) })}>
                          <IconTrash size={18} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </Group>
                </Table.Td>
              </Table.Tr>
              )
            })}
            {!isLoading && items.length === 0 && <Table.Tr><Table.Td colSpan={10} className="text-center py-8 text-zinc-500">Nenhuma conta a pagar</Table.Td></Table.Tr>}
          </Table.Tbody>
        </Table>
        {totalPages > 1 && <Group justify="center" mt="md"><Pagination total={totalPages} value={page} onChange={setPage} /></Group>}
      </Card>

      {/* Modal Criar */}
      <Modal opened={criarModal} onClose={() => setCriarModal(false)} title="Nova Conta a Pagar" centered>
        <form onSubmit={criarForm.handleSubmit((data) => criar.mutate({ ...data, dataVencimento: data.dataVencimento.toISOString() }))}>
          <Controller name="descricao" control={criarForm.control} render={({ field }) => <TextInput label="Descrição *" error={criarForm.formState.errors.descricao?.message} mb="sm" {...field} />} />
          <Controller name="valor" control={criarForm.control} render={({ field }) => <NumberInput label="Valor *" prefix="R$ " decimalScale={2} error={criarForm.formState.errors.valor?.message} mb="sm" value={field.value} onChange={(v) => field.onChange(typeof v === 'number' ? v : 0)} />} />
          <Controller name="dataVencimento" control={criarForm.control} render={({ field }) => <DateInput label="Vencimento *" error={criarForm.formState.errors.dataVencimento?.message} mb="sm" value={field.value} onChange={field.onChange} />} />
          <Controller name="fornecedorId" control={criarForm.control} render={({ field }) => <Select label="Fornecedor" data={fornecedorOptions} searchable clearable mb="sm" value={field.value || null} onChange={(v) => field.onChange(v || undefined)} />} />
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setCriarModal(false)}>Cancelar</Button>
            <Button type="submit" loading={criar.isPending}>Salvar</Button>
          </Group>
        </form>
      </Modal>

      {/* Modal Baixa Profissional */}
      <BaixaTituloModal
        tipo="PAGAR"
        titulo={baixaTitulo}
        opened={!!baixaTitulo}
        onClose={() => setBaixaTitulo(null)}
        loading={pagar.isPending}
        onConfirm={(payload) => pagar.mutate({ id: baixaTitulo!.id, ...payload })}
      />

      {/* Modal Baixa em Lote */}
      <BaixaLoteModal
        tipo="PAGAR"
        opened={loteModal}
        onClose={() => setLoteModal(false)}
        loading={baixarLote.isPending}
        titulos={items.filter((i: any) => selecionados.includes(i.id)).map((i: any) => ({ id: i.id, descricao: i.descricao, valor: Number(i.valor), dataVencimento: i.dataVencimento }))}
        onConfirm={(payload) => baixarLote.mutate(payload)}
      />

      <HistoricoTituloModal tipo="PAGAR" tituloId={historico} onClose={() => setHistorico(null)} />
      <AgruparTitulosModal
        tipo="PAGAR"
        opened={agrupar}
        onClose={() => setAgrupar(false)}
        titulos={items.filter((i: any) => selecionados.includes(i.id)).map((i: any) => ({ id: i.id, descricao: i.descricao, valor: Number(i.valor), dataVencimento: i.dataVencimento }))}
        onSaved={() => { setSelecionados([]); queryClient.invalidateQueries({ queryKey: ['contas-pagar'] }) }}
      />

      {/* Modal Editar título aberto (rico) */}
      <EditarTituloModal
        tipo="pagar"
        titulo={editar}
        opened={!!editar}
        onClose={() => setEditar(null)}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['contas-pagar'] })}
      />
    </div>
  )
}
