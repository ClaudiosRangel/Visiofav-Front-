'use client'

/**
 * Modal global de autorização do financeiro: motivo, credenciais de um
 * responsável ou confirmação de possível pagamento duplicado. Aberto pelo
 * interceptor (`lib/autorizacao-financeira.ts`); a requisição original é
 * refeita com o que for informado aqui.
 */
import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Group, Modal, PasswordInput, Stack, Table, Text, Textarea, TextInput } from '@mantine/core'
import { IconAlertTriangle, IconLock } from '@tabler/icons-react'
import {
  registrarAutorizacaoFinanceira,
  type PedidoAutorizacao,
  type RespostaAutorizacao,
} from '@/lib/autorizacao-financeira'

const brl = (v: number | string) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const data = (v: string) => (v ? new Date(v).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '')

export default function AutorizacaoFinanceiraModal() {
  const [pedido, setPedido] = useState<PedidoAutorizacao | null>(null)
  const [motivo, setMotivo] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const resolver = useRef<{ ok: (r: RespostaAutorizacao) => void; cancelar: () => void } | null>(null)

  useEffect(
    () =>
      registrarAutorizacaoFinanceira(
        (p) =>
          new Promise<RespostaAutorizacao>((ok, cancelar) => {
            setPedido(p)
            setSenha('')
            resolver.current = { ok, cancelar: () => cancelar(new Error('cancelado')) }
          }),
      ),
    [],
  )

  const fechar = () => {
    resolver.current?.cancelar()
    resolver.current = null
    setPedido(null)
  }

  const confirmar = () => {
    if (!pedido) return
    const r: RespostaAutorizacao =
      pedido.tipo === 'DUPLICIDADE'
        ? { confirmarDuplicidade: true, ...(motivo.trim() ? { motivo: motivo.trim() } : {}) }
        : { motivo: motivo.trim(), ...(pedido.tipo === 'AUTORIZACAO' && email ? { autorizacao: { email: email.trim(), senha } } : {}) }
    resolver.current?.ok(r)
    resolver.current = null
    setPedido(null)
  }

  const motivoOk = motivo.trim().length >= 5
  const podeConfirmar =
    pedido?.tipo === 'DUPLICIDADE' ? true : pedido?.tipo === 'AUTORIZACAO' ? motivoOk && (!email || senha.length > 0) : motivoOk

  return (
    <Modal
      opened={!!pedido}
      onClose={fechar}
      title={
        <Group gap={6}>
          {pedido?.tipo === 'DUPLICIDADE' ? <IconAlertTriangle size={18} /> : <IconLock size={18} />}
          <Text fw={600}>
            {pedido?.tipo === 'DUPLICIDADE' ? 'Possível pagamento em duplicidade' : pedido?.tipo === 'AUTORIZACAO' ? 'Autorização necessária' : 'Motivo obrigatório'}
          </Text>
        </Group>
      }
      size={pedido?.tipo === 'DUPLICIDADE' ? 'lg' : 'md'}
      zIndex={400}
    >
      {pedido && (
        <Stack>
          <Alert color={pedido.recusado ? 'red' : pedido.tipo === 'DUPLICIDADE' ? 'yellow' : 'blue'} variant="light">
            {pedido.recusado ? 'Autorização recusada. Confira o e-mail e a senha do responsável.' : pedido.mensagem}
          </Alert>

          {pedido.tipo === 'DUPLICIDADE' && (
            <>
              <Table striped withTableBorder fz="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Título existente</Table.Th>
                    <Table.Th>Vencimento</Table.Th>
                    <Table.Th ta="right">Valor</Table.Th>
                    <Table.Th>Situação</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {(pedido.possiveisDuplicados ?? []).map((d) => (
                    <Table.Tr key={d.id}>
                      <Table.Td>{d.descricao}</Table.Td>
                      <Table.Td>{data(d.dataVencimento)}</Table.Td>
                      <Table.Td ta="right">{brl(d.valor)}</Table.Td>
                      <Table.Td>{d.status}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
              <Text size="sm" c="dimmed">Se não for o mesmo pagamento, confirme para lançar mesmo assim.</Text>
            </>
          )}

          {pedido.tipo !== 'DUPLICIDADE' && (
            <Textarea
              label="Motivo"
              description="Fica registrado no histórico do título (mínimo 5 caracteres)"
              value={motivo}
              onChange={(e) => setMotivo(e.currentTarget.value)}
              autosize
              minRows={2}
              maxLength={300}
              data-autofocus
            />
          )}

          {pedido.tipo === 'AUTORIZACAO' && (
            <>
              <Text size="sm" c="dimmed">
                Operação concluída só pode ser desfeita com a liberação de um responsável (administrador ou supervisor), diferente de quem está
                pedindo. Administradores não precisam informar credenciais.
              </Text>
              <TextInput label="E-mail do responsável" value={email} onChange={(e) => setEmail(e.currentTarget.value)} autoComplete="off" />
              <PasswordInput label="Senha do responsável" value={senha} onChange={(e) => setSenha(e.currentTarget.value)} autoComplete="new-password" />
            </>
          )}

          <Group justify="flex-end">
            <Button variant="default" onClick={fechar}>Cancelar</Button>
            <Button onClick={confirmar} disabled={!podeConfirmar} color={pedido.tipo === 'DUPLICIDADE' ? 'yellow' : undefined}>
              {pedido.tipo === 'DUPLICIDADE' ? 'Lançar mesmo assim' : 'Confirmar'}
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  )
}
