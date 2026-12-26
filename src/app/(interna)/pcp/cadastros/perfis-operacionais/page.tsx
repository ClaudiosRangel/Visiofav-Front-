'use client'
import { useEffect, useMemo, useState } from 'react'
import {
  Title, Stack, Table, Group, Button, Badge, Text, Loader, Center, Modal, TextInput, Textarea,
  ActionIcon, Select, MultiSelect, Switch, Divider, Alert, Tooltip,
} from '@mantine/core'
import { IconPlus, IconEdit, IconTrash, IconInfoCircle } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

/**
 * Cadastro de Perfil Operacional (spec checkout-perfil-operacional).
 * O perfil define o setor, as máquinas / tipos de processo que o operador enxerga no Checkout
 * e as ações que ele pode executar. É ligado ao funcionário no cadastro de Funcionários.
 */

type Acao = 'iniciar' | 'pausar' | 'apontar' | 'concluir' | 'finalizar'
const ACOES: Array<{ chave: Acao; rotulo: string; ajuda: string }> = [
  { chave: 'iniciar', rotulo: 'Iniciar / retomar etapa', ajuda: 'Inclui iniciar setup.' },
  { chave: 'pausar', rotulo: 'Pausar etapa', ajuda: 'Pausa com motivo e código de parada.' },
  { chave: 'apontar', rotulo: 'Apontar produção, perda e retrabalho', ajuda: 'Inclui leitura de contador.' },
  { chave: 'concluir', rotulo: 'Concluir etapa', ajuda: 'Encerra a etapa na máquina.' },
  { chave: 'finalizar', rotulo: 'Finalizar OP', ajuda: 'Desligada por padrão.' },
]

interface Perfil {
  id: string
  nome: string
  descricao: string | null
  setor: 'PCP' | 'WMS'
  usaColetor: boolean
  status: boolean
  acoesPcp: Record<Acao, boolean> | null
  maquinaIds: string[]
  tipoProcessoIds: string[]
  totalFuncionarios: number
}

interface FormPerfil {
  nome: string
  descricao: string
  setor: 'PCP' | 'WMS'
  usaColetor: boolean
  status: boolean
  acoesPcp: Record<Acao, boolean>
  maquinaIds: string[]
  tipoProcessoIds: string[]
}

const ACOES_PADRAO: Record<Acao, boolean> = { iniciar: true, pausar: true, apontar: true, concluir: true, finalizar: false }
const FORM_VAZIO: FormPerfil = {
  nome: '', descricao: '', setor: 'PCP', usaColetor: false, status: true,
  acoesPcp: { ...ACOES_PADRAO }, maquinaIds: [], tipoProcessoIds: [],
}

function lista(res: any): any[] {
  const d = res?.data
  return Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : []
}

