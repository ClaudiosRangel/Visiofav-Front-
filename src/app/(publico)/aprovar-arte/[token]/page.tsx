'use client'

/**
 * Página PÚBLICA de aprovação pelo cliente (sem login) - Mockup ou Arte.
 * O cliente pode, enquanto o link estiver aberto:
 *  - fazer quantos ENVIOS quiser (observação, alteração de arte, alteração de faca ou peça piloto),
 *    cada um com texto e até 4 imagens - todos lidos pelo Orçamento, Pedido/Proposta e Pré-impressão;
 *  - APROVAR ou REPROVAR com motivo obrigatório (decisão final, fecha o link; reprovar devolve à Pré-Impressão).
 * Consome as rotas públicas /api/aprovar-arte/:token - sem Authorization.
 */
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import {
  Container, Paper, Stack, Group, Title, Text, Button, Image, SimpleGrid,
  Loader, Center, Alert, Textarea, TextInput, Badge, Divider, FileButton, ActionIcon, Select,
} from '@mantine/core'
import {
  IconCheck, IconThumbUp, IconSend, IconAlertTriangle, IconClock, IconBan, IconUpload,
  IconTrash, IconFileTypePdf,
} from '@tabler/icons-react'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333/api'
const MAX_IMAGENS_POR_ENVIO = 4

type Decisao = 'APROVADA' | 'AJUSTE_SOLICITADO'
type TipoEnvio = 'OBSERVACAO' | 'ALTERACAO_ARTE' | 'ALTERACAO_FACA' | 'PECA_PILOTO'

interface DadosPublicos {
  estado: 'PENDENTE' | 'EXPIRADO' | 'APROVADA' | 'AJUSTE_SOLICITADO' | 'CANCELADA_CLIENTE' | 'CANCELADO'
  etapa?: 'MOCKUP' | 'ARTE'
  numero: number
  produto: string | null
  cliente: string | null
  imagens: Array<{ id: string; nome: string; tipo?: string; imagem?: boolean }>
  decididoEm: string | null
  motivoAjuste: string | null
}

interface Envio {
  id: string
  tipo: TipoEnvio
  rotuloTipo: string
  texto: string
  criadoEm: string
  anexos: Array<{ id: string; nome: string; tipo: string }>
}

const TIPOS: Array<{ value: TipoEnvio; label: string }> = [
  { value: 'OBSERVACAO', label: 'Observação' },
  { value: 'ALTERACAO_ARTE', label: 'Alteração de arte' },
  { value: 'ALTERACAO_FACA', label: 'Alteração de faca' },
  { value: 'PECA_PILOTO', label: 'Peça piloto / amostra' },
]

const COR_TIPO: Record<TipoEnvio, string> = {
  OBSERVACAO: 'gray',
  ALTERACAO_ARTE: 'orange',
  ALTERACAO_FACA: 'red',
  PECA_PILOTO: 'grape',
}

type Modo = 'DECIDIR' | 'REPROVAR'

