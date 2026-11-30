'use client'

/**
 * Credencial de acesso às APIs da Receita Federal (apuração assistida da CBS).
 * O Client ID e o Client Secret são gerados pela empresa no serviço "Gerar Credencial de Acesso"
 * (servicos.receitafederal.gov.br ou consumo.tributos.gov.br). O secret é gravado criptografado e nunca volta
 * para a tela. Gravado à parte do "Salvar" da empresa.
 */
import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Collapse, Group, Paper, PasswordInput, Stack, Text, TextInput } from '@mantine/core'
import { IconPlugConnected } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

interface Status {
  configurada: boolean
  clientIdMascarado: string | null
  urlToken: string
  urlBase: string
}

const URL = '/fiscal/reforma-tributaria/fisco/credencial'

export function CredencialReceitaSecao() {
  const [st, setSt] = useState<Status | null>(null)
  const [clientId, setClientId] = useState('')
  const [secret, setSecret] = useState('')
  const [urlToken, setUrlToken] = useState('')
  const [urlBase, setUrlBase] = useState('')
  const [avancado, setAvancado] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [testando, setTestando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<Status>(URL)
      .then((r) => {
        setSt(r.data)
        setUrlToken(r.data.urlToken)
        setUrlBase(r.data.urlBase)
      })
      .catch((e) => setErro(e?.response?.data?.message || 'Não foi possível carregar a credencial da Receita'))
  }, [])

  const salvar = async () => {
    setSalvando(true)
    try {
      const { data } = await api.put<Status>(URL, { clientId, secret: secret || null, urlToken, urlBase })
      setSt(data)
      setSecret('')
      notifications.show({ title: 'Credencial gravada', message: 'Use "Testar conexão" para conferir', color: 'green' })
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao gravar', color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  const testar = async () => {
    setTestando(true)
    try {
      await api.post(`${URL}/testar`)
      notifications.show({ title: 'Conexão com a Receita OK', message: 'A credencial foi aceita', color: 'green' })
    } catch (e: any) {
      notifications.show({ title: 'Falha na conexão', message: e?.response?.data?.message || 'A Receita recusou a credencial', color: 'red' })
    } finally {
      setTestando(false)
    }
  }

  const remover = async () => {
    try {
      const { data } = await api.delete<Status>(URL)
      setSt(data)
      setClientId('')
      notifications.show({ title: 'Credencial removida', message: '', color: 'blue' })
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao remover', color: 'red' })
    }
  }

  if (erro) return <Alert color="red">{erro}</Alert>
  if (!st) return null

  return (
    <Paper withBorder p="md">
      <Stack gap="sm">
        <Group justify="space-between">
          <div>
            <Text fw={600}>Credencial da Receita Federal (apuração assistida da CBS)</Text>
            <Text size="xs" c="dimmed">
              Gere em servicos.receitafederal.gov.br ou consumo.tributos.gov.br → &quot;Gerar Credencial de Acesso&quot;, com o
              certificado da empresa (matriz).
            </Text>
          </div>
          <Badge color={st.configurada ? 'green' : 'gray'} variant="light">
            {st.configurada ? `Configurada (${st.clientIdMascarado})` : 'Não configurada'}
          </Badge>
        </Group>
        <Group grow align="flex-end">
          <TextInput label="Client ID" placeholder={st.clientIdMascarado ?? 'Cole o Client ID'} value={clientId} onChange={(e) => setClientId(e.currentTarget.value)} />
          <PasswordInput
            label="Client Secret"
            placeholder={st.configurada ? 'Deixe em branco para manter o atual' : 'Cole o Client Secret'}
            value={secret}
            onChange={(e) => setSecret(e.currentTarget.value)}
          />
        </Group>
        <Text size="xs" c="blue" style={{ cursor: 'pointer' }} onClick={() => setAvancado((v) => !v)}>
          {avancado ? 'Ocultar endereços' : 'Endereços da Receita (só alterar se a Receita mudar)'}
        </Text>
        <Collapse in={avancado}>
          <Group grow>
            <TextInput label="URL do token" value={urlToken} onChange={(e) => setUrlToken(e.currentTarget.value)} />
            <TextInput label="URL das APIs" value={urlBase} onChange={(e) => setUrlBase(e.currentTarget.value)} />
          </Group>
        </Collapse>
        <Group justify="flex-end">
          {st.configurada && <Button variant="subtle" color="red" onClick={() => void remover()}>Remover</Button>}
          <Button variant="light" leftSection={<IconPlugConnected size={16} />} disabled={!st.configurada} loading={testando} onClick={() => void testar()}>
            Testar conexão
          </Button>
          <Button onClick={() => void salvar()} loading={salvando} disabled={!clientId.trim() || (!st.configurada && !secret.trim())}>
            Gravar credencial
          </Button>
        </Group>
      </Stack>
    </Paper>
  )
}
