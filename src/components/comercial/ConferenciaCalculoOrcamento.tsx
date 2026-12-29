'use client'
/**
 * Conferência do cálculo na tela do Orçamento (depois do aceite do cliente).
 *
 * - Sem pedido de conferência: não mostra nada.
 * - Comercial pediu: aviso "Conferir cálculo" e o botão "Conferido", que pede o PIN de aprovação.
 * - Já conferido: aviso verde com quem conferiu e quando.
 * Se o total do orçamento mudar depois de conferido, volta a pedir a conferência.
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Group, Modal, PinInput, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconAlertTriangle, IconCircleCheck, IconKey } from '@tabler/icons-react'
import { api } from '@/lib/api'
import PinAprovacaoModal from './PinAprovacaoModal'

interface Conferencia {
  situacao: 'EM_CONFERENCIA' | 'CONCLUIDA' | null
  invalidada: boolean
  solicitadaEm: string | null
  conferidoEm: string | null
  conferidoPorNome: string | null
  exigida: boolean
  podeConferir: boolean
  possuiPin: boolean
  localCadastroPin: string
}

interface Props {
  orcamentoId: string
  /** Muda quando o orçamento é recalculado (ex.: valor total), para reler a situação. */
  refreshKey?: string | number | null
  onChanged?: () => void
}

function quando(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export default function ConferenciaCalculoOrcamento({ orcamentoId, refreshKey, onChanged }: Props) {
  const [dados, setDados] = useState<Conferencia | null>(null)
  const [pinAberto, setPinAberto] = useState(false)
  const [cadastroPinAberto, setCadastroPinAberto] = useState(false)
  const [pin, setPin] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(() => {
    api.get(`/orcamento-grafico/comercial/orcamentos/${orcamentoId}/conferencia-calculo`)
      .then((r) => setDados(r.data as Conferencia))
      .catch(() => setDados(null))
  }, [orcamentoId])

  useEffect(() => { carregar() }, [carregar, refreshKey])

  async function conferir() {
    setEnviando(true)
    setErro(null)
    try {
      await api.post(`/orcamento-grafico/comercial/orcamentos/${orcamentoId}/conferencia-calculo/conferir`, { pin })
      notifications.show({ color: 'green', message: 'Cálculo conferido. O pedido já pode voltar ao Comercial para efetivar.' })
      setPinAberto(false)
      setPin('')
      carregar()
      onChanged?.()
    } catch (e) {
      const m = (e as { response?: { data?: { message?: string } } }).response?.data?.message
      setErro(m || 'Não foi possível conferir o cálculo.')
      setPin('')
    } finally {
      setEnviando(false)
    }
  }

  if (!dados || !dados.situacao) return null

  if (dados.situacao === 'CONCLUIDA') {
    return (
      <Alert color="green" variant="light" icon={<IconCircleCheck size={18} />} title="Cálculo conferido">
        Conferido por {dados.conferidoPorNome ?? 'orçamentista'} em {quando(dados.conferidoEm)}. O pedido pode ser efetivado pelo Comercial.
      </Alert>
    )
  }

  return (
    <>
      <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={18} />} title="Conferir cálculo">
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Text size="sm">
            {dados.invalidada
              ? 'O orçamento foi alterado depois da conferência. Confira o cálculo de novo.'
              : `O Comercial pediu a conferência do cálculo${dados.solicitadaEm ? ` em ${quando(dados.solicitadaEm)}` : ''}.`}
            {!dados.podeConferir && ' Somente quem fez o cálculo ou um orçamentista com permissão pode conferir.'}
          </Text>
          {dados.podeConferir && (
            <Button
              color="green"
              leftSection={<IconCircleCheck size={16} />}
              onClick={() => { setErro(null); setPin(''); setPinAberto(true) }}
            >
              Conferido
            </Button>
          )}
        </Group>
      </Alert>

      <Modal opened={pinAberto} onClose={() => setPinAberto(false)} title="Confirmar conferência do cálculo" centered size="sm">
        {!dados.possuiPin ? (
          <Stack gap="md">
            <Alert color="blue" variant="light" icon={<IconKey size={16} />}>
              Você ainda não tem PIN de aprovação. Cadastre pelo menu do seu usuário (ícone no canto superior direito → PIN de aprovação),
              ou peça ao administrador em {dados.localCadastroPin}.
            </Alert>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setPinAberto(false)}>Fechar</Button>
              <Button leftSection={<IconKey size={16} />} onClick={() => { setPinAberto(false); setCadastroPinAberto(true) }}>
                Cadastrar meu PIN
              </Button>
            </Group>
          </Stack>
        ) : (
          <Stack gap="md" align="center">
            <Text size="sm" ta="center">Digite seu PIN de aprovação (6 dígitos) para assinar a conferência.</Text>
            <PinInput
              length={6}
              type="number"
              mask
              autoFocus
              value={pin}
              onChange={setPin}
              onComplete={() => { void conferir() }}
              error={!!erro}
              aria-label="PIN de aprovação"
            />
            {erro && <Text size="sm" c="red" ta="center">{erro}</Text>}
            <Group justify="flex-end" w="100%">
              <Button variant="default" onClick={() => setPinAberto(false)}>Cancelar</Button>
              <Button onClick={() => void conferir()} disabled={pin.length !== 6} loading={enviando}>Confirmar</Button>
            </Group>
          </Stack>
        )}
      </Modal>

      <PinAprovacaoModal
        opened={cadastroPinAberto}
        onClose={() => { setCadastroPinAberto(false); carregar() }}
      />
    </>
  )
}
