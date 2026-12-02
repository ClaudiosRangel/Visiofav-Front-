'use client'
/**
 * Link de aprovação do cliente, só para o representante COPIAR e repassar (WhatsApp / e-mail).
 * O link é gerado pela equipe interna; aqui não se abre nem se decide nada pelo cliente.
 * Consome GET /solicitacoes-orcamento/:id/link-aprovacao.
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, CopyButton, Group, Stack, Text, TextInput } from '@mantine/core'
import { IconBrandWhatsapp, IconCheck, IconCopy, IconMail } from '@tabler/icons-react'
import { portalRepApi } from '@/data/hooks/portal-rep-app/portal-rep-api'

interface LinkAberto { etapa: 'MOCKUP' | 'ARTE'; url: string; expiraEm: string }
interface Resposta { links: LinkAberto[]; pedidoNumero: number | null; clienteNome: string | null }

const ROTULO: Record<string, string> = { MOCKUP: 'Aprovação de mockup', ARTE: 'Aprovação de arte' }

export default function LinkAprovacaoRepSection({ solicitacaoId }: { solicitacaoId: string }) {
  const [dados, setDados] = useState<Resposta | null>(null)

  const carregar = useCallback(async () => {
    try {
      const { data } = await portalRepApi.get<Resposta>(`/solicitacoes-orcamento/${solicitacaoId}/link-aprovacao`)
      setDados(data)
    } catch {
      setDados(null)
    }
  }, [solicitacaoId])

  useEffect(() => { void carregar() }, [carregar])

  if (!dados || dados.links.length === 0) return null

  const texto = (l: LinkAberto) =>
    `Olá${dados.clienteNome ? `, ${dados.clienteNome}` : ''}! Segue o link para você conferir e aprovar ${l.etapa === 'MOCKUP' ? 'o mockup' : 'a arte'} do seu pedido: ${l.url}`

  return (
    <Card padding="md">
      <Stack gap="sm">
        <Group justify="space-between">
          <Text fw={600} size="sm">Link de aprovação para o cliente</Text>
          {dados.pedidoNumero != null && <Badge variant="light">Pedido {dados.pedidoNumero}</Badge>}
        </Group>
        <Alert color="blue" variant="light" p="xs">
          Copie e envie ao seu cliente por WhatsApp ou e-mail. O cliente aprova ou pede alterações direto pelo link.
        </Alert>
        {dados.links.map((l) => (
          <Stack key={l.url} gap={6}>
            <Text size="xs" c="dimmed">
              {ROTULO[l.etapa] ?? l.etapa} · válido até {new Date(l.expiraEm).toLocaleDateString('pt-BR')}
            </Text>
            <TextInput readOnly value={l.url} onFocus={(e) => e.currentTarget.select()} />
            <Group gap="xs" wrap="wrap">
              <CopyButton value={l.url}>
                {({ copied, copy }) => (
                  <Button size="xs" variant="light" color={copied ? 'teal' : 'blue'} leftSection={copied ? <IconCheck size={14} /> : <IconCopy size={14} />} onClick={copy}>
                    {copied ? 'Link copiado' : 'Copiar link'}
                  </Button>
                )}
              </CopyButton>
              <Button size="xs" variant="light" color="green" leftSection={<IconBrandWhatsapp size={14} />}
                component="a" href={`https://wa.me/?text=${encodeURIComponent(texto(l))}`} target="_blank" rel="noreferrer">
                WhatsApp
              </Button>
              <Button size="xs" variant="light" color="grape" leftSection={<IconMail size={14} />}
                component="a" href={`mailto:?subject=${encodeURIComponent(ROTULO[l.etapa] ?? 'Aprovação')}&body=${encodeURIComponent(texto(l))}`}>
                E-mail
              </Button>
            </Group>
          </Stack>
        ))}
      </Stack>
    </Card>
  )
}
