'use client'
import { useEffect, useState } from 'react'
import {
  Title, Stack, Table, Group, Text, Loader, Center, Modal, TextInput, ActionIcon, Badge, Button, Select, Alert, Tooltip,
} from '@mantine/core'
import { IconKey, IconInfoCircle, IconWand } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

/**
 * Operadores do Checkout (spec checkout-perfil-operacional).
 * Liga o Perfil Operacional ao funcionário e cria/redefine o login com SENHA TEMPORÁRIA:
 * no primeiro acesso o operador é obrigado a trocá-la. O login serve também para o coletor.
 */

interface Operador {
  id: string
  nome: string
  codigo: number
  matricula: string
  status: boolean
  perfilOperacionalId: string | null
  login: { email: string; senhaTemporaria: boolean; ativo: boolean; perfilUsuario: string } | null
}
interface PerfilResumo { id: string; nome: string; setor: string; status: boolean }

function gerarSenhaTemporaria() {
  // Sem caracteres ambíguos (0/O, 1/l/I) para ditar ou digitar no tablet.
  const alfabeto = 'abcdefghjkmnpqrstuvwxyz23456789'
  const bytes = new Uint32Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join('')
}

export default function OperadoresPage() {
  useEffect(() => { document.title = 'PCP - Operadores' }, [])
  const [operadores, setOperadores] = useState<Operador[]>([])
  const [perfis, setPerfis] = useState<PerfilResumo[]>([])
  const [loading, setLoading] = useState(true)
  const [alvo, setAlvo] = useState<Operador | null>(null)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [senhaCriada, setSenhaCriada] = useState<string | null>(null)

  async function carregar() {
    setLoading(true)
    try {
      const [o, p] = await Promise.all([api.get('/pcp/perfis-operacionais/funcionarios'), api.get('/pcp/perfis-operacionais')])
      setOperadores(Array.isArray(o.data) ? o.data : [])
      setPerfis(Array.isArray(p.data) ? p.data : [])
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao carregar', color: 'red' })
    } finally { setLoading(false) }
  }
  useEffect(() => { carregar() }, [])

  async function mudarPerfil(op: Operador, perfilId: string | null) {
    try {
      await api.put(`/pcp/perfis-operacionais/funcionarios/${op.id}`, { perfilId })
      notifications.show({ title: 'Perfil atualizado', message: op.nome, color: 'green' })
      carregar()
    } catch (err: any) {
      const msg = err?.response?.status === 403 ? 'Apenas administradores podem alterar perfis' : err?.response?.data?.message || 'Falha ao salvar'
      notifications.show({ title: 'Erro', message: msg, color: 'red' })
    }
  }

  function abrirLogin(op: Operador) {
    setAlvo(op)
    setEmail(op.login?.email ?? '')
    setSenha(gerarSenhaTemporaria())
    setSenhaCriada(null)
  }

  async function salvarLogin() {
    if (!alvo) return
    setSalvando(true)
    try {
      await api.put(`/pcp/perfis-operacionais/funcionarios/${alvo.id}/credencial`, {
        email: email.trim() || undefined,
        senhaTemporaria: senha,
      })
      setSenhaCriada(senha)
      carregar()
    } catch (err: any) {
      const msg = err?.response?.status === 403 ? 'Apenas administradores podem criar logins' : err?.response?.data?.message || 'Falha ao salvar'
      notifications.show({ title: 'Erro', message: msg, color: 'red' })
    } finally { setSalvando(false) }
  }

  const opcoesPerfil = perfis.filter((p) => p.status).map((p) => ({ value: p.id, label: `${p.nome} (${p.setor})` }))

  return (
    <Stack gap="md">
      <div>
        <Title order={3}>Operadores do Checkout</Title>
        <Text size="sm" c="dimmed">
          Escolha o perfil de cada funcionário e crie o login dele. A senha definida aqui é temporária: o operador troca no primeiro acesso.
        </Text>
      </div>

      {loading ? <Center py="xl"><Loader /></Center> : (
        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Funcionário</Table.Th>
              <Table.Th style={{ minWidth: 220 }}>Perfil operacional</Table.Th>
              <Table.Th>Login</Table.Th>
              <Table.Th>Situação da senha</Table.Th>
              <Table.Th></Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {operadores.map((op) => (
              <Table.Tr key={op.id} style={op.status ? undefined : { opacity: 0.55 }}>
                <Table.Td>
                  <Text fw={600}>{op.nome}</Text>
                  <Text size="xs" c="dimmed">Matrícula {op.matricula}{op.status ? '' : ' · inativo'}</Text>
                </Table.Td>
                <Table.Td>
                  <Select
                    data={opcoesPerfil}
                    value={op.perfilOperacionalId}
                    onChange={(v) => mudarPerfil(op, v)}
                    placeholder="Sem perfil"
                    clearable
                    size="xs"
                    disabled={!op.status}
                  />
                </Table.Td>
                <Table.Td>{op.login?.email ?? <Text span c="dimmed">Sem login</Text>}</Table.Td>
                <Table.Td>
                  {op.login
                    ? <Badge color={op.login.senhaTemporaria ? 'orange' : 'green'} variant="light">{op.login.senhaTemporaria ? 'Temporária' : 'Definitiva'}</Badge>
                    : '—'}
                </Table.Td>
                <Table.Td>
                  <Tooltip label={op.perfilOperacionalId ? (op.login ? 'Redefinir senha' : 'Criar login') : 'Escolha o perfil antes'}>
                    <ActionIcon variant="subtle" disabled={!op.perfilOperacionalId || !op.status} onClick={() => abrirLogin(op)} aria-label="Login">
                      <IconKey size={16} />
                    </ActionIcon>
                  </Tooltip>
                </Table.Td>
              </Table.Tr>
            ))}
            {operadores.length === 0 && (
              <Table.Tr><Table.Td colSpan={5}><Text ta="center" c="dimmed" py="md">Nenhum funcionário cadastrado</Text></Table.Td></Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      )}

      <Modal
        opened={!!alvo}
        onClose={() => setAlvo(null)}
        title={`${alvo?.login ? 'Redefinir senha' : 'Criar login'} — ${alvo?.nome ?? ''}`}
        centered
        closeOnClickOutside={false}
      >
        {senhaCriada ? (
          <Stack gap="md">
            <Alert icon={<IconInfoCircle size={16} />} color="green" variant="light">
              Login salvo. Entregue ao operador agora: esta senha não será mostrada de novo e ele vai trocá-la no primeiro acesso.
            </Alert>
            <TextInput label="Usuário (e-mail)" value={email || alvo?.login?.email || ''} readOnly />
            <TextInput label="Senha temporária" value={senhaCriada} readOnly onFocus={(e) => e.currentTarget.select()} />
            <Button onClick={() => setAlvo(null)} fullWidth>Concluir</Button>
          </Stack>
        ) : (
          <Stack gap="md">
            <TextInput
              label="Usuário (e-mail)"
              description={alvo?.login ? 'Deixe como está para manter o login atual.' : 'Será o login do operador, no Checkout e no coletor.'}
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
              placeholder="joao@empresa.com.br"
              required={!alvo?.login}
            />
            <TextInput
              label="Senha temporária"
              description="Mínimo de 6 caracteres. O operador será obrigado a trocá-la no primeiro login."
              value={senha}
              onChange={(e) => setSenha(e.currentTarget.value)}
              rightSection={
                <Tooltip label="Gerar senha">
                  <ActionIcon variant="subtle" onClick={() => setSenha(gerarSenhaTemporaria())} aria-label="Gerar senha"><IconWand size={16} /></ActionIcon>
                </Tooltip>
              }
            />
            <Button onClick={salvarLogin} loading={salvando} disabled={senha.length < 6 || (!alvo?.login && !email.trim())} fullWidth>
              Salvar
            </Button>
          </Stack>
        )}
      </Modal>
    </Stack>
  )
}
