'use client'

/**
 * Botão "Visualizar Proposta" (orçamento e Pedido/Proposta): ver o PDF e enviar a proposta
 * ao CLIENTE (e-mail, WhatsApp ou link com texto pronto) ou ao REPRESENTANTE (portal e/ou
 * e-mail, para ele encaminhar ao cliente). O modelo da proposta é escolhido no próprio menu.
 */
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Badge, Button, Checkbox, CopyButton, Group, Menu, Modal, Select, Stack, Text, Textarea, TextInput, Tooltip,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  IconAlertTriangle, IconBrandWhatsapp, IconCheck, IconChevronDown, IconCopy, IconEdit, IconEye, IconFileTypePdf, IconMail, IconPlus,
  IconUserShare, IconUsers,
} from '@tabler/icons-react'
import { api } from '@/lib/api'

type QuemEnvia = 'REPRESENTANTE' | 'EMPRESA'
interface EnvioInfo {
  quemEnvia: QuemEnvia | null
  origem: 'SOLICITACAO' | 'PEDIDO_PROPOSTA' | null
  representante: { nome: string; email: string | null } | null
  clienteEmail: string | null
  temPortal?: boolean
  liberadaPortalEm?: string | null
}
interface LinkInfo { url: string; texto: string; clienteEmail: string | null; numero: number }
interface PropostaEditadaResumo { id: string; nome: string; ativa: boolean; desatualizada: boolean; atualizadoEm: string }

const msgErro = (e: any, padrao: string) => e?.response?.data?.message || padrao

