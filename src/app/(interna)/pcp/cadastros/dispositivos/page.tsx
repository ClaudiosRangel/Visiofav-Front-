'use client'
import { useEffect, useState } from 'react'
import {
  Title, Stack, Table, Group, Text, Loader, Center, Modal, TextInput, ActionIcon, Badge, Button, Drawer, Alert,
} from '@mantine/core'
import { IconEdit, IconListDetails, IconInfoCircle } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

/**
 * Dispositivos que apontaram pelo Checkout (spec checkout-perfil-operacional, Requisito 8).
 * Só registro para rastrear de qual tablet/coletor partiu cada apontamento: o dispositivo
 * nunca bloqueia o login nem o apontamento.
 */

interface Dispositivo {
  id: string
  nome: string | null
  identificador: string
  tipo: string
  versaoApp: string | null
  ultimoAcessoEm: string | null
  totalApontamentos: number
}

interface ApontamentoDispositivo {
  id: string
  tipo: string
  dataHora: string
  autorNome: string | null
  fonteApontamento: string
  quantidadeProduzida: number | string | null
  metaOrigem: { desvioRelogioSegundos?: number; ip?: string } | null
  etapaOrdemProducao: { descricao: string; ordemProducao: { numero: number; referenciaExterna: string | null } } | null
}

const ROTULO_TIPO: Record<string, string> = {
  TABLET: 'Tablet', COLETOR: 'Coletor', CELULAR: 'Celular', DESKTOP: 'Computador', DESCONHECIDO: 'Não identificado',
}

function formatarData(iso: string | null) {
  return iso ? new Date(iso).toLocaleString('pt-BR') : '—'
}

