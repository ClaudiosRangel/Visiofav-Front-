'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Text,
  Group,
  Button,
  ActionIcon,
  Menu,
  Modal,
  TextInput,
  Textarea,
  Table,
  Checkbox,
  Pagination,
  Card,
  LoadingOverlay,
  Select,
  Stack,
  Paper,
  Badge,
  ScrollArea,
  CopyButton,
  Tooltip,
  TagsInput,
  NumberInput,
} from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { notifications } from '@mantine/notifications'
import {
  IconPlus,
  IconDotsVertical,
  IconFileTypePdf,
  IconFileCode,
  IconCopy,
  IconX,
  IconEdit,
  IconMail,
  IconSearch,
  IconHistory,
  IconCheck,
  IconRefresh,
  IconReceipt,
  IconBan,
  IconArrowBackUp,
} from '@tabler/icons-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useDebouncedValue } from '@mantine/hooks'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { StatusBadge } from '@/components/fiscal/StatusBadge'
import { ModalNotaAjusteIbsCbs } from '@/components/fiscal/ModalNotaAjusteIbsCbs'
import { useNfe, abrirDanfe, baixarXmlNfe } from '@/data/hooks/fiscal/useNfe'
import { api } from '@/lib/api'

interface NfeItem {
  id: string
  numero: number
  serie: number
  chaveAcesso: string | null
  destRazao: string | null
  destCpfCnpj: string | null
  valorTotal: number | string
  status: string
  dataEmissao: string
  dataAutorizacao: string | null
  protocolo: string | null
  ambiente: number
  codigoRejeicao: number | null
  motivoRejeicao: string | null
  vendaEfetivada: { pedidoVendaId: string | null } | null
}

interface EmailUtil { id: string; nome: string; email: string }

const STATUS_COM_ARQUIVOS = ['AUTORIZADO', 'CANCELADO']