export default function AprovarArtePublicaPage() {
  const params = useParams()
  const token = params?.token as string

  const [dados, setDados] = useState<DadosPublicos | null>(null)
  const [envios, setEnvios] = useState<Envio[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<{ code?: string; message: string } | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [enviandoEnvio, setEnviandoEnvio] = useState(false)
  const [msgEnvio, setMsgEnvio] = useState<string | null>(null)
  const [concluido, setConcluido] = useState<Decisao | null>(null)
  const [nome, setNome] = useState('')
  const [motivo, setMotivo] = useState('')
  const [modo, setModo] = useState<Modo>('DECIDIR')

  // Formulário de novo envio
  const [tipo, setTipo] = useState<TipoEnvio>('ALTERACAO_ARTE')
  const [texto, setTexto] = useState('')
  const [fotos, setFotos] = useState<File[]>([])

  const carregarEnvios = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/aprovar-arte/${token}/envios`)
      if (r.ok) setEnvios(await r.json())
    } catch { /* lista é complementar */ }
  }, [token])

  const carregar = useCallback(async () => {
    setLoading(true); setErro(null)
    try {
      const r = await fetch(`${API_BASE}/aprovar-arte/${token}`)
      const body = await r.json().catch(() => ({}))
      if (!r.ok) { setErro({ code: body?.code, message: body?.message || 'Link inválido.' }); setDados(null) }
      else { setDados(body); void carregarEnvios() }
    } catch {
      setErro({ message: 'Não foi possível carregar. Verifique sua conexão.' })
    } finally {
      setLoading(false)
    }
  }, [token, carregarEnvios])

  useEffect(() => { carregar() }, [carregar])

  const etapa = dados?.etapa ?? 'ARTE'
  const nomeEtapa = etapa === 'MOCKUP' ? 'mockup' : 'arte'
  const tituloEtapa = etapa === 'MOCKUP' ? 'Aprovação de mockup' : 'Aprovação de arte'
  useEffect(() => { document.title = tituloEtapa }, [tituloEtapa])

  function adicionarFotos(lista: File[]) {
    const validas = lista.filter((f) => f.type.startsWith('image/') && f.size <= 10 * 1024 * 1024)
    if (validas.length < lista.length) setErro({ message: 'Use somente imagens de até 10 MB.' })
    else setErro(null)
    setFotos((atual) => [...atual, ...validas].slice(0, MAX_IMAGENS_POR_ENVIO))
  }

  async function enviarEnvio() {
    if (!nome.trim()) { setErro({ message: 'Informe seu nome.' }); return }
    if (tipo !== 'PECA_PILOTO' && !texto.trim()) {
      setErro({ message: tipo === 'OBSERVACAO' ? 'Escreva a observação.' : 'Descreva o que precisa ser alterado.' })
      return
    }
    if (tipo === 'PECA_PILOTO' && !texto.trim() && fotos.length === 0) {
      setErro({ message: 'Envie ao menos uma imagem ou uma observação da peça piloto.' })
      return
    }
    setEnviandoEnvio(true); setErro(null); setMsgEnvio(null)
    try {
      const fd = new FormData()
      fd.append('tipo', tipo)
      fd.append('nome', nome.trim())
      fd.append('texto', texto.trim())
      for (const f of fotos) fd.append('file', f)
      const r = await fetch(`${API_BASE}/aprovar-arte/${token}/envios`, { method: 'POST', body: fd })
      const body = await r.json().catch(() => ({}))
      if (!r.ok) { setErro({ code: body?.code, message: body?.message || 'Não foi possível enviar.' }); return }
      setTexto(''); setFotos([])
      setMsgEnvio('Envio registrado! A equipe já pode ver. Se precisar, faça outro envio.')
      await carregarEnvios()
    } catch {
      setErro({ message: 'Falha de conexão ao enviar.' })
    } finally {
      setEnviandoEnvio(false)
    }
  }

  async function decidir(decisao: Decisao) {
    if (!nome.trim()) { setErro({ message: 'Informe seu nome.' }); return }
    if (decisao === 'AJUSTE_SOLICITADO' && motivo.trim().length < 1) { setErro({ message: 'Informe o motivo da reprovação.' }); return }
    setEnviando(true); setErro(null)
    try {
      const r = await fetch(`${API_BASE}/aprovar-arte/${token}/decidir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decisao, nome: nome.trim(), motivo: motivo.trim() || undefined }),
      })
      const body = await r.json().catch(() => ({}))
      if (!r.ok) { setErro({ code: body?.code, message: body?.message || 'Não foi possível registrar sua resposta.' }); return }
      setConcluido(decisao)
    } catch {
      setErro({ message: 'Falha de conexão ao enviar sua resposta.' })
    } finally {
      setEnviando(false)
    }
  }

  function conteudo() {
    if (loading) return <Center py="xl"><Loader /></Center>

    if (erro && !dados) {
      const expirado = erro.code === 'LINK_EXPIRADO'
      return (
        <Alert color={expirado ? 'orange' : 'red'} icon={expirado ? <IconClock size={18} /> : <IconAlertTriangle size={18} />}
          title={expirado ? 'Link expirado' : 'Link indisponível'}>
          {expirado ? 'Este link de aprovação expirou. Solicite um novo ao seu contato comercial.' : (erro.message || 'Link inválido.')}
        </Alert>
      )
    }
    if (!dados) return null

    if (concluido) {
      const cfg = {
        APROVADA: { cor: 'teal', titulo: `${etapa === 'MOCKUP' ? 'Mockup' : 'Arte'} aprovado!`, msg: 'Obrigado! Sua aprovação foi registrada e enviada à equipe.' },
        AJUSTE_SOLICITADO: { cor: 'orange', titulo: 'Reprovação registrada', msg: 'Registramos o motivo e devolvemos à equipe para ajustar. Você receberá um novo link.' },
      }[concluido]
      return <Alert color={cfg.cor} icon={<IconCheck size={18} />} title={cfg.titulo}>{cfg.msg}</Alert>
    }

    if (dados.estado === 'APROVADA' || dados.estado === 'AJUSTE_SOLICITADO' || dados.estado === 'CANCELADA_CLIENTE') {
      const txt = dados.estado === 'APROVADA'
        ? `Este ${nomeEtapa} já foi aprovado. Obrigado!`
        : dados.estado === 'AJUSTE_SOLICITADO'
          ? `Já foi reprovado${dados.motivoAjuste ? `: "${dados.motivoAjuste}"` : ''}.`
          : `Este link foi cancelado${dados.motivoAjuste ? `: "${dados.motivoAjuste}"` : ''}.`
      return <Alert color={dados.estado === 'APROVADA' ? 'teal' : dados.estado === 'CANCELADA_CLIENTE' ? 'gray' : 'orange'} icon={<IconCheck size={18} />} title="Já respondido">{txt}</Alert>
    }
    if (dados.estado === 'EXPIRADO') {
      return <Alert color="orange" icon={<IconClock size={18} />} title="Link expirado">Este link expirou. Solicite um novo ao seu contato comercial.</Alert>
    }
    if (dados.estado === 'CANCELADO') {
      return <Alert color="gray" icon={<IconAlertTriangle size={18} />} title="Link cancelado">Este link não está mais ativo.</Alert>
    }

    // PENDENTE - pode enviar e decidir
    return (
      <Stack gap="md">
        <Group gap="xs">
          <Badge color="blue" size="lg">Pedido nº {dados.numero}</Badge>
          <Badge color={etapa === 'MOCKUP' ? 'grape' : 'cyan'} variant="light" size="lg">{etapa === 'MOCKUP' ? 'Mockup' : 'Arte'}</Badge>
          {dados.cliente && <Text c="dimmed">{dados.cliente}</Text>}
        </Group>
        {dados.produto && <Text fw={600}>{dados.produto}</Text>}

        {dados.imagens.length === 0 ? (
          <Alert color="gray" icon={<IconAlertTriangle size={18} />}>
            Ainda não há arquivos de {nomeEtapa} anexados. Fale com seu contato comercial.
          </Alert>
        ) : (
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            {dados.imagens.map((img) => {
              const src = `${API_BASE}/aprovar-arte/${token}/imagem/${img.id}`
              const ehImagem = img.imagem ?? !(img.tipo === 'application/pdf')
              return ehImagem ? (
                <Image key={img.id} radius="md" alt={img.nome} src={src} fit="contain" h={300}
                  style={{ border: '1px solid var(--mantine-color-default-border)' }} />
              ) : (
                <a key={img.id} href={src} target="_blank" rel="noreferrer"
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 140,
                    border: '1px solid var(--mantine-color-default-border)', borderRadius: 8, textDecoration: 'none', padding: 8 }}>
                  <IconFileTypePdf size={40} color="var(--mantine-color-red-6)" />
                  <Text size="sm" ta="center" mt={6} lineClamp={2}>{img.nome}</Text>
                  <Text size="xs" c="dimmed">Abrir PDF</Text>
                </a>
              )
            })}
          </SimpleGrid>
        )}

        <TextInput label="Seu nome" placeholder="Nome de quem está respondendo" withAsterisk
          value={nome} onChange={(e) => setNome(e.currentTarget.value)} />

        <Divider label="Enviar observação, alteração ou peça piloto" labelPosition="center" />

        <Text size="sm" c="dimmed">
          Você pode fazer quantos envios precisar, cada um com até {MAX_IMAGENS_POR_ENVIO} imagens. Sua equipe recebe todos.
        </Text>
        <Select label="Tipo de envio" allowDeselect={false} data={TIPOS} value={tipo} onChange={(v) => v && setTipo(v as TipoEnvio)} />
        <Textarea
          label={tipo === 'OBSERVACAO' ? 'Observação' : tipo === 'PECA_PILOTO' ? 'Observação da peça piloto (opcional se enviar imagem)' : 'O que precisa ser alterado?'}
          withAsterisk={tipo !== 'PECA_PILOTO'} minRows={3} maxLength={2000}
          value={texto} onChange={(e) => setTexto(e.currentTarget.value)} />
        <div>
          <Text size="sm" fw={500} mb={4}>Imagens (opcional, até {MAX_IMAGENS_POR_ENVIO} por envio)</Text>
          <Group gap="xs">
            {fotos.map((f, i) => (
              <Group key={`${f.name}-${i}`} gap={4} wrap="nowrap"
                style={{ border: '1px solid var(--mantine-color-default-border)', borderRadius: 6, padding: '2px 8px' }}>
                <Text size="xs" maw={160} truncate="end">{f.name}</Text>
                <ActionIcon size="xs" variant="subtle" color="red" aria-label="Remover imagem"
                  onClick={() => setFotos((a) => a.filter((_, j) => j !== i))}>
                  <IconTrash size={12} />
                </ActionIcon>
              </Group>
            ))}
            {fotos.length < MAX_IMAGENS_POR_ENVIO && (
              <FileButton accept="image/*" multiple onChange={adicionarFotos}>
                {(props) => <Button {...props} size="xs" variant="light" leftSection={<IconUpload size={14} />}>Anexar imagem</Button>}
              </FileButton>
            )}
          </Group>
        </div>
        {msgEnvio && <Alert color="teal" icon={<IconCheck size={16} />}>{msgEnvio}</Alert>}
        <Group justify="flex-end">
          <Button leftSection={<IconSend size={16} />} loading={enviandoEnvio} onClick={enviarEnvio}>Enviar</Button>
        </Group>

        {envios.length > 0 && (
          <>
            <Divider label={`Seus envios (${envios.length})`} labelPosition="center" />
            <Stack gap="xs">
              {envios.map((e) => (
                <Paper key={e.id} withBorder p="sm" radius="md">
                  <Group justify="space-between" mb={4}>
                    <Badge color={COR_TIPO[e.tipo] ?? 'gray'} variant="light">{e.rotuloTipo}</Badge>
                    <Text size="xs" c="dimmed">{new Date(e.criadoEm).toLocaleString('pt-BR')}</Text>
                  </Group>
                  {e.texto && <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{e.texto}</Text>}
                  {e.anexos.length > 0 && (
                    <SimpleGrid cols={{ base: 2, sm: 4 }} mt="xs">
                      {e.anexos.map((a) => (
                        <Image key={a.id} radius="sm" h={90} fit="cover" alt={a.nome}
                          src={`${API_BASE}/aprovar-arte/${token}/imagem/${a.id}`} />
                      ))}
                    </SimpleGrid>
                  )}
                </Paper>
              ))}
            </Stack>
          </>
        )}

        <Divider label="Decisão final" labelPosition="center" />

        {modo === 'REPROVAR' && (
          <Textarea label="Motivo da reprovação" withAsterisk minRows={3} maxLength={500}
            placeholder="Descreva o que precisa ser corrigido" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
        )}

        {erro && <Alert color="red" icon={<IconAlertTriangle size={16} />}>{erro.message}</Alert>}

        <Group justify="center" gap="md">
          {modo === 'DECIDIR' && (
            <>
              <Button size="md" color="teal" leftSection={<IconThumbUp size={18} />} loading={enviando} onClick={() => decidir('APROVADA')}>
                Aprovar {nomeEtapa}
              </Button>
              <Button size="md" variant="light" color="red" leftSection={<IconBan size={18} />}
                onClick={() => { setModo('REPROVAR'); setMotivo(''); setErro(null) }}>
                Reprovar
              </Button>
            </>
          )}
          {modo === 'REPROVAR' && (
            <>
              <Button size="md" color="red" leftSection={<IconBan size={18} />} loading={enviando} onClick={() => decidir('AJUSTE_SOLICITADO')}>
                Confirmar reprovação
              </Button>
              <Button size="md" variant="subtle" color="gray" onClick={() => { setModo('DECIDIR'); setErro(null) }}>Voltar</Button>
            </>
          )}
        </Group>
      </Stack>
    )
  }

  return (
    <Container size="sm" py="xl">
      <Paper withBorder p="lg" radius="md">
        <Title order={3} mb="md">{tituloEtapa}</Title>
        {conteudo()}
      </Paper>
      <Text ta="center" c="dimmed" size="xs" mt="md">Vizor ERP - aprovação segura por link</Text>
    </Container>
  )
}
