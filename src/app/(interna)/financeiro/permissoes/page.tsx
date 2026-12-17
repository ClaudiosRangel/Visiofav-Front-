'use client'

/**
 * Permissões por ação no financeiro (só administradores). Usuário sem
 * configuração tem tudo liberado; ao salvar, passa a valer só o que foi
 * marcado. Operações sensíveis continuam pedindo a senha de um responsável.
 */
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Badge, Button, Card, Checkbox, Group, Stack, Table, Text, Title, Tooltip } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { api } from '@/lib/api'

interface Dados {
  acoes: Array<{ codigo: string; rotulo: string }>
  usuarios: Array<{ id: string; nome: string; email: string; perfil: string; ativo: boolean; acoes: string[]; configurado: boolean; admin: boolean }>
}

export default function PermissoesFinanceiroPage() {
  useModuloGuard('FINANCEIRO')
  useEffect(() => { document.title = 'Vizor - Financeiro - Permissões' }, [])
  const qc = useQueryClient()
  const q = useQuery<Dados>({ queryKey: ['fin-permissoes'], queryFn: async () => (await api.get('/financeiro/controle/permissoes/usuarios')).data })
  const [editado, setEditado] = useState<Record<string, string[]>>({})
  const [salvando, setSalvando] = useState<string | null>(null)

  const acoesDe = (u: Dados['usuarios'][number]) => editado[u.id] ?? u.acoes
  const alternar = (u: Dados['usuarios'][number], acao: string) => {
    const atual = acoesDe(u)
    setEditado({ ...editado, [u.id]: atual.includes(acao) ? atual.filter((a) => a !== acao) : [...atual, acao] })
  }
  const salvar = async (usuarioId: string, acoes: string[] | null) => {
    setSalvando(usuarioId)
    try {
      await api.put(`/financeiro/controle/permissoes/${usuarioId}`, { acoes })
      const { [usuarioId]: _, ...resto } = editado
      setEditado(resto)
      notifications.show({ color: 'green', message: acoes === null ? 'Voltou ao padrão (tudo liberado)' : 'Permissões salvas' })
      qc.invalidateQueries({ queryKey: ['fin-permissoes'] })
    } catch (e: any) {
      notifications.show({ color: 'red', message: e?.response?.data?.message ?? 'Falha ao salvar' })
    } finally {
      setSalvando(null)
    }
  }

  return (
    <Stack>
      <div>
        <Text size="sm" c="dimmed">Início / Financeiro / Permissões</Text>
        <Title order={3}>Permissões do financeiro por ação</Title>
      </div>
      <Alert variant="light">
        Separe as funções: quem lança não precisa ser quem paga, e quem paga não precisa poder estornar. Usuário sem configuração tem tudo
        liberado. Administradores sempre podem tudo. Estorno, exclusão e desfazer conciliação continuam pedindo a senha de um responsável.
      </Alert>
      {q.error && <Alert color="red">{(q.error as any)?.response?.data?.message ?? 'Sem acesso'}</Alert>}
      {q.data && (
        <Card withBorder style={{ overflowX: 'auto' }}>
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Usuário</Table.Th>
                {q.data.acoes.map((a) => <Table.Th key={a.codigo} style={{ fontSize: 11, maxWidth: 90 }}>{a.rotulo}</Table.Th>)}
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {q.data.usuarios.filter((u) => u.ativo).map((u) => {
                const acoes = acoesDe(u)
                return (
                  <Table.Tr key={u.id}>
                    <Table.Td>
                      <Text size="sm" fw={500}>{u.nome}</Text>
                      <Text size="xs" c="dimmed">{u.email}</Text>
                      {u.admin ? <Badge size="xs">administrador</Badge> : !u.configurado && <Badge size="xs" color="gray">padrão: tudo</Badge>}
                    </Table.Td>
                    {q.data!.acoes.map((a) => (
                      <Table.Td key={a.codigo}>
                        <Checkbox checked={u.admin || acoes.includes(a.codigo)} disabled={u.admin} onChange={() => alternar(u, a.codigo)} />
                      </Table.Td>
                    ))}
                    <Table.Td>
                      {!u.admin && (
                        <Group gap={4} wrap="nowrap">
                          <Button size="xs" disabled={!editado[u.id]} loading={salvando === u.id} onClick={() => salvar(u.id, acoes)}>Salvar</Button>
                          {u.configurado && (
                            <Tooltip label="Remove a configuração: tudo liberado">
                              <Button size="xs" variant="subtle" onClick={() => salvar(u.id, null)}>Padrão</Button>
                            </Tooltip>
                          )}
                        </Group>
                      )}
                    </Table.Td>
                  </Table.Tr>
                )
              })}
            </Table.Tbody>
          </Table>
        </Card>
      )}
    </Stack>
  )
}