function fmtData(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function moeda(v: number | string | null | undefined) {
  const n = Number(v)
  return Number.isFinite(n) ? n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'
}

function mensagemErro(err: any, padrao: string) {
  const d = err?.response?.data
  const erros = Array.isArray(d?.erros) ? d.erros.map((e: any) => e.descricao || e.mensagem || e.message).filter(Boolean).join('\n') : ''
  return [d?.orientacao || d?.message || d?.mensagem || padrao, erros].filter(Boolean).join('\n')
}

function useEmailsUteis(enabled = true) {
  return useQuery<EmailUtil[]>({
    queryKey: ['fiscal', 'cte', 'emails-uteis'],
    queryFn: async () => { const { data } = await api.get('/fiscal/cte/emails-uteis', { params: { status: true } }); return data },
    staleTime: 1000 * 60 * 5,
    enabled,
  })
}

// =============================================================================
// Menu de ações individuais (⋮)
// =============================================================================

function AcoesMenu({ item, onAjuste }: { item: NfeItem; onAjuste: (id: string) => void }) {
  const qc = useQueryClient()
  const { useCancelar, useCartaCorrecao, useRetransmitir } = useNfe()
  const cancelarMutation = useCancelar()
  const cceMutation = useCartaCorrecao()
  const retransmitirMutation = useRetransmitir()

  const [cancelarAberto, setCancelarAberto] = useState(false)
  const [justificativa, setJustificativa] = useState('')
  const [cceAberto, setCceAberto] = useState(false)
  const [textoCorrecao, setTextoCorrecao] = useState('')
  const [emailAberto, setEmailAberto] = useState(false)
  const [emails, setEmails] = useState<string[]>([])
  const { data: emailsUteis } = useEmailsUteis(emailAberto)
  const [eventosAberto, setEventosAberto] = useState(false)
  const [eventos, setEventos] = useState<any[]>([])
  const [eventosLoading, setEventosLoading] = useState(false)
  const [consulta, setConsulta] = useState<{ cStat: number; xMotivo: string; protocolo: string | null; dataRecebimento: string | null } | null>(null)

  const enviarEmail = useMutation({
    mutationFn: async (lista: string[]) => (await api.post(`/fiscal/nfe/${item.id}/enviar-email`, { emails: lista })).data,
  })
  const consultarSefaz = useMutation({
    mutationFn: async () => (await api.post(`/fiscal/nfe/${item.id}/consultar-sefaz`)).data,
  })

  const autorizada = item.status === 'AUTORIZADO'
  const rejeitada = item.status === 'REJEITADO'
  const comArquivos = STATUS_COM_ARQUIVOS.includes(item.status)
  const pedidoId = item.vendaEfetivada?.pedidoVendaId

  async function handleDanfe() {
    try { await abrirDanfe(item.id) } catch { notifications.show({ title: 'Erro', message: 'Não foi possível abrir a DANFE', color: 'red' }) }
  }

  async function handleXml() {
    try { await baixarXmlNfe(item.id, item.chaveAcesso) } catch { notifications.show({ title: 'Erro', message: 'XML ainda não disponível', color: 'red' }) }
  }

  async function handleVisualizarXml() {
    try {
      const { data } = await api.get(`/fiscal/nfe/${item.id}/xml`, { responseType: 'blob' })
      window.open(URL.createObjectURL(new Blob([data], { type: 'application/xml' })), '_blank')
    } catch {
      notifications.show({ title: 'Erro', message: 'XML ainda não disponível', color: 'red' })
    }
  }

  function handleCancelar() {
    if (justificativa.trim().length < 15) { notifications.show({ title: 'Erro', message: 'Justificativa com no mínimo 15 caracteres', color: 'red' }); return }
    cancelarMutation.mutate({ id: item.id, justificativa: justificativa.trim() }, {
      onSuccess: () => { notifications.show({ title: 'Sucesso', message: 'NF-e cancelada', color: 'green' }); setCancelarAberto(false) },
      onError: (err: any) => notifications.show({ title: 'Falha no cancelamento', message: mensagemErro(err, 'Erro ao cancelar NF-e'), color: 'red', autoClose: false }),
    })
  }

  function handleCce() {
    if (textoCorrecao.trim().length < 15) { notifications.show({ title: 'Erro', message: 'Texto com no mínimo 15 caracteres', color: 'red' }); return }
    cceMutation.mutate({ id: item.id, textoCorrecao: textoCorrecao.trim() }, {
      onSuccess: () => { notifications.show({ title: 'Sucesso', message: 'Carta de Correção registrada', color: 'green' }); setCceAberto(false) },
      onError: (err: any) => notifications.show({ title: 'Falha na Carta de Correção', message: mensagemErro(err, 'Erro ao enviar CC-e'), color: 'red', autoClose: false }),
    })
  }

  function handleEnviarEmail() {
    const lista = emails.map(e => e.trim()).filter(Boolean)
    if (lista.length === 0) { notifications.show({ title: 'Erro', message: 'Informe ao menos um e-mail', color: 'red' }); return }
    enviarEmail.mutate(lista, {
      onSuccess: () => { notifications.show({ title: 'Sucesso', message: 'E-mail enviado', color: 'green' }); setEmailAberto(false) },
      onError: (err: any) => notifications.show({ title: 'Erro', message: mensagemErro(err, 'Falha ao enviar e-mail'), color: 'red' }),
    })
  }

  function handleConsultar() {
    consultarSefaz.mutate(undefined, {
      onSuccess: (r) => setConsulta(r),
      onError: (err: any) => notifications.show({ title: 'Erro', message: mensagemErro(err, 'Falha ao consultar a SEFAZ'), color: 'red' }),
    })
  }

  function handleRetransmitir() {
    retransmitirMutation.mutate({ id: item.id }, {
      onSuccess: (data: any) => {
        notifications.show({
          title: 'NF-e reprocessada',
          message: data?.status === 'AUTORIZADO' ? 'Autorizada pela SEFAZ' : `Status: ${data?.status ?? 'processada'}`,
          color: 'green',
        })
        qc.invalidateQueries({ queryKey: ['fiscal', 'nfe'] })
      },
      onError: (err: any) => notifications.show({ title: 'Rejeição', message: mensagemErro(err, 'Erro ao reprocessar NF-e'), color: 'red', autoClose: false }),
    })
  }

  async function handleEventos() {
    setEventosAberto(true)
    setEventosLoading(true)
    try {
      const { data } = await api.get(`/fiscal/nfe/${item.id}`)
      setEventos(data.eventos || [])
    } catch {
      setEventos([])
    } finally {
      setEventosLoading(false)
    }
  }

  return (
    <>
      <Menu shadow="md" width={230}>
        <Menu.Target>
          <ActionIcon variant="subtle"><IconDotsVertical size={16} /></ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          {comArquivos && (
            <Menu.Item leftSection={<IconFileTypePdf size={14} />} onClick={handleDanfe} disabled={!autorizada}>DANFE (PDF)</Menu.Item>
          )}
          {item.status !== 'PENDENTE' && (
            <>
              <Menu.Item leftSection={<IconFileCode size={14} />} onClick={handleVisualizarXml}>Visualizar XML</Menu.Item>
              <Menu.Item leftSection={<IconFileCode size={14} />} onClick={handleXml}>Baixar XML</Menu.Item>
            </>
          )}
          {comArquivos && (
            <Menu.Item leftSection={<IconMail size={14} />} onClick={() => setEmailAberto(true)}>Enviar por e-mail</Menu.Item>
          )}
          <Menu.Item leftSection={<IconHistory size={14} />} onClick={handleEventos}>Eventos</Menu.Item>
          {item.chaveAcesso && (
            <Menu.Item leftSection={<IconSearch size={14} />} onClick={handleConsultar} disabled={consultarSefaz.isPending}>
              {consultarSefaz.isPending ? 'Consultando...' : 'Consultar SEFAZ'}
            </Menu.Item>
          )}
          {pedidoId && (
            <Menu.Item leftSection={<IconReceipt size={14} />} component={Link} href={`/vendas/pedidos/${pedidoId}`}>Ir para o pedido</Menu.Item>
          )}
          {rejeitada && (
            <Menu.Item leftSection={<IconRefresh size={14} />} color="blue" onClick={handleRetransmitir} disabled={retransmitirMutation.isPending}>
              Reprocessar
            </Menu.Item>
          )}
          {autorizada && (
            <>
              <Menu.Item leftSection={<IconEdit size={14} />} onClick={() => setCceAberto(true)}>Carta de Correção</Menu.Item>
              <Menu.Item leftSection={<IconArrowBackUp size={14} />} color="violet" onClick={() => onAjuste(item.id)}>Crédito/Débito IBS/CBS</Menu.Item>
              <Menu.Divider />
              <Menu.Item color="red" leftSection={<IconX size={14} />} onClick={() => setCancelarAberto(true)}>Cancelar</Menu.Item>
            </>
          )}
        </Menu.Dropdown>
      </Menu>

      <Modal opened={cancelarAberto} onClose={() => setCancelarAberto(false)} title={`Cancelar NF-e nº ${item.numero}`}>
        <Textarea label="Justificativa (mín. 15 caracteres)" value={justificativa} onChange={(e) => setJustificativa(e.currentTarget.value)} rows={3} />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setCancelarAberto(false)}>Voltar</Button>
          <Button color="red" loading={cancelarMutation.isPending} onClick={handleCancelar}>Confirmar</Button>
        </Group>
      </Modal>

      <Modal opened={cceAberto} onClose={() => setCceAberto(false)} title={`Carta de Correção — NF-e nº ${item.numero}`}>
        <Textarea label="Texto da correção (mín. 15 caracteres)" value={textoCorrecao} onChange={(e) => setTextoCorrecao(e.currentTarget.value)} rows={4} />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setCceAberto(false)}>Voltar</Button>
          <Button color="blue" loading={cceMutation.isPending} onClick={handleCce}>Registrar</Button>
        </Group>
      </Modal>

      <Modal opened={emailAberto} onClose={() => setEmailAberto(false)} title={`Enviar NF-e nº ${item.numero} por e-mail`}>
        <TagsInput
          label="Destinatários"
          description="Escolha dos contatos cadastrados ou digite um e-mail e pressione Enter"
          placeholder="Selecione ou digite um e-mail"
          data={(emailsUteis || []).map(e => e.email)}
          value={emails}
          onChange={setEmails}
          clearable
          splitChars={[',', ' ', ';']}
        />
        <Text size="xs" c="dimmed" mt={4}>Anexos: XML e DANFE (PDF, quando a nota está autorizada).</Text>
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setEmailAberto(false)}>Cancelar</Button>
          <Button color="blue" loading={enviarEmail.isPending} onClick={handleEnviarEmail}>Enviar</Button>
        </Group>
      </Modal>

      <Modal opened={eventosAberto} onClose={() => setEventosAberto(false)} title={`Eventos — NF-e nº ${item.numero}`} size="lg">
        {item.status === 'REJEITADO' && item.motivoRejeicao && (
          <Paper withBorder p="xs" mb="sm" bg="var(--mantine-color-red-light)">
            <Text size="sm" fw={600}>Rejeição {item.codigoRejeicao ?? ''}</Text>
            <Text size="sm">{item.motivoRejeicao}</Text>
          </Paper>
        )}
        {eventosLoading ? (
          <Text c="dimmed" ta="center" py="xl">Carregando...</Text>
        ) : eventos.length === 0 ? (
          <Text c="dimmed" ta="center" py="xl">Nenhum evento registrado</Text>
        ) : (
          <ScrollArea h={300}>
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Data</Table.Th>
                  <Table.Th>Tipo</Table.Th>
                  <Table.Th>Seq.</Table.Th>
                  <Table.Th>Status</Table.Th>
                  <Table.Th>Protocolo</Table.Th>
                  <Table.Th>Descrição</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {eventos.map((ev: any, idx: number) => (
                  <Table.Tr key={ev.id || idx}>
                    <Table.Td>{ev.dataEvento ? new Date(ev.dataEvento).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}</Table.Td>
                    <Table.Td>{ev.tipoEvento === '110111' ? 'Cancelamento' : ev.tipoEvento === '110110' ? 'CC-e' : ev.tipoEvento}</Table.Td>
                    <Table.Td>{ev.sequencia}</Table.Td>
                    <Table.Td><Badge size="xs" color={ev.status === 'REGISTRADO' ? 'green' : 'red'}>{ev.status}</Badge></Table.Td>
                    <Table.Td><Text size="xs">{ev.protocolo || '—'}</Text></Table.Td>
                    <Table.Td><Text size="xs" lineClamp={2}>{ev.justificativa || ev.textoCorrecao || '—'}</Text></Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        )}
      </Modal>

      <Modal opened={!!consulta} onClose={() => setConsulta(null)} title={`Consulta SEFAZ — NF-e nº ${item.numero}`}>
        {consulta && (
          <Stack gap="sm">
            <Group>
              <Text fw={600} size="sm">Código:</Text>
              <Badge color={consulta.cStat === 100 ? 'green' : consulta.cStat === 101 ? 'orange' : 'blue'}>{consulta.cStat}</Badge>
            </Group>
            <Group><Text fw={600} size="sm">Motivo:</Text><Text size="sm">{consulta.xMotivo}</Text></Group>
            {consulta.protocolo && <Group><Text fw={600} size="sm">Protocolo:</Text><Text size="sm">{consulta.protocolo}</Text></Group>}
            {consulta.dataRecebimento && (
              <Group><Text fw={600} size="sm">Data:</Text><Text size="sm">{new Date(consulta.dataRecebimento).toLocaleString('pt-BR')}</Text></Group>
            )}
          </Stack>
        )}
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setConsulta(null)}>Fechar</Button>
        </Group>
      </Modal>
    </>
  )
}

