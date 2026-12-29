'use client'
/**
 * Cadastro do PIN de aprovação (6 dígitos) usado para assinar a conferência do cálculo.
 *
 * - Sem `usuarioId`: o próprio usuário cria/troca o PIN, confirmando a senha de login.
 * - Com `usuarioId`: o administrador define ou remove o PIN de outro usuário da empresa.
 *
 * É diferente do PIN do Checkout (apontamento de produção): os dois não se misturam.
 */
import { useEffect, useState } from 'react'
import { Alert, Button, Group, Modal, PasswordInput, PinInput, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconInfoCircle } from '@tabler/icons-react'
import { api } from '@/lib/api'

interface Props {
  opened: boolean
  onClose: () => void
  /** Administrador: id do usuário-alvo. Vazio = o próprio usuário. */
  usuarioId?: string
  nomeUsuario?: string
}

function mensagemDeErro(e: unknown, padrao: string): string {
  const m = (e as { response?: { data?: { message?: string } } }).response?.data?.message
  return m || padrao
}

export default function PinAprovacaoModal({ opened, onClose, usuarioId, nomeUsuario }: Props) {
  const admin = !!usuarioId
  const base = admin ? `/usuarios/${usuarioId}/pin-aprovacao` : '/usuarios/me/pin-aprovacao'
  const [definido, setDefinido] = useState<boolean | null>(null)
  const [pin, setPin] = useState('')
  const [senha, setSenha] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!opened) return
    setPin('')
    setSenha('')
    setDefinido(null)
    api.get(base)
      .then((r) => setDefinido(!!r.data?.definido))
      .catch(() => setDefinido(false))
  }, [opened, base])

  async function salvar() {
    setSalvando(true)
    try {
      await api.put(base, admin ? { pin } : { pin, senhaAtual: senha })
      notifications.show({ color: 'green', message: 'PIN de aprovação salvo.' })
      onClose()
    } catch (e) {
      notifications.show({ color: 'red', message: mensagemDeErro(e, 'Não foi possível salvar o PIN.') })
    } finally {
      setSalvando(false)
    }
  }

  async function remover() {
    setSalvando(true)
    try {
      await api.delete(base)
      notifications.show({ color: 'green', message: 'PIN de aprovação removido.' })
      onClose()
    } catch (e) {
      notifications.show({ color: 'red', message: mensagemDeErro(e, 'Não foi possível remover o PIN.') })
    } finally {
      setSalvando(false)
    }
  }

  const pronto = pin.length === 6 && (admin || senha.length > 0)

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      centered
      size="sm"
      title={admin ? `PIN de aprovação — ${nomeUsuario ?? 'usuário'}` : 'Meu PIN de aprovação'}
    >
      <Stack gap="md">
        <Alert variant="light" color="blue" icon={<IconInfoCircle size={16} />}>
          O PIN de 6 dígitos assina a conferência do cálculo no Orçamento. Não é o PIN do Checkout.
        </Alert>
        <Text size="sm" c="dimmed">
          {definido === null ? 'Verificando…' : definido ? 'Já existe um PIN cadastrado. Informe um novo para trocar.' : 'Nenhum PIN cadastrado ainda.'}
        </Text>
        <Stack gap={4} align="center">
          <Text size="sm" fw={500}>Novo PIN</Text>
          <PinInput length={6} type="number" mask value={pin} onChange={setPin} oneTimeCode aria-label="Novo PIN de 6 dígitos" />
        </Stack>
        {!admin && (
          <PasswordInput
            label="Sua senha de acesso"
            description="Confirme sua senha para criar ou trocar o PIN."
            value={senha}
            onChange={(e) => setSenha(e.currentTarget.value)}
          />
        )}
        <Group justify="space-between">
          {admin && definido ? (
            <Button variant="subtle" color="red" onClick={() => void remover()} loading={salvando}>Remover PIN</Button>
          ) : <span />}
          <Group gap="xs">
            <Button variant="default" onClick={onClose}>Cancelar</Button>
            <Button onClick={() => void salvar()} disabled={!pronto} loading={salvando}>Salvar PIN</Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  )
}
