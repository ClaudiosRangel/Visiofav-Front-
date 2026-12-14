'use client'

import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Checkbox, Group, Stack, Table, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconDeviceFloppy, IconInfoCircle } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { Carregando, carregarAcessoGerencial, CartaoSecao, GerencialCabecalho, SemAcesso, useAcessoTela, Vazio } from '../_componentes/gerencial-ui'

interface Usuario { id: string; nome: string; email: string; perfil: string; ativo: boolean; telas: string[] }

const TELAS: Array<{ id: string; rotulo: string }> = [
  { id: 'executiva', rotulo: 'Visão Executiva' },
  { id: 'comercial', rotulo: 'Comercial' },
  { id: 'rentabilidade', rotulo: 'Rentabilidade' },
  { id: 'producao-orcado', rotulo: 'Produção × Orçado' },
  { id: 'producao', rotulo: 'Produção' },
  { id: 'financeiro', rotulo: 'Financeiro' },
  { id: 'alertas', rotulo: 'Alertas' },
]

function ehAdmin(perfil: string) {
  return perfil === 'ADMIN' || perfil === 'SUPER_ADMIN'
}

export default function GerencialPermissoesPage() {
  useEffect(() => { document.title = 'Vizor - Gerencial - Permissões' }, [])
  const acesso = useAcessoTela('permissoes')
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [alterados, setAlterados] = useState<Set<string>>(new Set())
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(() => {
    setCarregando(true)
    api.get<{ usuarios: Usuario[] }>('/gerencial/permissoes/usuarios')
      .then((r) => { setUsuarios(r.data.usuarios); setAlterados(new Set()) })
      .catch(() => notifications.show({ color: 'red', title: 'Erro', message: 'Não foi possível carregar os usuários.' }))
      .finally(() => setCarregando(false))
  }, [])

  useEffect(() => { if (acesso.estado === 'liberado') carregar() }, [acesso.estado, carregar])

  if (acesso.estado === 'carregando') return <Carregando />
  if (acesso.estado === 'negado') return <SemAcesso />

  function alternar(usuarioId: string, tela: string) {
    setUsuarios((lista) => lista.map((u) => {
      if (u.id !== usuarioId) return u
      const tem = u.telas.includes(tela)
      return { ...u, telas: tem ? u.telas.filter((t) => t !== tela) : [...u.telas, tela] }
    }))
    setAlterados((s) => new Set(s).add(usuarioId))
  }

  async function salvar() {
    setSalvando(true)
    try {
      for (const id of alterados) {
        const u = usuarios.find((x) => x.id === id)
        if (!u || ehAdmin(u.perfil)) continue
        await api.put(`/gerencial/permissoes/${id}`, { telas: u.telas })
      }
      notifications.show({ color: 'teal', title: 'Permissões salvas', message: 'As telas liberadas foram atualizadas.' })
      carregarAcessoGerencial(true)
      carregar()
    } catch {
      notifications.show({ color: 'red', title: 'Erro', message: 'Não foi possível salvar as permissões.' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Stack gap="md">
      <GerencialCabecalho
        titulo="Permissões"
        subtitulo="Quais telas do Gerencial cada usuário pode ver."
        acoes={<Button size="xs" leftSection={<IconDeviceFloppy size={14} />} onClick={salvar} loading={salvando} disabled={alterados.size === 0}>Salvar</Button>}
      />

      <Alert variant="light" color="blue" icon={<IconInfoCircle size={16} />}>
        <Text size="sm">
          Aqui aparecem os usuários que receberam o módulo Gerencial em Configurador → Usuários. Administradores veem todas as telas.
          A tela de Metas e esta tela de Permissões são só de administradores.
        </Text>
      </Alert>

      {carregando ? <Carregando /> : (
        <CartaoSecao titulo="Usuários com o módulo Gerencial">
          {usuarios.length === 0 ? <Vazio texto="Nenhum usuário com o módulo Gerencial. Libere em Configurador → Usuários." /> : (
            <Table.ScrollContainer minWidth={900}>
              <Table striped verticalSpacing={6}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Usuário</Table.Th>
                    {TELAS.map((t) => <Table.Th key={t.id} ta="center">{t.rotulo}</Table.Th>)}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {usuarios.map((u) => {
                    const admin = ehAdmin(u.perfil)
                    return (
                      <Table.Tr key={u.id}>
                        <Table.Td>
                          <Group gap={6}>
                            <Text size="sm" fw={500}>{u.nome}</Text>
                            {admin && <Badge size="xs" variant="light" color="violet">administrador</Badge>}
                            {!u.ativo && <Badge size="xs" variant="light" color="gray">inativo</Badge>}
                          </Group>
                          <Text size="xs" c="dimmed">{u.email}</Text>
                        </Table.Td>
                        {TELAS.map((t) => (
                          <Table.Td key={t.id} ta="center">
                            <Group justify="center">
                              <Checkbox
                                checked={admin || u.telas.includes(t.id)}
                                disabled={admin}
                                onChange={() => alternar(u.id, t.id)}
                                aria-label={`${t.rotulo} para ${u.nome}`}
                              />
                            </Group>
                          </Table.Td>
                        ))}
                      </Table.Tr>
                    )
                  })}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
        </CartaoSecao>
      )}
    </Stack>
  )
}
