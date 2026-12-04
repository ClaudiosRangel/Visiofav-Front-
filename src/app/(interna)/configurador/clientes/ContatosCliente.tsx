'use client'

/** Contatos do cliente (comprador, financeiro, NF-e...). Os contatos alimentam os "contato padrão" das outras abas. */
import { ActionIcon, Button, Checkbox, Group, Table, Text, TextInput, Tooltip } from '@mantine/core'
import { IconPlus, IconTrash } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'

export interface ContatoCliente {
  chave: number
  id?: string
  nome: string
  cargo?: string | null
  telefone?: string | null
  celular?: string | null
  email?: string | null
  aniversario?: string | null
  recebeOrcamento?: boolean
  recebeNfe?: boolean
  recebeCobranca?: boolean
  observacao?: string | null
  ativo?: boolean
}

let seq = 0

export function useContatosCliente(clienteId: string | undefined) {
  const [lista, setListaBase] = useState<ContatoCliente[]>([])
  const [alterado, setAlterado] = useState(false)
  useEffect(() => {
    if (!clienteId) { setListaBase([]); return }
    api.get(`/clientes/${clienteId}/contatos`)
      .then(({ data }) => { setListaBase((data as any[]).map((c) => ({ ...c, chave: ++seq }))); setAlterado(false) })
      .catch(() => setListaBase([]))
  }, [clienteId])
  async function salvar() {
    if (!clienteId) return
    const { data } = await api.put(`/clientes/${clienteId}/contatos`, {
      contatos: lista.filter((c) => c.nome.trim()).map(({ chave: _c, ...c }) => c),
    })
    setListaBase((data as any[]).map((c) => ({ ...c, chave: ++seq })))
    setAlterado(false)
  }
  return {
    lista,
    setLista: (fn: (l: ContatoCliente[]) => ContatoCliente[]) => { setListaBase(fn); setAlterado(true) },
    alterado,
    salvar,
    /** Opções para os selects de contato padrão (só contatos já gravados têm id). */
    opcoes: lista.filter((c) => c.id).map((c) => ({ value: c.id!, label: c.email ? `${c.nome} (${c.email})` : c.nome })),
  }
}

export function ContatosCliente({ estado }: { estado: ReturnType<typeof useContatosCliente> }) {
  const mudar = (chave: number, campo: Partial<ContatoCliente>) => estado.setLista((l) => l.map((c) => (c.chave === chave ? { ...c, ...campo } : c)))
  return (
    <div>
      <Group justify="space-between" mb="xs">
        <Text size="xs" c="dimmed">Marque quem recebe orçamento, NF-e e cobrança. Para escolher o contato padrão nas outras abas, salve o cliente antes.</Text>
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />}
          onClick={() => estado.setLista((l) => [...l, { chave: ++seq, nome: '', ativo: true }])}>
          Incluir contato
        </Button>
      </Group>
      <Table withTableBorder striped verticalSpacing={4} fz="xs">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Nome</Table.Th><Table.Th w={130}>Cargo</Table.Th><Table.Th w={120}>Telefone</Table.Th><Table.Th w={120}>Celular</Table.Th>
            <Table.Th>E-mail</Table.Th><Table.Th w={60} ta="center">Orç.</Table.Th><Table.Th w={60} ta="center">NF-e</Table.Th><Table.Th w={60} ta="center">Cobr.</Table.Th><Table.Th w={36} />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {estado.lista.length === 0 && (
            <Table.Tr><Table.Td colSpan={9}><Text size="sm" c="dimmed" ta="center" py="sm">Nenhum contato.</Text></Table.Td></Table.Tr>
          )}
          {estado.lista.map((c) => (
            <Table.Tr key={c.chave}>
              <Table.Td><TextInput size="xs" value={c.nome} placeholder="Nome" onChange={(e) => mudar(c.chave, { nome: e.currentTarget.value })} /></Table.Td>
              <Table.Td><TextInput size="xs" value={c.cargo ?? ''} onChange={(e) => mudar(c.chave, { cargo: e.currentTarget.value })} /></Table.Td>
              <Table.Td><TextInput size="xs" value={c.telefone ?? ''} onChange={(e) => mudar(c.chave, { telefone: e.currentTarget.value })} /></Table.Td>
              <Table.Td><TextInput size="xs" value={c.celular ?? ''} onChange={(e) => mudar(c.chave, { celular: e.currentTarget.value })} /></Table.Td>
              <Table.Td><TextInput size="xs" value={c.email ?? ''} onChange={(e) => mudar(c.chave, { email: e.currentTarget.value })} /></Table.Td>
              <Table.Td ta="center"><Checkbox size="xs" checked={!!c.recebeOrcamento} onChange={(e) => mudar(c.chave, { recebeOrcamento: e.currentTarget.checked })} /></Table.Td>
              <Table.Td ta="center"><Checkbox size="xs" checked={!!c.recebeNfe} onChange={(e) => mudar(c.chave, { recebeNfe: e.currentTarget.checked })} /></Table.Td>
              <Table.Td ta="center"><Checkbox size="xs" checked={!!c.recebeCobranca} onChange={(e) => mudar(c.chave, { recebeCobranca: e.currentTarget.checked })} /></Table.Td>
              <Table.Td>
                <Tooltip label="Remover">
                  <ActionIcon size="sm" variant="subtle" color="red" onClick={() => estado.setLista((l) => l.filter((x) => x.chave !== c.chave))}><IconTrash size={14} /></ActionIcon>
                </Tooltip>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </div>
  )
}