export default function MenuPropostaComercial({
  orcamentoId, rotulo = 'Visualizar Proposta', variant = 'default',
}: { orcamentoId: string; rotulo?: string; variant?: 'default' | 'light' | 'outline' | 'filled' }) {
  const [templates, setTemplates] = useState<Array<{ id: string; nome: string; isDefault: boolean }>>([])
  const [templateId, setTemplateId] = useState<string | null>(null)
  const [gerando, setGerando] = useState(false)
  const [envio, setEnvio] = useState<EnvioInfo | null>(null)
  const [link, setLink] = useState<LinkInfo | null>(null)
  const router = useRouter()
  const [editadas, setEditadas] = useState<PropostaEditadaResumo[]>([])
  const [podeEditarProposta, setPodeEditarProposta] = useState(false)

  const [modalCliente, setModalCliente] = useState(false)
  const [emailCliente, setEmailCliente] = useState('')
  const [mensagemCliente, setMensagemCliente] = useState('')
  const [enviandoCliente, setEnviandoCliente] = useState(false)

  const [modalRep, setModalRep] = useState(false)
  const [repPorEmail, setRepPorEmail] = useState(false)
  const [emailRep, setEmailRep] = useState('')
  const [enviandoRep, setEnviandoRep] = useState(false)

  useEffect(() => {
    api.get('/orcamento-grafico/templates-proposta')
      .then(({ data }) => {
        const lista = Array.isArray(data) ? data : []
        setTemplates(lista)
        const def = lista.find((t: { isDefault: boolean }) => t.isDefault)
        if (def) setTemplateId(def.id)
      })
      .catch(() => setTemplates([]))
  }, [])

  useEffect(() => {
    api.get('/orcamento-grafico/comercial/permissoes/minha')
      .then(({ data }) => setPodeEditarProposta(Boolean(data?.isAdmin || data?.podeEditarProposta)))
      .catch(() => setPodeEditarProposta(false))
  }, [])

  const carregarEditadas = async () => {
    try {
      const { data } = await api.get<PropostaEditadaResumo[]>(`/orcamento-grafico/${orcamentoId}/propostas-editadas`)
      setEditadas(Array.isArray(data) ? data : [])
    } catch { setEditadas([]) }
  }
  const ativaEditada = editadas.find((p) => p.ativa) ?? null

  /** Define qual proposta vai no envio: uma editada (id) ou a original (null). */
  const usarNoEnvio = async (id: string | null) => {
    if (!podeEditarProposta) return
    try {
      if (id) await api.put(`/orcamento-grafico/${orcamentoId}/propostas-editadas/${id}`, { ativa: true })
      else if (ativaEditada) await api.put(`/orcamento-grafico/${orcamentoId}/propostas-editadas/${ativaEditada.id}`, { ativa: false })
      await carregarEditadas()
      notifications.show({ title: 'Proposta', message: id ? 'Esta proposta será a enviada.' : 'A proposta original será a enviada.', color: 'green' })
    } catch (e: any) {
      notifications.show({ title: 'Proposta', message: msgErro(e, 'Falha ao alterar a proposta de envio'), color: 'red' })
    }
  }

  const carregarEnvio = async () => {
    try {
      const { data } = await api.get<EnvioInfo>(`/orcamento-grafico/${orcamentoId}/proposta-envio`)
      setEnvio(data)
      return data
    } catch { setEnvio(null); return null }
  }
  const carregarLink = async () => {
    try {
      const { data } = await api.get<LinkInfo>(`/orcamento-grafico/${orcamentoId}/proposta/link`)
      setLink(data)
      return data
    } catch { setLink(null); return null }
  }

  /** Sem argumento: o PDF que será enviado. 'ORIGINAL' ou um id: aquela versão. */
  const verPdf = async (versao?: string) => {
    setGerando(true)
    try {
      const params: Record<string, string> = {}
      if (templateId) params.templateId = templateId
      if (versao) params.propostaEditadaId = versao
      const { data } = await api.get(`/orcamento-grafico/${orcamentoId}/proposta-pdf`, { responseType: 'blob', params })
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (e: any) {
      // Erro em blob: lê o JSON da resposta para mostrar a mensagem certa.
      let m = 'Falha ao gerar a proposta'
      try { m = JSON.parse(await e?.response?.data?.text?.())?.message || m } catch { /* mantém */ }
      notifications.show({ title: 'Proposta', message: m, color: 'red' })
    } finally { setGerando(false) }
  }

  const abrirCliente = async () => {
    setModalCliente(true)
    const [e, l] = await Promise.all([carregarEnvio(), carregarLink()])
    setEmailCliente(e?.clienteEmail ?? l?.clienteEmail ?? '')
    setMensagemCliente(l?.texto ?? '')
  }

  const abrirRep = async () => {
    setModalRep(true)
    const e = await carregarEnvio()
    setEmailRep(e?.representante?.email ?? '')
    setRepPorEmail(!e?.temPortal)
  }

  const enviarCliente = async () => {
    if (!emailCliente.trim()) { notifications.show({ message: 'Informe o e-mail do cliente.', color: 'red' }); return }
    setEnviandoCliente(true)
    try {
      const { data } = await api.post(`/orcamento-grafico/${orcamentoId}/enviar-email`, {
        destinatario: emailCliente.trim(),
        mensagem: mensagemCliente.trim() || undefined,
        templateId: templateId || undefined,
        envioPor: 'EMPRESA',
      })
      notifications.show({ title: 'Proposta', message: data?.message || 'Proposta enviada ao cliente.', color: 'green' })
      setModalCliente(false)
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: msgErro(e, 'Falha ao enviar e-mail'), color: 'red' })
    } finally { setEnviandoCliente(false) }
  }

  const enviarRep = async () => {
    if (repPorEmail && !emailRep.trim()) { notifications.show({ message: 'Informe o e-mail do representante.', color: 'red' }); return }
    if (!repPorEmail && !envio?.temPortal) { notifications.show({ message: 'Marque o envio por e-mail.', color: 'red' }); return }
    setEnviandoRep(true)
    try {
      const { data } = await api.post(`/orcamento-grafico/${orcamentoId}/proposta/representante`, {
        enviarEmail: repPorEmail,
        email: repPorEmail ? emailRep.trim() : '',
        templateId: templateId || undefined,
      })
      notifications.show({ title: 'Proposta', message: data?.message || 'Proposta liberada ao representante.', color: 'green' })
      setModalRep(false)
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: msgErro(e, 'Falha ao enviar ao representante'), color: 'red' })
    } finally { setEnviandoRep(false) }
  }

  const definidoRep = envio?.quemEnvia === 'REPRESENTANTE'
  const definidoEmpresa = envio?.quemEnvia === 'EMPRESA'

  return (
    <>
      <Menu shadow="md" position="bottom-end" width={320} onOpen={() => { void carregarEnvio(); void carregarEditadas() }}>
        <Menu.Target>
          <Button variant={variant} leftSection={<IconEye size={16} />} rightSection={<IconChevronDown size={14} />} loading={gerando}>
            {rotulo}
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          {templates.length > 1 && (
            <>
              <Menu.Label>Modelo da proposta</Menu.Label>
              <div style={{ padding: '4px 12px 8px' }}>
                <Select size="xs" data={templates.map((t) => ({ value: t.id, label: t.nome + (t.isDefault ? ' (padrão)' : '') }))}
                  value={templateId} onChange={setTemplateId} allowDeselect={false} comboboxProps={{ withinPortal: false }} />
              </div>
              <Menu.Divider />
            </>
          )}
          <Menu.Item leftSection={<IconFileTypePdf size={16} />} onClick={() => void verPdf()}>
            Ver PDF{ativaEditada ? <Text span size="xs" c="dimmed"> (editada: {ativaEditada.nome})</Text> : null}
          </Menu.Item>
          <Menu.Divider />
          <Menu.Label>Proposta usada no envio</Menu.Label>
          <Menu.Item closeMenuOnClick={false} onClick={() => void usarNoEnvio(null)}
            rightSection={!ativaEditada ? <IconCheck size={14} color="var(--mantine-color-teal-6)" /> : undefined}>
            <Group gap={6} wrap="nowrap" justify="space-between">
              <Text size="sm">Original (do orçamento)</Text>
              <Button size="compact-xs" variant="subtle" onClick={(e) => { e.stopPropagation(); void verPdf('ORIGINAL') }}>ver</Button>
            </Group>
          </Menu.Item>
          {editadas.map((p) => (
            <Menu.Item key={p.id} closeMenuOnClick={false} onClick={() => void usarNoEnvio(p.id)}
              rightSection={p.ativa ? <IconCheck size={14} color="var(--mantine-color-teal-6)" /> : undefined}>
              <Group gap={6} wrap="nowrap" justify="space-between">
                <Group gap={4} wrap="nowrap" style={{ minWidth: 0 }}>
                  {p.desatualizada && (
                    <Tooltip label="Orçamento recalculado: valores desatualizados">
                      <IconAlertTriangle size={14} color="var(--mantine-color-orange-6)" />
                    </Tooltip>
                  )}
                  <Text size="sm" truncate>{p.nome}</Text>
                </Group>
                <Group gap={2} wrap="nowrap">
                  <Button size="compact-xs" variant="subtle" onClick={(e) => { e.stopPropagation(); void verPdf(p.id) }}>ver</Button>
                  {podeEditarProposta && (
                    <Button size="compact-xs" variant="subtle" leftSection={<IconEdit size={12} />}
                      onClick={(e) => { e.stopPropagation(); router.push(`/orcamento-grafico/${orcamentoId}/proposta-editada?editar=${p.id}`) }}>
                      editar
                    </Button>
                  )}
                </Group>
              </Group>
            </Menu.Item>
          ))}
          {podeEditarProposta && (
            <Menu.Item leftSection={<IconPlus size={16} />} onClick={() => router.push(`/orcamento-grafico/${orcamentoId}/proposta-editada`)}>
              Criar proposta a partir da original
            </Menu.Item>
          )}
          {ativaEditada?.desatualizada && (
            <Text size="xs" c="orange" px="sm" pb={4}>A proposta em uso tem valores desatualizados. Abra em “editar” para atualizar.</Text>
          )}
          <Menu.Divider />
          <Menu.Label>
            Enviar proposta
            {envio?.quemEnvia && (
              <Badge ml={6} size="xs" variant="light" color={definidoRep ? 'grape' : 'teal'}>
                {definidoRep ? 'definido: representante' : 'definido: direto'}
              </Badge>
            )}
          </Menu.Label>
          <Menu.Item leftSection={<IconUsers size={16} />} onClick={() => void abrirCliente()}
            rightSection={definidoEmpresa ? <IconCheck size={14} color="var(--mantine-color-teal-6)" /> : undefined}>
            Ao cliente
          </Menu.Item>
          <Menu.Item leftSection={<IconUserShare size={16} />} onClick={() => void abrirRep()}
            rightSection={definidoRep ? <IconCheck size={14} color="var(--mantine-color-grape-6)" /> : undefined}>
            Ao representante
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>

      {/* Ao cliente */}
      <Modal opened={modalCliente} onClose={() => setModalCliente(false)} title="Enviar proposta ao cliente" size="lg" centered>
        <Stack gap="sm">
          {definidoRep && (
            <Alert color="orange" variant="light">
              O representante definiu que ele mesmo envia a proposta ao cliente. Se enviar daqui, a escolha passa a ser envio direto.
            </Alert>
          )}
          <TextInput label="E-mail do cliente" type="email" placeholder="cliente@empresa.com"
            value={emailCliente} onChange={(e) => setEmailCliente(e.currentTarget.value)} />
          <Textarea label="Mensagem" autosize minRows={5} maxRows={12}
            value={mensagemCliente} onChange={(e) => setMensagemCliente(e.currentTarget.value)}
            description="Texto pronto com o link do PDF. O PDF também vai anexo." />
          {link && (
            <Group gap="xs">
              <CopyButton value={mensagemCliente || link.texto}>
                {({ copied, copy }) => (
                  <Button size="xs" variant="light" color={copied ? 'teal' : 'blue'} leftSection={copied ? <IconCheck size={14} /> : <IconCopy size={14} />} onClick={copy}>
                    {copied ? 'Texto copiado' : 'Copiar texto'}
                  </Button>
                )}
              </CopyButton>
              <Button size="xs" variant="light" color="green" leftSection={<IconBrandWhatsapp size={14} />}
                component="a" href={`https://wa.me/?text=${encodeURIComponent(mensagemCliente || link.texto)}`} target="_blank" rel="noreferrer">
                Abrir no WhatsApp
              </Button>
              <CopyButton value={link.url}>
                {({ copied, copy }) => (
                  <Button size="xs" variant="subtle" leftSection={copied ? <IconCheck size={14} /> : <IconCopy size={14} />} onClick={copy}>
                    {copied ? 'Link copiado' : 'Copiar só o link'}
                  </Button>
                )}
              </CopyButton>
            </Group>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalCliente(false)}>Cancelar</Button>
            <Button leftSection={<IconMail size={16} />} loading={enviandoCliente} onClick={() => void enviarCliente()}>Enviar por e-mail</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Ao representante */}
      <Modal opened={modalRep} onClose={() => setModalRep(false)} title="Enviar proposta ao representante" centered>
        <Stack gap="sm">
          {envio?.representante ? (
            <Text size="sm">Representante: <b>{envio.representante.nome}</b></Text>
          ) : (
            <Alert color="orange" variant="light">Este orçamento não tem representante vinculado. Informe o e-mail para enviar.</Alert>
          )}
          {definidoEmpresa && (
            <Alert color="orange" variant="light">Foi definido envio direto ao cliente. Se enviar ao representante, a escolha passa a ser ele.</Alert>
          )}
          <Checkbox
            checked={!!envio?.temPortal} disabled readOnly
            label="Disponibilizar no Portal do Representante"
            description={envio?.temPortal
              ? `Ele baixa o PDF e encaminha ao cliente por e-mail ou WhatsApp, com texto pronto.${envio.liberadaPortalEm ? ` Já liberada em ${new Date(envio.liberadaPortalEm).toLocaleString('pt-BR')}.` : ''}`
              : 'Este orçamento não veio do portal; use o e-mail.'}
          />
          <Checkbox checked={repPorEmail} onChange={(e) => setRepPorEmail(e.currentTarget.checked)}
            label="Enviar também para o e-mail do representante" description="O PDF vai anexo, com a sugestão de mensagem ao cliente." />
          {repPorEmail && (
            <TextInput label="E-mail do representante" type="email" value={emailRep} onChange={(e) => setEmailRep(e.currentTarget.value)} />
          )}
          <Text size="xs" c="dimmed">O representante é avisado pela conversa do orçamento.</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModalRep(false)}>Cancelar</Button>
            <Button color="grape" leftSection={<IconUserShare size={16} />} loading={enviandoRep} onClick={() => void enviarRep()}>Enviar ao representante</Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
