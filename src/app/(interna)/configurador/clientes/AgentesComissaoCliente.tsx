'use client'

/**
 * Agentes de comissão do cliente (papel V/V1/V2/P1/P2/A/C, linha de produto opcional e %).
 * % vazio = vale o % do cadastro do agente. Esses agentes são carregados no orçamento do cliente.
 */
import { ActionIcon, Badge, Button, Group, NumberInput, Select, Switch, Table, Text, Tooltip } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus, IconTrash } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { PAPEIS_AGENTE, carregarLinhasProduto, carregarVendedores, type OpcaoSelect, type VendedorOpcao } from '@/lib/comissoes'

interface Linha {
  chave: number
  vendedorId: string | null
  papel: string
  linhaProdutoId: string | null
  percentual: number | null
  ativo: boolean
}

let seq = 0

export function AgentesComissaoCliente({ clienteId }: { clienteId: string }) {
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [vendedores, setVendedores] = useState<VendedorOpcao[]>([])
  const [linhasProduto, setLinhasProduto] = useState<OpcaoSelect[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [alterado, setAlterado] = useState(false)

  useEffect(() => {
    let vivo = true
    setCarregando(true)
    Promise.all([
      api.get(`/comissoes-agentes/clientes/${clienteId}/agentes`).then((r) => r.data as any[]),
      carregarVendedores().catch(() => []),
      carregarLinhasProduto().catch(() => []),
    ])
      .then(([agentes, vend, lp]) => {
        if (!vivo) return
        setVendedores(vend)
        setLinhasProduto(lp)
        setLinhas(agentes.map((a) => ({ chave: ++seq, vendedorId: a.vendedorId, papel: a.papel, linhaProdutoId: a.linhaProdutoId, percentual: a.percentual, ativo: a.ativo })))
        setAlterado(false)
      })
      .catch(() => notifications.show({ color: 'red', title: 'Erro', message: 'Não foi possível carregar os agentes do cliente' }))
      .finally(() => vivo && setCarregando(false))
    return () => {
      vivo = false
    }
  }, [clienteId])

  const mudar = (chave: number, campo: Partial<Linha>) => {
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...campo } : l)))
    setAlterado(true)
  }

  async function salvar() {
    if (linhas.some((l) => !l.vendedorId)) {
      notifications.show({ color: 'orange', title: 'Agente obrigatório', message: 'Escolha o agente em todas as linhas (ou remova a linha).' })
      return
    }
    setSalvando(true)
    try {
      const { data } = await api.put(`/comissoes-agentes/clientes/${clienteId}/agentes`, {
        agentes: linhas.map((l) => ({ vendedorId: l.vendedorId, papel: l.papel, linhaProdutoId: l.linhaProdutoId, percentual: l.percentual, ativo: l.ativo })),
      })
      setLinhas((data as any[]).map((a) => ({ chave: ++seq, vendedorId: a.vendedorId, papel: a.papel, linhaProdutoId: a.linhaProdutoId, percentual: a.percentual, ativo: a.ativo })))
      setAlterado(false)
      notifications.show({ color: 'green', title: 'Salvo', message: 'Agentes de comissão do cliente atualizados' })
    } catch (e: any) {
      notifications.show({ color: 'red', title: 'Erro', message: e?.response?.data?.message || 'Falha ao salvar' })
    } finally {
      setSalvando(false)
    }
  }

  const percAgente = (id: string | null) => vendedores.find((v) => v.value === id)?.comissao ?? 0

  return (
    <div>
      <Group justify="space-between" mb="xs">
        <Text size="xs" c="dimmed">
          Agentes carregados no orçamento deste cliente. % em branco usa o % do cadastro do agente; a linha de produto restringe o % àquela linha.
        </Text>
        <Group gap="xs">
          <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} disabled={carregando}
            onClick={() => { setLinhas((ls) => [...ls, { chave: ++seq, vendedorId: null, papel: 'V1', linhaProdutoId: null, percentual: null, ativo: true }]); setAlterado(true) }}>
            Incluir agente
          </Button>
          <Button size="xs" onClick={salvar} loading={salvando} disabled={!alterado || carregando}>Salvar agentes</Button>
        </Group>
      </Group>
      <Table striped withTableBorder verticalSpacing={4} fz="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Agente</Table.Th>
            <Table.Th w={190}>Papel</Table.Th>
            <Table.Th w={200}>Linha de produto</Table.Th>
            <Table.Th w={130}>% comissão</Table.Th>
            <Table.Th w={70}>Ativo</Table.Th>
            <Table.Th w={40} />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {linhas.length === 0 && (
            <Table.Tr>
              <Table.Td colSpan={6}>
                <Text size="sm" c="dimmed" ta="center" py="sm">{carregando ? 'Carregando…' : 'Nenhum agente vinculado a este cliente.'}</Text>
              </Table.Td>
            </Table.Tr>
          )}
          {linhas.map((l) => (
            <Table.Tr key={l.chave}>
              <Table.Td>
                <Select size="xs" data={vendedores} value={l.vendedorId} searchable placeholder="Escolha o agente" onChange={(v) => mudar(l.chave, { vendedorId: v })} />
              </Table.Td>
              <Table.Td>
                <Select size="xs" data={PAPEIS_AGENTE} value={l.papel} allowDeselect={false} onChange={(v) => mudar(l.chave, { papel: v || 'V' })} />
              </Table.Td>
              <Table.Td>
                <Select size="xs" data={linhasProduto} value={l.linhaProdutoId} clearable placeholder="Todas" onChange={(v) => mudar(l.chave, { linhaProdutoId: v })} />
              </Table.Td>
              <Table.Td>
                <NumberInput size="xs" min={0} max={100} decimalScale={4} decimalSeparator="," value={l.percentual ?? ''}
                  placeholder={`${percAgente(l.vendedorId).toLocaleString('pt-BR')} (agente)`}
                  onChange={(v) => mudar(l.chave, { percentual: typeof v === 'number' ? v : null })} />
              </Table.Td>
              <Table.Td>
                <Switch size="xs" checked={l.ativo} onChange={(e) => mudar(l.chave, { ativo: e.currentTarget.checked })} />
              </Table.Td>
              <Table.Td>
                <Tooltip label="Remover">
                  <ActionIcon size="sm" variant="subtle" color="red" onClick={() => { setLinhas((ls) => ls.filter((x) => x.chave !== l.chave)); setAlterado(true) }}>
                    <IconTrash size={14} />
                  </ActionIcon>
                </Tooltip>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {alterado && <Badge mt="xs" color="orange" variant="light">Alterações não salvas</Badge>}
    </div>
  )
}
