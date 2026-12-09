'use client'

import OrigemOpBadge from '@/components/pcp/OrigemOpBadge'
import { useEffect, useState, useRef } from 'react'
import { Title, Stack, Table, Badge, Group, Button, TextInput, Pagination, ActionIcon, Text, Loader, Center, Tooltip, Tabs } from '@mantine/core'
import { IconPlus, IconSearch, IconEye, IconTrash, IconFileTypePdf, IconUpload, IconHistory, IconScissors } from '@tabler/icons-react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { notifications } from '@mantine/notifications'
import { ModalNovaRequisicaoCorte } from './ModalNovaRequisicaoCorte'

const STATUS_COLORS: Record<string, string> = {
  RASCUNHO: 'gray',
  PLANEJADA: 'blue',
  PROGRAMADA: 'indigo',
  LIBERADA: 'cyan',
  EM_PRODUCAO: 'orange',
  CONCLUIDA: 'green',
  CANCELADA: 'red',
}

const PRIORIDADE_COLORS: Record<string, string> = {
  BAIXA: 'gray',
  NORMAL: 'blue',
  ALTA: 'orange',
  URGENTE: 'red',
}

export default function OrdensProducaoPage() {
  useEffect(() => { document.title = 'PCP - Ordens de Produção' }, [])
  const router = useRouter()

  const [data, setData] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [busca, setBusca] = useState('')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [filtroProduto, setFiltroProduto] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('TODAS')
  const [pdfStatus, setPdfStatus] = useState<Record<string, boolean>>({})
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploadTargetOpId, setUploadTargetOpId] = useState<string | null>(null)
  // Modal de criação de Requisição de Corte (acessível por botão nesta tela).
  const [modalRcAberto, setModalRcAberto] = useState(false)
  // Requisições de Corte listadas JUNTO das OPs (como RC-001, RC-002...),
  // seguindo os mesmos status/abas. São poucas: carregadas inteiras e
  // mescladas/filtradas no cliente.
  const [rcs, setRcs] = useState<any[]>([])

  async function carregarOps() {
    setLoading(true)
    try {
      const params: any = { page, limit: 20 }
      // Aba "RC" (Requisições de Corte) não filtra OPs por status (mostra só
      // RCs); as demais abas enviam o status ao backend normalmente.
      if (statusFilter !== 'TODAS' && statusFilter !== 'RC') params.status = statusFilter
      if (busca) params.numero = busca
      if (filtroCliente.trim()) params.cliente = filtroCliente.trim()
      if (filtroProduto.trim()) params.produto = filtroProduto.trim()
      const res = await api.get('/ordens-producao', { params })
      setData(res.data.data)
      setTotal(res.data.total)

      // Verificar status do PDF para cada OP
      const ids = res.data.data.map((op: any) => op.id)
      if (ids.length > 0) {
        const pdfRes = await api.post('/ordens-producao/pdf-status', { ids })
        setPdfStatus(pdfRes.data)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  async function carregarRcs() {
    try {
      const res = await api.get('/pcp/requisicoes-corte', { params: { limit: 100 } })
      setRcs(Array.isArray(res.data) ? res.data : res.data?.data || [])
    } catch {
      setRcs([])
    }
  }

  // Exibe o número da RC como "RC-NNN" (deriva do sequencial NN/AAAA).
  function formatarNumeroRc(numero: string): string {
    const seq = String(numero || '').split('/')[0].replace(/\D/g, '')
    return `RC-${seq.padStart(3, '0')}`
  }

  // RCs: aparecem SOMENTE na aba dedicada "Requisições de Corte" (statusFilter
  // === 'RC'), não mais mescladas nas abas de OP (Todas/Rascunho/...). Pedido do
  // Caio — limpar a listagem de OPs. A busca por número continua valendo dentro
  // da aba RC.
  const rcsFiltradas = (statusFilter === 'RC' ? rcs : [])
    .filter((rc) => {
      if (!busca.trim()) return true
      const alvo = `${formatarNumeroRc(rc.numero)} ${rc.numero}`.toLowerCase()
      return alvo.includes(busca.trim().toLowerCase())
    })
    // Filtros de cliente/produto não se aplicam à RC; se preenchidos, oculta as RCs.
    .filter(() => !filtroCliente.trim() && !filtroProduto.trim())

  // (A tabela renderiza `rcsFiltradas` e `data` diretamente — RCs só na aba RC,
  // OPs nas demais abas. Ver o corpo da tabela abaixo.)

  async function handlePdfUpload(file: File) {
    if (!uploadTargetOpId) return
    const formData = new FormData()
    formData.append('file', file)
    try {
      await api.put(`/ordens-producao/${uploadTargetOpId}/pdf`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      notifications.show({ title: 'PDF salvo', message: 'PDF vinculado à OP com sucesso', color: 'green' })
      setPdfStatus((prev) => ({ ...prev, [uploadTargetOpId!]: true }))
    } catch (err: any) {
      notifications.show({ title: 'Erro no upload', message: err?.response?.data?.message || 'Falha ao enviar PDF', color: 'red' })
    } finally {
      setUploadTargetOpId(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function excluirOp(opId: string, opNumero: string | number) {
    if (!confirm(`Excluir OP #${opNumero}?\n\nEsta ação remove a OP e todas as suas etapas da programação.\nSó é possível excluir OPs que não foram iniciadas e não possuem apontamentos.`)) return
    try {
      await api.delete(`/ordens-producao/${opId}`)
      notifications.show({ title: 'OP excluída', message: `OP #${opNumero} removida com sucesso da programação`, color: 'green' })
      carregarOps()
    } catch (err: any) {
      notifications.show({ title: 'Não é possível excluir', message: err?.response?.data?.message || 'Falha ao excluir OP', color: 'red' })
    }
  }

  useEffect(() => { carregarOps() }, [page, statusFilter])
  useEffect(() => { carregarRcs() }, [])

  // Busca enquanto digita (debounce 400ms) para número, cliente e produto.
  // Ao mudar um filtro de texto, volta para a página 1 e recarrega. O
  // primeiro render é ignorado (o useEffect acima já faz a carga inicial).
  const primeiroRender = useRef(true)
  useEffect(() => {
    if (primeiroRender.current) { primeiroRender.current = false; return }
    const t = setTimeout(() => {
      if (page !== 1) setPage(1) // dispara carregarOps via effect de page
      else carregarOps()
    }, 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca, filtroCliente, filtroProduto])

  // Coluna "Qtd Produzida" só aparece quando ao menos uma OP da página atual
  // já tem produção registrada — mantém a tabela limpa para OPs ainda não
  // finalizadas (mesmo padrão já usado no painel de Programação para as
  // colunas Prod./Perda/%).
  const temQuantidadeProduzida = data.some((op) => Number(op.quantidadeProduzida) > 0)

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Title order={3}>Ordens de Produção</Title>
        <Group gap="xs">
          <Button variant="subtle" color="teal" leftSection={<IconScissors size={16} />} onClick={() => router.push('/pcp/ordens-producao/requisicoes-corte')}>
            Requisições de Corte
          </Button>
          <Button variant="light" color="teal" leftSection={<IconScissors size={16} />} onClick={() => setModalRcAberto(true)}>
            Nova Requisição de Corte
          </Button>
          <Button leftSection={<IconPlus size={16} />} onClick={() => router.push('/pcp/ordens-producao/nova')}>
            Nova OP
          </Button>
        </Group>
      </Group>

      <ModalNovaRequisicaoCorte opened={modalRcAberto} onClose={() => setModalRcAberto(false)} onCriada={carregarRcs} />

      <Group>
        <TextInput
          placeholder="Buscar por número..."
          leftSection={<IconSearch size={16} />}
          value={busca}
          onChange={(e) => setBusca(e.currentTarget.value)}
          w={200}
        />
        <TextInput
          placeholder="Filtrar por cliente..."
          value={filtroCliente}
          onChange={(e) => setFiltroCliente(e.currentTarget.value)}
          w={200}
        />
        <TextInput
          placeholder="Filtrar por produto..."
          value={filtroProduto}
          onChange={(e) => setFiltroProduto(e.currentTarget.value)}
          w={200}
        />
      </Group>

      <Tabs value={statusFilter} onChange={(v) => { setStatusFilter(v || 'TODAS'); setPage(1) }}>
        <Tabs.List>
          <Tabs.Tab value="TODAS">Todas</Tabs.Tab>
          <Tabs.Tab value="RASCUNHO">Rascunho</Tabs.Tab>
          <Tabs.Tab value="PLANEJADA">Planejada</Tabs.Tab>
          <Tabs.Tab value="PROGRAMADA">Programada</Tabs.Tab>
          <Tabs.Tab value="LIBERADA">Liberada</Tabs.Tab>
          <Tabs.Tab value="EM_PRODUCAO">Em Produção</Tabs.Tab>
          <Tabs.Tab value="CONCLUIDA">Concluída</Tabs.Tab>
          <Tabs.Tab value="CANCELADA">Cancelada</Tabs.Tab>
          <Tabs.Tab value="RC" leftSection={<IconScissors size={14} />}>Requisições de Corte</Tabs.Tab>
        </Tabs.List>
      </Tabs>

      {loading ? (
        <Center py="xl"><Loader /></Center>
      ) : (statusFilter === 'RC' ? rcsFiltradas.length === 0 : data.length === 0) ? (
        <Text c="dimmed" ta="center" py="xl">
          {statusFilter === 'RC' ? 'Nenhuma requisição de corte encontrada.' : 'Nenhuma ordem de produção encontrada.'}
        </Text>
      ) : (
        <>
          <Table striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Nº</Table.Th>
                <Table.Th>Produto</Table.Th>
                <Table.Th>Cliente</Table.Th>
                <Table.Th>Quantidade</Table.Th>
                {/* Qtd Produzida só faz sentido depois que a OP tem produção real
                    registrada (apontamento e/ou conclusão) — para OPs ainda não
                    finalizadas a coluna fica oculta, evitando "0" em toda a tabela. */}
                {temQuantidadeProduzida && <Table.Th>Qtd Produzida</Table.Th>}
                <Table.Th>Status</Table.Th>
                <Table.Th>Prioridade</Table.Th>
                <Table.Th>Entrega</Table.Th>
                <Table.Th>% Concluído</Table.Th>
                <Table.Th></Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {/* Linhas de Requisição de Corte (RC-NNN) — mescladas com as OPs,
                  mesmos status/abas. Clique abre a tela de RC para gerenciar. */}
              {rcsFiltradas.map((rc) => (
                <Table.Tr key={`rc-${rc.id}`} style={{ background: 'var(--mantine-color-teal-light)' }}>
                  <Table.Td fw={600}>
                    <Group gap={6} wrap="nowrap">
                      <IconScissors size={14} />
                      {formatarNumeroRc(rc.numero)}
                    </Group>
                  </Table.Td>
                  <Table.Td>{rc.nomeProduto || <Text c="dimmed" span>-</Text>}</Table.Td>
                  <Table.Td>{rc.fabricanteCartao || <Text c="dimmed" span>-</Text>}</Table.Td>
                  <Table.Td>{rc.qtdFolhasCortadeira ? `${Number(rc.qtdFolhasCortadeira).toLocaleString('pt-BR')} fls` : '—'}</Table.Td>
                  {temQuantidadeProduzida && <Table.Td>—</Table.Td>}
                  <Table.Td><Badge color={STATUS_COLORS[rc.status] || 'gray'}>{rc.status}</Badge></Table.Td>
                  <Table.Td><Badge color="teal" variant="light">CORTE</Badge></Table.Td>
                  <Table.Td>{rc.dataSolicitacao ? new Date(rc.dataSolicitacao).toLocaleDateString('pt-BR') : '-'}</Table.Td>
                  <Table.Td>—</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <ActionIcon variant="subtle" color="teal" onClick={() => router.push('/pcp/ordens-producao/requisicoes-corte')} title="Gerenciar Requisição de Corte">
                        <IconEye size={18} />
                      </ActionIcon>
                      <Tooltip label="Imprimir RC">
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          onClick={() => {
                            api.get(`/pcp/requisicoes-corte/${rc.id}/pdf`, { responseType: 'blob' }).then((res) => {
                              const blob = new Blob([res.data], { type: 'application/pdf' })
                              window.open(URL.createObjectURL(blob), '_blank')
                            }).catch(() => notifications.show({ title: 'Erro', message: 'Falha ao gerar PDF da RC', color: 'red' }))
                          }}
                        >
                          <IconFileTypePdf size={18} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {statusFilter !== 'RC' && data.map((op) => (
                <Table.Tr key={op.id}>
                  <Table.Td fw={600}>{op.referenciaExterna || op.numero} <OrigemOpBadge origem={op.origem} /></Table.Td>
                  <Table.Td>{op.produtoNome || op.produtoId?.substring(0, 8)}</Table.Td>
                  <Table.Td>{op.clienteNome || <Text c="dimmed" span>-</Text>}</Table.Td>
                  <Table.Td>{Number(op.quantidade)} {op.unidadeMedida}</Table.Td>
                  {temQuantidadeProduzida && (
                    <Table.Td fw={600} c={Number(op.quantidadeProduzida) > 0 ? 'green' : undefined}>
                      {Number(op.quantidadeProduzida) > 0 ? `${Number(op.quantidadeProduzida).toLocaleString('pt-BR')} ${op.unidadeMedida}` : '—'}
                    </Table.Td>
                  )}
                  <Table.Td><Badge color={STATUS_COLORS[op.status] || 'gray'}>{op.status}</Badge></Table.Td>
                  <Table.Td><Badge color={PRIORIDADE_COLORS[op.prioridade] || 'gray'} variant="light">{op.prioridade}</Badge></Table.Td>
                  <Table.Td>{op.dataEntregaPrevista ? new Date(op.dataEntregaPrevista).toLocaleDateString('pt-BR') : '-'}</Table.Td>
                  <Table.Td>{op.percentualConcluido}%</Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <ActionIcon variant="subtle" onClick={() => router.push(`/pcp/ordens-producao/${op.id}`)} title="Visualizar">
                        <IconEye size={18} />
                      </ActionIcon>
                      <Tooltip label={pdfStatus[op.id] ? 'PDF original — clique para ver' : 'Sem PDF original — clique para ver o relatório gerado pelo Vizor'}>
                        <ActionIcon
                          variant="subtle"
                          color={pdfStatus[op.id] ? 'green' : 'teal'}
                          onClick={() => {
                            if (pdfStatus[op.id]) {
                              // Visualizar PDF ORIGINAL (Calcgraf ou enviado).
                              api.get(`/ordens-producao/${op.id}/pdf`, { responseType: 'blob' }).then((res) => {
                                const blob = new Blob([res.data], { type: 'application/pdf' })
                                window.open(URL.createObjectURL(blob), '_blank')
                              }).catch(() => {
                                notifications.show({ title: 'PDF não disponível', message: 'Erro ao abrir o PDF', color: 'orange' })
                              })
                            } else {
                              // Sem PDF original → relatório gerado pelo Vizor
                              // (consulta completa, com todas as observações).
                              api.get(`/ordens-producao/${op.id}/pdf-gerado`, { responseType: 'blob' }).then((res) => {
                                const blob = new Blob([res.data], { type: 'application/pdf' })
                                window.open(URL.createObjectURL(blob), '_blank')
                              }).catch(() => {
                                notifications.show({ title: 'Erro', message: 'Falha ao gerar o relatório da OP', color: 'red' })
                              })
                            }
                          }}
                        >
                          <IconFileTypePdf size={18} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label="Enviar/substituir PDF">
                        <ActionIcon
                          variant="subtle"
                          color="blue"
                          onClick={() => {
                            setUploadTargetOpId(op.id)
                            fileInputRef.current?.click()
                          }}
                        >
                          <IconUpload size={18} />
                        </ActionIcon>
                      </Tooltip>
                      {!['CONCLUIDA', 'CANCELADA'].includes(op.status) && op.percentualConcluido === 0 && (
                        <ActionIcon variant="subtle" color="red" onClick={() => excluirOp(op.id, op.referenciaExterna || op.numero)} title="Excluir OP">
                          <IconTrash size={18} />
                        </ActionIcon>
                      )}
                      <ActionIcon variant="subtle" color="violet" onClick={() => router.push(`/pcp/ordens-producao/${op.id}/historico`)} title="Histórico">
                        <IconHistory size={18} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>

          {statusFilter !== 'RC' && (
            <Group justify="center">
              <Pagination total={Math.ceil(total / 20)} value={page} onChange={setPage} />
            </Group>
          )}
        </>
      )}

      {/* Input escondido para upload de PDF */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) handlePdfUpload(file)
        }}
      />
    </Stack>
  )
}