export default function DispositivosPage() {
  useEffect(() => { document.title = 'PCP - Dispositivos' }, [])
  const [itens, setItens] = useState<Dispositivo[]>([])
  const [loading, setLoading] = useState(true)
  const [editando, setEditando] = useState<Dispositivo | null>(null)
  const [nome, setNome] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [detalhe, setDetalhe] = useState<Dispositivo | null>(null)
  const [apontamentos, setApontamentos] = useState<ApontamentoDispositivo[]>([])
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false)

  async function carregar() {
    setLoading(true)
    try {
      const res = await api.get('/pcp/dispositivos')
      setItens(Array.isArray(res.data) ? res.data : [])
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao carregar dispositivos', color: 'red' })
    } finally { setLoading(false) }
  }
  useEffect(() => { carregar() }, [])

  function abrirRenomear(d: Dispositivo) { setEditando(d); setNome(d.nome ?? '') }

  async function salvarNome() {
    if (!editando) return
    setSalvando(true)
    try {
      await api.patch(`/pcp/dispositivos/${editando.id}`, { nome: nome.trim() || null })
      notifications.show({ title: 'Salvo', message: '', color: 'green' })
      setEditando(null)
      carregar()
    } catch (err: any) {
      const msg = err?.response?.status === 403
        ? 'Apenas administradores podem renomear dispositivos'
        : err?.response?.data?.message || 'Falha ao salvar'
      notifications.show({ title: 'Erro', message: msg, color: 'red' })
    } finally { setSalvando(false) }
  }

  async function abrirDetalhe(d: Dispositivo) {
    setDetalhe(d)
    setApontamentos([])
    setCarregandoDetalhe(true)
    try {
      const res = await api.get(`/pcp/dispositivos/${d.id}/apontamentos`, { params: { limite: 50 } })
      setApontamentos(Array.isArray(res.data) ? res.data : [])
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao carregar apontamentos', color: 'red' })
    } finally { setCarregandoDetalhe(false) }
  }

  return (
    <Stack gap="md">
      <div>
        <Title order={3}>Dispositivos</Title>
        <Text size="sm" c="dimmed">
          Aparelhos de onde partiram os apontamentos do Checkout. Dê um nome fácil (ex.: &quot;Tablet Cortadeira 1&quot;).
          O cadastro é automático e não bloqueia nenhum acesso.
        </Text>
      </div>

      {loading ? <Center py="xl"><Loader /></Center> : (
        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Nome</Table.Th>
              <Table.Th>Tipo</Table.Th>
              <Table.Th>Versão do app</Table.Th>
              <Table.Th>Último acesso</Table.Th>
              <Table.Th>Apontamentos</Table.Th>
              <Table.Th></Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {itens.map((d) => (
              <Table.Tr key={d.id}>
                <Table.Td>
                  <Text fw={600}>{d.nome || <Text span c="dimmed">Sem nome</Text>}</Text>
                  <Text size="xs" c="dimmed" style={{ wordBreak: 'break-all' }}>{d.identificador}</Text>
                </Table.Td>
                <Table.Td><Badge variant="light">{ROTULO_TIPO[d.tipo] ?? d.tipo}</Badge></Table.Td>
                <Table.Td>{d.versaoApp ?? '—'}</Table.Td>
                <Table.Td>{formatarData(d.ultimoAcessoEm)}</Table.Td>
                <Table.Td>{d.totalApontamentos}</Table.Td>
                <Table.Td>
                  <Group gap={4}>
                    <ActionIcon variant="subtle" onClick={() => abrirRenomear(d)} aria-label="Renomear"><IconEdit size={16} /></ActionIcon>
                    <ActionIcon variant="subtle" onClick={() => abrirDetalhe(d)} aria-label="Ver apontamentos"><IconListDetails size={16} /></ActionIcon>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
            {itens.length === 0 && (
              <Table.Tr>
                <Table.Td colSpan={6}>
                  <Text ta="center" c="dimmed" py="md">Nenhum dispositivo registrado ainda. Eles aparecem automaticamente quando o Checkout é usado.</Text>
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      )}

      <Modal opened={!!editando} onClose={() => setEditando(null)} title="Renomear dispositivo" centered>
        <Stack gap="md">
          <TextInput label="Nome" value={nome} onChange={(e) => setNome(e.currentTarget.value)} maxLength={100} data-autofocus />
          <Button onClick={salvarNome} loading={salvando} fullWidth>Salvar</Button>
        </Stack>
      </Modal>

      <Drawer opened={!!detalhe} onClose={() => setDetalhe(null)} position="right" size="xl" title={detalhe?.nome || 'Dispositivo'}>
        {carregandoDetalhe ? <Center py="xl"><Loader /></Center> : (
          <Stack gap="sm">
            <Text size="sm" c="dimmed">Últimos 50 apontamentos feitos a partir deste aparelho.</Text>
            {apontamentos.some((a) => Math.abs(a.metaOrigem?.desvioRelogioSegundos ?? 0) > 300) && (
              <Alert icon={<IconInfoCircle size={16} />} color="orange" variant="light">
                Este aparelho registrou horário com diferença maior que 5 minutos em relação ao servidor. Vale conferir o relógio dele.
              </Alert>
            )}
            <Table striped>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Quando</Table.Th>
                  <Table.Th>Tipo</Table.Th>
                  <Table.Th>OP</Table.Th>
                  <Table.Th>Quem</Table.Th>
                  <Table.Th>Origem</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {apontamentos.map((a) => (
                  <Table.Tr key={a.id}>
                    <Table.Td>{formatarData(a.dataHora)}</Table.Td>
                    <Table.Td>{a.tipo}</Table.Td>
                    <Table.Td>{a.etapaOrdemProducao?.ordemProducao.referenciaExterna ?? a.etapaOrdemProducao?.ordemProducao.numero ?? '—'}</Table.Td>
                    <Table.Td>{a.autorNome ?? '—'}</Table.Td>
                    <Table.Td>
                      <Badge variant="outline" color={a.fonteApontamento === 'CHECKOUT_LOGIN' ? 'teal' : 'gray'}>
                        {a.fonteApontamento === 'CHECKOUT_LOGIN' ? 'Login' : 'Terminal'}
                      </Badge>
                    </Table.Td>
                  </Table.Tr>
                ))}
                {apontamentos.length === 0 && (
                  <Table.Tr><Table.Td colSpan={5}><Text ta="center" c="dimmed" py="md">Sem apontamentos</Text></Table.Td></Table.Tr>
                )}
              </Table.Tbody>
            </Table>
          </Stack>
        )}
      </Drawer>
    </Stack>
  )
}