export default function PerfisOperacionaisPage() {
  useEffect(() => { document.title = 'PCP - Perfis Operacionais' }, [])
  const [perfis, setPerfis] = useState<Perfil[]>([])
  const [centros, setCentros] = useState<Array<{ value: string; label: string }>>([])
  const [tipos, setTipos] = useState<Array<{ value: string; label: string }>>([])
  const [loading, setLoading] = useState(true)
  const [modalAberto, setModalAberto] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [form, setForm] = useState<FormPerfil>(FORM_VAZIO)
  const [salvando, setSalvando] = useState(false)

  async function carregar() {
    setLoading(true)
    try {
      const [p, c, t] = await Promise.all([
        api.get('/pcp/perfis-operacionais'),
        api.get('/centros-producao', { params: { limit: 100, status: 'true' } }),
        api.get('/tipos-processo', { params: { status: 'true' } }),
      ])
      setPerfis(lista(p))
      setCentros(lista(c).map((x) => ({ value: x.id, label: `${x.codigo} - ${x.descricao}` })))
      setTipos(lista(t).map((x) => ({ value: x.id, label: `${x.codigo} - ${x.descricao}` })))
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao carregar perfis', color: 'red' })
    } finally { setLoading(false) }
  }
  useEffect(() => { carregar() }, [])

  const nomeCentro = useMemo(() => new Map(centros.map((c) => [c.value, c.label])), [centros])
  const nomeTipo = useMemo(() => new Map(tipos.map((t) => [t.value, t.label])), [tipos])

  function abrirNovo() { setEditandoId(null); setForm({ ...FORM_VAZIO, acoesPcp: { ...ACOES_PADRAO } }); setModalAberto(true) }
  function abrirEdicao(p: Perfil) {
    setEditandoId(p.id)
    setForm({
      nome: p.nome, descricao: p.descricao ?? '', setor: p.setor, usaColetor: p.usaColetor, status: p.status,
      acoesPcp: { ...ACOES_PADRAO, ...(p.acoesPcp ?? {}) }, maquinaIds: p.maquinaIds, tipoProcessoIds: p.tipoProcessoIds,
    })
    setModalAberto(true)
  }

  async function salvar() {
    if (!form.nome.trim()) {
      notifications.show({ title: 'Atenção', message: 'Informe o nome do perfil', color: 'orange' })
      return
    }
    setSalvando(true)
    try {
      const corpo = {
        nome: form.nome.trim(),
        descricao: form.descricao.trim() || null,
        setor: form.setor,
        usaColetor: form.usaColetor,
        status: form.status,
        acoesPcp: form.setor === 'PCP' ? form.acoesPcp : undefined,
        maquinaIds: form.setor === 'PCP' ? form.maquinaIds : [],
        tipoProcessoIds: form.setor === 'PCP' ? form.tipoProcessoIds : [],
      }
      if (editandoId) await api.put(`/pcp/perfis-operacionais/${editandoId}`, corpo)
      else await api.post('/pcp/perfis-operacionais', corpo)
      notifications.show({ title: 'Salvo', message: '', color: 'green' })
      setModalAberto(false)
      carregar()
    } catch (err: any) {
      const msg = err?.response?.status === 403
        ? 'Apenas administradores podem alterar perfis operacionais'
        : err?.response?.data?.message || 'Falha ao salvar'
      notifications.show({ title: 'Erro', message: msg, color: 'red' })
    } finally { setSalvando(false) }
  }

  async function excluir(p: Perfil) {
    if (!window.confirm(`Excluir o perfil "${p.nome}"?`)) return
    try {
      await api.delete(`/pcp/perfis-operacionais/${p.id}`)
      notifications.show({ title: 'Perfil excluído', message: '', color: 'green' })
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Não foi possível excluir', message: err?.response?.data?.message || 'Falha', color: 'red' })
    }
  }

  function resumoEscopo(p: Perfil) {
    if (p.setor !== 'PCP') return <Text size="sm" c="dimmed">—</Text>
    const maquinas = p.maquinaIds.map((id) => nomeCentro.get(id) ?? id)
    const tiposP = p.tipoProcessoIds.map((id) => nomeTipo.get(id) ?? id)
    if (maquinas.length === 0 && tiposP.length === 0) return <Text size="sm" c="red">Nenhuma máquina liberada</Text>
    return (
      <Stack gap={2}>
        {maquinas.length > 0 && <Text size="sm">{maquinas.length} máquina(s)</Text>}
        {tiposP.length > 0 && <Text size="xs" c="dimmed">Tipos: {tiposP.join(', ')}</Text>}
      </Stack>
    )
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <div>
          <Title order={3}>Perfis Operacionais</Title>
          <Text size="sm" c="dimmed">
            Definem o que o operador vê e pode fazer no Checkout. Ligue o perfil ao funcionário em Funcionários.
            Só vale quando o Modo Login estiver ativo em Configuração PCP.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={abrirNovo}>Novo Perfil</Button>
      </Group>

      {loading ? <Center py="xl"><Loader /></Center> : (
        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Nome</Table.Th>
              <Table.Th>Setor</Table.Th>
              <Table.Th>Máquinas / Tipos</Table.Th>
              <Table.Th>Funcionários</Table.Th>
              <Table.Th>Status</Table.Th>
              <Table.Th></Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {perfis.map((p) => (
              <Table.Tr key={p.id}>
                <Table.Td>
                  <Text fw={600}>{p.nome}</Text>
                  {p.descricao && <Text size="xs" c="dimmed">{p.descricao}</Text>}
                </Table.Td>
                <Table.Td>
                  <Group gap={4}>
                    <Badge variant="light">{p.setor}</Badge>
                    {p.usaColetor && <Badge variant="outline" color="grape">Coletor</Badge>}
                  </Group>
                </Table.Td>
                <Table.Td>{resumoEscopo(p)}</Table.Td>
                <Table.Td>{p.totalFuncionarios}</Table.Td>
                <Table.Td><Badge color={p.status ? 'green' : 'red'}>{p.status ? 'Ativo' : 'Inativo'}</Badge></Table.Td>
                <Table.Td>
                  <Group gap={4}>
                    <ActionIcon variant="subtle" onClick={() => abrirEdicao(p)} aria-label="Editar"><IconEdit size={16} /></ActionIcon>
                    <Tooltip label={p.totalFuncionarios > 0 ? 'Em uso: inative em vez de excluir' : 'Excluir'}>
                      <ActionIcon variant="subtle" color="red" disabled={p.totalFuncionarios > 0} onClick={() => excluir(p)} aria-label="Excluir">
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Tooltip>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
            {perfis.length === 0 && (
              <Table.Tr><Table.Td colSpan={6}><Text ta="center" c="dimmed" py="md">Nenhum perfil cadastrado</Text></Table.Td></Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      )}

      <Modal opened={modalAberto} onClose={() => setModalAberto(false)} title={editandoId ? 'Editar Perfil Operacional' : 'Novo Perfil Operacional'} size="lg" centered>
        <Stack gap="md">
          <TextInput label="Nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.currentTarget.value })} required maxLength={100} />
          <Textarea label="Descrição" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.currentTarget.value })} maxLength={300} autosize minRows={1} maxRows={3} />
          <Group grow align="flex-end">
            <Select
              label="Setor"
              data={[{ value: 'PCP', label: 'PCP (chão de fábrica)' }, { value: 'WMS', label: 'WMS (armazém)' }]}
              value={form.setor}
              onChange={(v) => v && setForm({ ...form, setor: v as 'PCP' | 'WMS' })}
              allowDeselect={false}
            />
            <Switch label="Usa coletor" checked={form.usaColetor} onChange={(e) => setForm({ ...form, usaColetor: e.currentTarget.checked })} />
            <Switch label="Ativo" checked={form.status} onChange={(e) => setForm({ ...form, status: e.currentTarget.checked })} />
          </Group>

          {form.setor === 'PCP' ? (
            <>
              <Divider label="Máquinas e tipos de processo" labelPosition="left" />
              <Alert icon={<IconInfoCircle size={16} />} color="blue" variant="light">
                Com máquinas marcadas, só elas ficam liberadas (e, se também marcar tipos, a máquina precisa ser de um deles).
                Só com tipos marcados, vale todas as máquinas desses tipos.
              </Alert>
              <MultiSelect
                label="Máquinas"
                data={centros}
                value={form.maquinaIds}
                onChange={(v) => setForm({ ...form, maquinaIds: v })}
                searchable clearable placeholder="Selecione as máquinas"
              />
              <MultiSelect
                label="Tipos de processo"
                data={tipos}
                value={form.tipoProcessoIds}
                onChange={(v) => setForm({ ...form, tipoProcessoIds: v })}
                searchable clearable placeholder="Selecione os tipos de processo"
              />
              <Divider label="Ações permitidas" labelPosition="left" />
              <Stack gap="xs">
                {ACOES.map((a) => (
                  <Switch
                    key={a.chave}
                    label={a.rotulo}
                    description={a.ajuda}
                    checked={form.acoesPcp[a.chave]}
                    onChange={(e) => setForm({ ...form, acoesPcp: { ...form.acoesPcp, [a.chave]: e.currentTarget.checked } })}
                  />
                ))}
              </Stack>
            </>
          ) : (
            <Alert icon={<IconInfoCircle size={16} />} color="gray" variant="light">
              As funcionalidades do WMS neste perfil serão definidas em breve. Por enquanto o perfil guarda só o setor e o uso de coletor.
            </Alert>
          )}
          <Button onClick={salvar} loading={salvando} fullWidth>{editandoId ? 'Salvar' : 'Criar'}</Button>
        </Stack>
      </Modal>
    </Stack>
  )
}
