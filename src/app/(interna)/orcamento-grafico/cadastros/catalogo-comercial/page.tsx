'use client'

/**
 * Cadastro COMERCIAL dos itens que aparecem no Portal do Representante e em Pedidos/Propostas
 * (reunião 02/02/2026): acabamentos, cartões e formas de acondicionamento. Cada item tem o nome
 * exibido e se vincula (N:N) às atividades/suportes do cadastro de produção.
 * Sem itens cadastrados de um tipo, o portal continua usando a lista de produção.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActionIcon, Badge, Button, Group, Loader, Modal, MultiSelect, NumberInput, Paper, Stack, Switch, Table,
  Tabs, Text, TextInput, Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconEdit, IconPlus, IconSparkles, IconTrash } from '@tabler/icons-react'
import { api } from '@/lib/api'

type Tipo = 'ACABAMENTO' | 'CARTAO' | 'MICROONDULADO' | 'ACONDICIONAMENTO'
interface Item { id: string; nome: string; ordem: number; status: boolean; vinculos: Array<{ refId: string; rotulo: string }> }
interface Opcao { value: string; label: string }

const ABAS: Array<{ tipo: Tipo; titulo: string; ajuda: string }> = [
  { tipo: 'ACABAMENTO', titulo: 'Acabamentos', ajuda: 'Ex.: "Plastificação" vinculada a Poliéster. O representante vê só o nome comercial.' },
  { tipo: 'CARTAO', titulo: 'Cartões', ajuda: 'Ex.: Fibra longa, Duplex, Triplex, vinculados aos suportes de produção.' },
  { tipo: 'MICROONDULADO', titulo: 'Microondulados', ajuda: 'Opções que o representante vê quando a composição é Cartão + Microondulado. Vincule aos suportes de produção. Sem itens, o portal usa os suportes do tipo microondulado.' },
  { tipo: 'ACONDICIONAMENTO', titulo: 'Acondicionamento', ajuda: 'Ex.: Caixa Padrão, Caixa Opcional, Palete, Pacote.' },
]

function erroMsg(err: any, padrao: string): string {
  return err?.response?.data?.message || padrao
}

export default function CatalogoComercialPage() {
  const [tipo, setTipo] = useState<Tipo>('ACABAMENTO')
  const [itens, setItens] = useState<Item[]>([])
  const [opcoes, setOpcoes] = useState<Opcao[]>([])
  const [loading, setLoading] = useState(true)
  const [edit, setEdit] = useState<{ id: string | null; nome: string; ordem: number; status: boolean; vinculos: string[] } | null>(null)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get(`/orcamento-grafico/comercial/catalogo-itens/${tipo}`)
      setItens(Array.isArray(data) ? data : [])
    } catch (err) {
      notifications.show({ title: 'Erro', message: erroMsg(err, 'Falha ao carregar o cadastro.'), color: 'red' })
    } finally { setLoading(false) }
  }, [tipo])

  const carregarOpcoes = useCallback(async () => {
    try {
      if (tipo === 'CARTAO' || tipo === 'MICROONDULADO') {
        const { data } = await api.get('/orcamento-grafico/suportes', { params: { limit: 100 } })
        const lista = Array.isArray(data) ? data : (data?.itens ?? data?.data ?? [])
        // Microondulados: mostra primeiro os suportes do tipo micro; se não houver nenhum, todos.
        const micros = lista.filter((s: any) => /MICRO/i.test(String(s.tipoSuporte ?? '')))
        const base = tipo === 'MICROONDULADO' && micros.length > 0 ? micros : lista
        setOpcoes(base.map((s: any) => ({ value: s.id, label: s.descricao })))
      } else {
        const { data } = await api.get('/orcamento-grafico/acabamentos', { params: { limit: 100 } })
        const lista = Array.isArray(data) ? data : (data?.itens ?? data?.data ?? [])
        const filtrada = lista.filter((a: any) => (tipo === 'ACONDICIONAMENTO') === !!a.acondicionamento)
        setOpcoes(filtrada.map((a: any) => ({ value: a.id, label: a.nome })))
      }
    } catch { setOpcoes([]) }
  }, [tipo])

  useEffect(() => { void carregar(); void carregarOpcoes() }, [carregar, carregarOpcoes])

  const aba = useMemo(() => ABAS.find((a) => a.tipo === tipo)!, [tipo])

  async function salvar() {
    if (!edit) return
    if (edit.nome.trim().length < 2) { notifications.show({ message: 'Informe o nome.', color: 'red' }); return }
    setSalvando(true)
    try {
      const corpo = { nome: edit.nome.trim(), ordem: edit.ordem, status: edit.status, vinculos: edit.vinculos }
      if (edit.id) await api.put(`/orcamento-grafico/comercial/catalogo-itens/item/${edit.id}`, corpo)
      else await api.post(`/orcamento-grafico/comercial/catalogo-itens/${tipo}`, corpo)
      setEdit(null)
      await carregar()
    } catch (err) {
      notifications.show({ title: 'Erro', message: erroMsg(err, 'Falha ao salvar.'), color: 'red' })
    } finally { setSalvando(false) }
  }

  async function excluir(i: Item) {
    if (!window.confirm(`Excluir "${i.nome}"? O item deixa de aparecer no portal.`)) return
    try {
      await api.delete(`/orcamento-grafico/comercial/catalogo-itens/item/${i.id}`)
      await carregar()
    } catch (err) {
      notifications.show({ title: 'Erro', message: erroMsg(err, 'Falha ao excluir.'), color: 'red' })
    }
  }

  async function sugeridos() {
    try {
      const { data } = await api.post('/orcamento-grafico/comercial/catalogo-itens/sugeridos')
      notifications.show({ message: data.criados ? `${data.criados} item(ns) criado(s). Revise os vínculos.` : 'Os itens sugeridos já existem.', color: 'green' })
      await carregar()
    } catch (err) {
      notifications.show({ title: 'Erro', message: erroMsg(err, 'Falha na carga inicial.'), color: 'red' })
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <div>
          <Title order={3}>Catálogo do Portal e Pedidos</Title>
          <Text size="sm" c="dimmed">Defina o que o representante vê e com qual nome. Cada item pode se vincular a vários cadastros de produção.</Text>
        </div>
        <Button variant="light" leftSection={<IconSparkles size={16} />} onClick={sugeridos}>Criar itens sugeridos</Button>
      </Group>

      <Tabs value={tipo} onChange={(v) => v && setTipo(v as Tipo)}>
        <Tabs.List>{ABAS.map((a) => <Tabs.Tab key={a.tipo} value={a.tipo}>{a.titulo}</Tabs.Tab>)}</Tabs.List>
      </Tabs>

      <Paper p="md" withBorder>
        <Group justify="space-between" mb="sm">
          <Text size="sm" c="dimmed">{aba.ajuda}</Text>
          <Button size="xs" leftSection={<IconPlus size={14} />}
            onClick={() => setEdit({ id: null, nome: '', ordem: itens.length + 1, status: true, vinculos: [] })}>Novo item</Button>
        </Group>
        {loading ? <Loader size="sm" /> : itens.length === 0 ? (
          <Text size="sm" c="dimmed">
            Nenhum item cadastrado: o portal está usando a lista de produção. Cadastre itens para controlar o que aparece.
          </Text>
        ) : (
          <Table striped withTableBorder>
            <Table.Thead><Table.Tr>
              <Table.Th>Ordem</Table.Th><Table.Th>Nome exibido</Table.Th><Table.Th>Vinculado a</Table.Th><Table.Th>Situação</Table.Th><Table.Th />
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {itens.map((i) => (
                <Table.Tr key={i.id}>
                  <Table.Td>{i.ordem}</Table.Td>
                  <Table.Td fw={600}>{i.nome}</Table.Td>
                  <Table.Td>
                    {i.vinculos.length === 0 ? <Text size="xs" c="dimmed">sem vínculo</Text>
                      : <Group gap={4}>{i.vinculos.map((v) => <Badge key={v.refId} variant="light" size="sm">{v.rotulo}</Badge>)}</Group>}
                  </Table.Td>
                  <Table.Td><Badge color={i.status ? 'teal' : 'gray'} variant="light">{i.status ? 'Ativo' : 'Inativo'}</Badge></Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end">
                      <ActionIcon variant="subtle" aria-label="Editar"
                        onClick={() => setEdit({ id: i.id, nome: i.nome, ordem: i.ordem, status: i.status, vinculos: i.vinculos.map((v) => v.refId) })}>
                        <IconEdit size={16} />
                      </ActionIcon>
                      <ActionIcon variant="subtle" color="red" aria-label="Excluir" onClick={() => excluir(i)}><IconTrash size={16} /></ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Paper>

      <Modal opened={!!edit} onClose={() => setEdit(null)} centered title={edit?.id ? 'Editar item' : 'Novo item'}>
        {edit && (
          <Stack gap="sm">
            <TextInput label="Nome exibido" withAsterisk maxLength={120} value={edit.nome}
              onChange={(e) => setEdit({ ...edit, nome: e.currentTarget.value })} />
            <MultiSelect label="Vinculado a (cadastro de produção)" searchable clearable data={opcoes} value={edit.vinculos}
              onChange={(v) => setEdit({ ...edit, vinculos: v })} nothingFoundMessage="Nada encontrado" />
            <NumberInput label="Ordem" min={0} value={edit.ordem} onChange={(v) => setEdit({ ...edit, ordem: Number(v) || 0 })} />
            <Switch label="Ativo" checked={edit.status} onChange={(e) => setEdit({ ...edit, status: e.currentTarget.checked })} />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setEdit(null)}>Cancelar</Button>
              <Button loading={salvando} onClick={salvar}>Salvar</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  )
}
