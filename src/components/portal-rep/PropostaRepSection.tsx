'use client'

/**
 * Proposta comercial no Portal do Representante: aparece quando o Comercial libera a proposta.
 * O representante vê/baixa o PDF e encaminha ao cliente por e-mail (o PDF vai anexo, enviado
 * pelo e-mail da empresa e com resposta para ele) ou copia o texto pronto para o WhatsApp.
 */
import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Card, CopyButton, Group, Modal, Stack, Text, Textarea, TextInput, ThemeIcon } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconBrandWhatsapp, IconCheck, IconCopy, IconFileTypePdf, IconMail, IconSend } from '@tabler/icons-react'
import { portalRepApi } from '@/data/hooks/portal-rep-app/portal-rep-api'
import { formatarMoeda } from './formatters'

interface PropostaRep {
  liberada: boolean
  liberadaEm?: string | null
  numero?: number
  clienteNome?: string
  clienteEmail?: string | null
  valorTotal?: number | null
  url?: string
  texto?: string
}

export default function PropostaRepSection({ solicitacaoId }: { solicitacaoId: string }) {
  const [dados, setDados] = useState<PropostaRep | null>(null)
  const [abrindo, setAbrindo] = useState(false)
  const [modal, setModal] = useState(false)
  const [email, setEmail] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [enviando, setEnviando] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const { data } = await portalRepApi.get<PropostaRep>(`/solicitacoes-orcamento/${solicitacaoId}/proposta`)
      setDados(data)
    } catch {
      setDados(null)
    }
  }, [solicitacaoId])

  useEffect(() => { void carregar() }, [carregar])

  if (!dados?.liberada) return null

  const verPdf = async () => {
    setAbrindo(true)
    try {
      const { data } = await portalRepApi.get(`/solicitacoes-orcamento/${solicitacaoId}/proposta.pdf`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch {
      notifications.show({ message: 'Não foi possível abrir a proposta.', color: 'red' })
    } finally { setAbrindo(false) }
  }

  const abrirEmail = () => {
    setEmail(dados.clienteEmail ?? '')
    setMensagem(dados.texto ?? '')
    setModal(true)
  }

  const enviar = async () => {
    if (!email.trim()) { notifications.show({ message: 'Informe o e-mail do cliente.', color: 'red' }); return }
    setEnviando(true)
    try {
      const { data } = await portalRepApi.post(`/solicitacoes-orcamento/${solicitacaoId}/proposta/enviar-email`, {
        destinatario: email.trim(), mensagem: mensagem.trim() || undefined,
      })
      notifications.show({ message: data?.message || 'Proposta enviada ao cliente.', color: 'green' })
      setModal(false)
    } catch (e: any) {
      notifications.show({ message: e?.response?.data?.message || 'Não foi possível enviar.', color: 'red' })
    } finally { setEnviando(false) }
  }

  const texto = dados.texto ?? ''

  return (
    <Card padding="md" withBorder style={{ borderLeft: '4px solid var(--mantine-color-green-6)' }}>
      <Stack gap="sm">
        <Group justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <ThemeIcon size={38} radius="md" variant="light" color="green"><IconFileTypePdf size={22} /></ThemeIcon>
            <div>
              <Text fw={700}>Proposta comercial nº {dados.numero}</Text>
              <Text size="xs" c="dimmed">
                Liberada pelo Comercial{dados.liberadaEm ? ` em ${new Date(dados.liberadaEm).toLocaleDateString('pt-BR')}` : ''}. Encaminhe ao cliente.
              </Text>
            </div>
          </Group>
          {dados.valorTotal != null && <Badge size="lg" color="green" variant="light">{formatarMoeda(dados.valorTotal)}</Badge>}
        </Group>

        <Group gap="xs" wrap="wrap">
          <Button size="sm" variant="light" leftSection={<IconFileTypePdf size={16} />} loading={abrindo} onClick={() => void verPdf()}>
            Ver PDF
          </Button>
          <Button size="sm" color="green" leftSection={<IconMail size={16} />} onClick={abrirEmail}>
            Enviar por e-mail
          </Button>
          <Button size="sm" variant="light" color="green" leftSection={<IconBrandWhatsapp size={16} />}
            component="a" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">
            WhatsApp
          </Button>
          <CopyButton value={texto}>
            {({ copied, copy }) => (
              <Button size="sm" variant="subtle" leftSection={copied ? <IconCheck size={16} /> : <IconCopy size={16} />} onClick={copy}>
                {copied ? 'Texto copiado' : 'Copiar texto'}
              </Button>
            )}
          </CopyButton>
        </Group>

        <Text size="xs" c="dimmed" style={{ whiteSpace: 'pre-wrap' }}>{texto}</Text>
      </Stack>

      <Modal opened={modal} onClose={() => setModal(false)} title="Enviar proposta ao cliente" centered size="lg">
        <Stack gap="sm">
          <TextInput label="E-mail do cliente" type="email" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
          <Textarea label="Mensagem" autosize minRows={6} value={mensagem} onChange={(e) => setMensagem(e.currentTarget.value)}
            description="O PDF vai anexo. Se o cliente responder, a resposta chega no seu e-mail." />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModal(false)}>Cancelar</Button>
            <Button color="green" leftSection={<IconSend size={16} />} loading={enviando} onClick={() => void enviar()}>Enviar</Button>
          </Group>
        </Stack>
      </Modal>
    </Card>
  )
}