// =============================================================================
// Página principal — listagem com seleção em lote
// =============================================================================

export default function NfePage() {
  useModuloGuard('FISCAL')
  useEffect(() => { document.title = 'Vizor - Fiscal - NF-e' }, [])

  const qc = useQueryClient()

  // === Filtros ===
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<string | null>(null)
  const [numero, setNumero] = useState('')
  const [destRazao, setDestRazao] = useState('')
  const [debNumero] = useDebouncedValue(numero, 300)
  const [debDest] = useDebouncedValue(destRazao, 300)
  const [dataInicio, setDataInicio] = useState<Date | null>(null)
  const [dataFim, setDataFim] = useState<Date | null>(null)
  const limit = 20

  // === Seleção em lote ===
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [loteModal, setLoteModal] = useState<'cancelar' | 'email' | null>(null)
  const [loteJustificativa, setLoteJustificativa] = useState('')
  const [loteEmails, setLoteEmails] = useState<string[]>([])
  const { data: emailsUteis } = useEmailsUteis()

  // === Inutilização e ajuste IBS/CBS ===
  const [inutAberto, setInutAberto] = useState(false)
  const [inut, setInut] = useState<{ serie: number | string; numeroInicial: number | string; numeroFinal: number | string; justificativa: string }>({ serie: 1, numeroInicial: '', numeroFinal: '', justificativa: '' })
  const [ajusteItemId, setAjusteItemId] = useState<string | null>(null)

  const params: Record<string, unknown> = { page, limit }
  if (status) params.status = status
  if (debNumero && /^\d+$/.test(debNumero.trim())) params.numero = debNumero.trim()
  if (debDest.trim()) params.destRazao = debDest.trim()
  if (dataInicio) params.dataInicio = fmtData(dataInicio)
  if (dataFim) params.dataFim = fmtData(dataFim)

  const { data: response, isLoading } = useQuery<{ data?: NfeItem[]; dados?: NfeItem[]; total: number; totalPages: number; ambiente?: number | null }>({
    queryKey: ['fiscal', 'nfe', params],
    queryFn: async () => { const { data } = await api.get('/fiscal/nfe', { params }); return data },
    staleTime: 1000 * 60 * 2,
  })

  const items = response?.data ?? response?.dados ?? []
  const totalPages = response?.totalPages ?? 1

  const todosVisiveis = items.map(i => i.id)
  const todosSelecionados = todosVisiveis.length > 0 && todosVisiveis.every(id => selecionados.has(id))
  const statusDe = (id: string) => items.find(i => i.id === id)?.status || ''
  const idsAutorizados = Array.from(selecionados).filter(id => statusDe(id) === 'AUTORIZADO')
  const idsComArquivos = Array.from(selecionados).filter(id => STATUS_COM_ARQUIVOS.includes(statusDe(id)))

  function toggleItem(id: string) {
    setSelecionados(prev => { const s = new Set(prev); if (s.has(id)) s.delete(id); else s.add(id); return s })
  }
  function toggleTodos() {
    setSelecionados(prev => {
      const s = new Set(prev)
      if (todosSelecionados) todosVisiveis.forEach(id => s.delete(id))
      else todosVisiveis.forEach(id => s.add(id))
      return s
    })
  }
  function limparSelecao() { setSelecionados(new Set()) }

  const cancelarLote = useMutation({
    mutationFn: async (body: { ids: string[]; justificativa: string }) => (await api.post('/fiscal/nfe/cancelar-lote', body)).data,
  })
  const emailLote = useMutation({
    mutationFn: async (body: { ids: string[]; emails: string[] }) => (await api.post('/fiscal/nfe/enviar-email-lote', body)).data,
  })
  const inutilizar = useMutation({
    mutationFn: async (body: any) => (await api.post('/fiscal/nfe/inutilizar', body)).data,
  })

  function resumoFalhas(resultados: Array<{ sucesso: boolean; message?: string; numero?: number }> = []) {
    return resultados.filter(r => !r.sucesso).map(r => `${r.numero ? `NF-e ${r.numero}: ` : ''}${r.message || 'falha'}`).join('\n')
  }

  function executarLoteCancelar() {
    if (loteJustificativa.trim().length < 15) { notifications.show({ title: 'Erro', message: 'Justificativa com no mínimo 15 caracteres', color: 'red' }); return }
    if (idsAutorizados.length === 0) { notifications.show({ title: 'Nada a cancelar', message: 'Nenhuma NF-e autorizada selecionada', color: 'yellow' }); return }
    cancelarLote.mutate({ ids: idsAutorizados, justificativa: loteJustificativa.trim() }, {
      onSuccess: (r: any) => {
        const falhas = resumoFalhas(r?.resultados)
        notifications.show({
          title: 'Lote processado',
          message: `${r?.resumo?.cancelados ?? 0} cancelada(s) de ${r?.resumo?.total ?? idsAutorizados.length}${falhas ? `\n${falhas}` : ''}`,
          color: r?.resumo?.falhas ? 'yellow' : 'green',
          autoClose: !r?.resumo?.falhas,
        })
        limparSelecao(); setLoteModal(null)
        qc.invalidateQueries({ queryKey: ['fiscal', 'nfe'] })
      },
      onError: (err: any) => notifications.show({ title: 'Erro', message: mensagemErro(err, 'Falha no cancelamento em lote'), color: 'red' }),
    })
  }

  function executarLoteEmail() {
    const lista = loteEmails.map(e => e.trim()).filter(Boolean)
    if (lista.length === 0) { notifications.show({ title: 'Erro', message: 'Informe ao menos um e-mail', color: 'red' }); return }
    if (idsComArquivos.length === 0) { notifications.show({ title: 'Nada a enviar', message: 'Selecione NF-e autorizadas ou canceladas', color: 'yellow' }); return }
    emailLote.mutate({ ids: idsComArquivos, emails: lista }, {
      onSuccess: (r: any) => {
        const falhas = resumoFalhas(r?.resultados)
        notifications.show({
          title: 'Lote processado',
          message: `${r?.resumo?.enviados ?? 0} enviada(s)${falhas ? `\n${falhas}` : ''}`,
          color: r?.resumo?.falhas ? 'yellow' : 'green',
        })
        limparSelecao(); setLoteModal(null)
      },
      onError: (err: any) => notifications.show({ title: 'Erro', message: mensagemErro(err, 'Falha no envio em lote'), color: 'red' }),
    })
  }

  function executarInutilizacao() {
    const serie = Number(inut.serie)
    const ini = Number(inut.numeroInicial)
    const fim = Number(inut.numeroFinal)
    if (!serie || !ini || !fim || fim < ini) { notifications.show({ title: 'Erro', message: 'Informe série e faixa válidas (final ≥ inicial)', color: 'red' }); return }
    if (inut.justificativa.trim().length < 15) { notifications.show({ title: 'Erro', message: 'Justificativa com no mínimo 15 caracteres', color: 'red' }); return }
    inutilizar.mutate(
      { serie, numeroInicial: ini, numeroFinal: fim, justificativa: inut.justificativa.trim(), modelo: 55, ambiente: response?.ambiente ?? 2 },
      {
        onSuccess: () => {
          notifications.show({ title: 'Faixa inutilizada', message: `Série ${serie}, números ${ini} a ${fim}`, color: 'green' })
          setInutAberto(false)
          setInut({ serie: 1, numeroInicial: '', numeroFinal: '', justificativa: '' })
          qc.invalidateQueries({ queryKey: ['fiscal', 'nfe'] })
        },
        onError: (err: any) => notifications.show({ title: 'Falha na inutilização', message: mensagemErro(err, 'Erro ao inutilizar'), color: 'red', autoClose: false }),
      },
    )
  }

  return (
    <div>
      <Text size="xs" c="dimmed" mb={4}>Início / Fiscal / NF-e</Text>
      <Text size="xl" fw={600}>Notas Fiscais Eletrônicas (NF-e)</Text>
      {response?.ambiente != null && (
        <Text size="sm" c={response.ambiente === 1 ? 'green' : 'red'} fw={600} mb="md">
          {response.ambiente === 1 ? '● Ambiente: PRODUÇÃO' : '● Ambiente: HOMOLOGAÇÃO — NF-e sem valor fiscal'}
        </Text>
      )}

      <Card pos="relative">
        <LoadingOverlay visible={isLoading} />

        <Group justify="space-between" mb="md" wrap="wrap">
          <Group gap="xs" wrap="wrap">
            <TextInput placeholder="Nº NF-e" leftSection={<IconSearch size={14} />} value={numero}
              onChange={(e) => { setNumero(e.currentTarget.value); setPage(1) }} style={{ width: 120 }} />
            <TextInput placeholder="Destinatário" value={destRazao}
              onChange={(e) => { setDestRazao(e.currentTarget.value); setPage(1) }} style={{ width: 200 }} />
            <Select placeholder="Status" data={[
              { value: 'PENDENTE', label: 'Pendente' },
              { value: 'AUTORIZADO', label: 'Autorizada' },
              { value: 'REJEITADO', label: 'Rejeitada' },
              { value: 'CANCELADO', label: 'Cancelada' },
              { value: 'DENEGADO', label: 'Denegada' },
              { value: 'INUTILIZADO', label: 'Inutilizada' },
              { value: 'CONTINGENCIA', label: 'Contingência' },
            ]} value={status} onChange={(v) => { setStatus(v); setPage(1) }} clearable style={{ width: 150 }} />
            <DateInput placeholder="Emissão de" value={dataInicio} onChange={(v) => { setDataInicio(v); setPage(1) }}
              clearable valueFormat="DD/MM/YYYY" style={{ width: 130 }} />
            <DateInput placeholder="Emissão até" value={dataFim} onChange={(v) => { setDataFim(v); setPage(1) }}
              clearable valueFormat="DD/MM/YYYY" style={{ width: 130 }} />
          </Group>
          <Group gap="xs">
            <Button variant="light" color="gray" size="xs" leftSection={<IconBan size={14} />} onClick={() => setInutAberto(true)}>Inutilizar numeração</Button>
            <Button component={Link} href="/fiscal/nfe/nova" leftSection={<IconPlus size={14} />}>Nova NF-e</Button>
          </Group>
        </Group>

        {selecionados.size > 0 && (
          <Paper p="xs" mb="sm" withBorder bg="var(--mantine-color-blue-light)">
            <Group justify="space-between">
              <Text size="sm" fw={500}>{selecionados.size} selecionada(s)</Text>
              <Group gap="xs">
                <Button size="xs" variant="filled" color="teal" onClick={() => setLoteModal('email')} leftSection={<IconMail size={14} />}>Enviar e-mail</Button>
                <Button size="xs" variant="filled" color="red" onClick={() => setLoteModal('cancelar')} leftSection={<IconX size={14} />}>Cancelar</Button>
                <Button size="xs" variant="default" onClick={limparSelecao}>Limpar seleção</Button>
              </Group>
            </Group>
          </Paper>
        )}

        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ width: 36 }}>
                <Checkbox checked={todosSelecionados} indeterminate={selecionados.size > 0 && !todosSelecionados} onChange={toggleTodos} />
              </Table.Th>
              <Table.Th>Número</Table.Th>
              <Table.Th>Série</Table.Th>
              <Table.Th>Destinatário</Table.Th>
              <Table.Th>Chave de Acesso</Table.Th>
              <Table.Th>Valor</Table.Th>
              <Table.Th>Status</Table.Th>
              <Table.Th>Dt. Emissão</Table.Th>
              <Table.Th>Dt. Autorização</Table.Th>
              <Table.Th>Ações</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.length === 0 && !isLoading ? (
              <Table.Tr>
                <Table.Td colSpan={10} style={{ textAlign: 'center', padding: '2rem' }}>
                  <Text c="dimmed">Nenhuma NF-e encontrada</Text>
                </Table.Td>
              </Table.Tr>
            ) : (
              items.map((item) => (
                <Table.Tr key={item.id}>
                  <Table.Td><Checkbox checked={selecionados.has(item.id)} onChange={() => toggleItem(item.id)} /></Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Text size="sm">{item.numero}</Text>
                      {item.ambiente === 2 && <Badge size="xs" color="orange" variant="light">Homolog.</Badge>}
                    </Group>
                  </Table.Td>
                  <Table.Td>{item.serie}</Table.Td>
                  <Table.Td>{item.destRazao || '—'}</Table.Td>
                  <Table.Td>
                    {item.chaveAcesso ? (
                      <Group gap={4} wrap="nowrap">
                        <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace' }}>
                          {`${item.chaveAcesso.slice(0, 6)}…${item.chaveAcesso.slice(-6)}`}
                        </Text>
                        <CopyButton value={item.chaveAcesso} timeout={1500}>
                          {({ copied, copy }) => (
                            <Tooltip label={copied ? 'Copiada!' : 'Copiar chave'} withArrow>
                              <ActionIcon size="sm" variant="subtle" color={copied ? 'teal' : 'gray'} onClick={copy}>
                                {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                              </ActionIcon>
                            </Tooltip>
                          )}
                        </CopyButton>
                      </Group>
                    ) : (
                      <Text size="xs" c="dimmed">—</Text>
                    )}
                  </Table.Td>
                  <Table.Td>{moeda(item.valorTotal)}</Table.Td>
                  <Table.Td>
                    {item.status === 'REJEITADO' && item.motivoRejeicao ? (
                      <Tooltip label={`${item.codigoRejeicao ?? ''} ${item.motivoRejeicao}`} multiline w={320} withArrow>
                        <span><StatusBadge status={item.status} /></span>
                      </Tooltip>
                    ) : (
                      <StatusBadge status={item.status} />
                    )}
                  </Table.Td>
                  <Table.Td>{item.dataEmissao ? new Date(item.dataEmissao).toLocaleDateString('pt-BR') : '—'}</Table.Td>
                  <Table.Td>{item.dataAutorizacao ? new Date(item.dataAutorizacao).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}</Table.Td>
                  <Table.Td><AcoesMenu item={item} onAjuste={setAjusteItemId} /></Table.Td>
                </Table.Tr>
              ))
            )}
          </Table.Tbody>
        </Table>

        {totalPages > 1 && (
          <Group justify="center" mt="md">
            <Pagination total={totalPages} value={page} onChange={setPage} />
          </Group>
        )}
      </Card>

      <Modal opened={loteModal === 'cancelar'} onClose={() => setLoteModal(null)} title="Cancelar NF-e em lote">
        <Text size="sm" mb="sm">Serão canceladas {idsAutorizados.length} NF-e(s) AUTORIZADAS (as demais selecionadas são ignoradas).</Text>
        <Textarea label="Justificativa (mín. 15 caracteres)" value={loteJustificativa} onChange={(e) => setLoteJustificativa(e.currentTarget.value)} rows={3} />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setLoteModal(null)}>Voltar</Button>
          <Button color="red" loading={cancelarLote.isPending} onClick={executarLoteCancelar}>Cancelar selecionadas</Button>
        </Group>
      </Modal>

      <Modal opened={loteModal === 'email'} onClose={() => setLoteModal(null)} title="Enviar NF-e por e-mail (lote)">
        <Text size="sm" mb="sm">Serão enviadas {idsComArquivos.length} NF-e(s) (XML + DANFE), uma mensagem por nota.</Text>
        <TagsInput
          label="Destinatários"
          placeholder="Selecione ou digite um e-mail"
          data={(emailsUteis || []).map(e => e.email)}
          value={loteEmails}
          onChange={setLoteEmails}
          clearable
          splitChars={[',', ' ', ';']}
        />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setLoteModal(null)}>Voltar</Button>
          <Button color="teal" loading={emailLote.isPending} onClick={executarLoteEmail}>Enviar</Button>
        </Group>
      </Modal>

      <Modal opened={inutAberto} onClose={() => setInutAberto(false)} title="Inutilizar numeração de NF-e">
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            Use para números que foram pulados e nunca serão emitidos. A faixa é comunicada à SEFAZ
            {response?.ambiente === 2 ? ' (ambiente de homologação)' : ''}.
          </Text>
          <Group grow>
            <NumberInput label="Série" min={1} max={999} value={inut.serie} onChange={(v) => setInut(s => ({ ...s, serie: v }))} />
            <NumberInput label="Número inicial" min={1} value={inut.numeroInicial} onChange={(v) => setInut(s => ({ ...s, numeroInicial: v }))} />
            <NumberInput label="Número final" min={1} value={inut.numeroFinal} onChange={(v) => setInut(s => ({ ...s, numeroFinal: v }))} />
          </Group>
          <Textarea label="Justificativa (mín. 15 caracteres)" value={inut.justificativa} onChange={(e) => { const v = e.currentTarget.value; setInut(s => ({ ...s, justificativa: v })) }} rows={3} />
        </Stack>
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setInutAberto(false)}>Voltar</Button>
          <Button color="red" loading={inutilizar.isPending} onClick={executarInutilizacao}>Inutilizar</Button>
        </Group>
      </Modal>

      <ModalNotaAjusteIbsCbs
        documentoId={ajusteItemId}
        onClose={() => setAjusteItemId(null)}
        onEmitida={() => { setAjusteItemId(null); qc.invalidateQueries({ queryKey: ['fiscal', 'nfe'] }) }}
      />
    </div>
  )
}
