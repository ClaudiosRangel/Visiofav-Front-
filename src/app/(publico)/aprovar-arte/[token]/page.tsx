'use client'

/**
 * Página PÚBLICA de aprovação pelo cliente (sem login) - Mockup ou Arte.
 * Visual: cabeçalho com o logo da empresa, cartão principal (arquivos + formulário de envio) e cartão
 * "Decisão Final". O cliente pode, enquanto o link estiver aberto:
 *  - fazer quantos ENVIOS quiser (observação, alteração de arte, alteração de faca ou peça piloto),
 *    cada um com texto e até 4 imagens - todos lidos pelo Orçamento, Pedido/Proposta e Pré-impressão;
 *  - APROVAR ou REPROVAR / SOLICITAR AJUSTE com motivo obrigatório (decisão final, fecha o link;
 *    reprovar devolve à Pré-Impressão).
 * Consome as rotas públicas /api/aprovar-arte/:token - sem Authorization.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import {
  Alert, Avatar, Badge, Box, Button, Center, Checkbox, Collapse, Container, Divider, Group, Image, Loader, Paper,
  Modal, Select, SimpleGrid, Stack, Text, TextInput, Textarea, ThemeIcon, Title, ActionIcon,
} from '@mantine/core'
import {
  IconAlertTriangle, IconBan, IconCheck, IconClock, IconZoomIn, IconHeadset, IconPlus, IconSend,
  IconEdit, IconPhoto, IconShieldCheck, IconThumbUp, IconTrash, IconUpload, IconUser, IconX,
} from '@tabler/icons-react'
import LogoEmpresa from '@/components/comercial/LogoEmpresa'
import PdfComoImagem from '@/components/comercial/PdfComoImagem'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333/api'
const MAX_IMAGENS_POR_ENVIO = 4
const TAMANHO_MAX = 10 * 1024 * 1024

type Decisao = 'APROVADA' | 'AJUSTE_SOLICITADO'
type TipoEnvio = 'OBSERVACAO' | 'ALTERACAO_ARTE' | 'ALTERACAO_FACA' | 'PECA_PILOTO'

interface EmpresaPublica {
  nome: string
  cnpj: string
  whatsapp: string | null
  telefone: string | null
  email: string | null
}

interface DadosPublicos {
  estado: 'PENDENTE' | 'EXPIRADO' | 'APROVADA' | 'AJUSTE_SOLICITADO' | 'CANCELADA_CLIENTE' | 'CANCELADO'
  etapa?: 'MOCKUP' | 'ARTE'
  numero: number
  produto: string | null
  cliente: string | null
  imagens: Array<{ id: string; nome: string; tipo?: string; imagem?: boolean }>
  decididoEm: string | null
  motivoAjuste: string | null
  empresa?: EmpresaPublica | null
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

const FUNDO_PAGINA = '#f4f6f9'
const BORDA = '#e4e8ee'

function iniciais(nome?: string | null): string {
  const p = (nome || '').trim().split(/\s+/).filter(Boolean)
  if (p.length === 0) return ''
  return ((p[0][0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}

/** Link para falar com a empresa: WhatsApp quando há telefone válido; senão e-mail; senão nada. */
function linkContato(emp: EmpresaPublica | null | undefined, numero: number | undefined, etapa: string): string | null {
  if (!emp) return null
  const assunto = `Pedido nº ${numero ?? ''} - aprovação de ${etapa === 'MOCKUP' ? 'mockup' : 'arte'}`.trim()
  if (emp.whatsapp) return `https://wa.me/${emp.whatsapp}?text=${encodeURIComponent(`Olá! Preciso de ajuda com o ${assunto}.`)}`
  if (emp.email) return `mailto:${emp.email}?subject=${encodeURIComponent(assunto)}`
  return null
}

const cartao: React.CSSProperties = {
  background: '#fff',
  border: `1px solid ${BORDA}`,
  borderRadius: 14,
  boxShadow: '0 1px 3px rgba(16,24,40,0.06)',
}

type Modo = 'DECIDIR' | 'REPROVAR'

const FUNDO_XADREZ: React.CSSProperties = {
  backgroundImage: 'linear-gradient(45deg,#eceff3 25%,transparent 25%),linear-gradient(-45deg,#eceff3 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#eceff3 75%),linear-gradient(-45deg,transparent 75%,#eceff3 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
  backgroundColor: '#fff',
}

/** PDF do cliente como imagem (pdf.js), com ampliação em janela e atalho para abrir o arquivo original. */
function PdfMiniatura({ id, nome, src }: { id: string; nome: string; src: string }) {
  const [aberto, setAberto] = useState(false)
  const carregar = useCallback(async () => {
    const r = await fetch(src)
    if (!r.ok) throw new Error('falha ao baixar o PDF')
    return r.arrayBuffer()
  }, [src])
  const chave = `aprovar-${id}`
  return (
    <>
      <Box
        component="button" type="button" onClick={() => setAberto(true)} title={`${nome} (clique para ampliar)`}
        style={{
          ...FUNDO_XADREZ, position: 'relative', width: '100%', height: 300, padding: 6, cursor: 'zoom-in',
          borderRadius: 12, border: `1px solid ${BORDA}`, overflow: 'hidden',
        }}
      >
        <PdfComoImagem chave={chave} carregar={carregar} nome={nome} larguraMax={600} altura="100%"
          style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        <Badge size="sm" color="red" variant="filled" style={{ position: 'absolute', left: 8, top: 8 }}>PDF</Badge>
        <Box style={{ position: 'absolute', right: 8, bottom: 8, background: 'rgba(0,0,0,.55)', color: '#fff', borderRadius: 999, padding: 6, display: 'flex' }}>
          <IconZoomIn size={16} />
        </Box>
      </Box>
      <Modal opened={aberto} onClose={() => setAberto(false)} size="auto" centered radius="md"
        title={<Group gap="xs"><Text fw={600} size="sm" maw={420} truncate="end">{nome}</Text>
          <Button component="a" href={src} target="_blank" rel="noreferrer" size="compact-xs" variant="light">Abrir PDF</Button></Group>}>
        {aberto && (
          <PdfComoImagem chave={chave} carregar={carregar} nome={nome} larguraMax={1400} altura={400}
            style={{ maxWidth: '100%', height: 'auto' }} />
        )}
      </Modal>
    </>
  )
}

export default function AprovarArtePublicaPage() {
  const params = useParams()
  const token = params?.token as string

  const [dados, setDados] = useState<DadosPublicos | null>(null)
  const [envios, setEnvios] = useState<Envio[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<{ code?: string; message: string } | null>(null)
  const [erroNome, setErroNome] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [enviandoEnvio, setEnviandoEnvio] = useState(false)
  const [msgEnvio, setMsgEnvio] = useState<string | null>(null)
  const [concluido, setConcluido] = useState<Decisao | null>(null)
  const [nome, setNome] = useState('')
  const [motivo, setMotivo] = useState('')
  const [modo, setModo] = useState<Modo>('DECIDIR')
  const nomeRef = useRef<HTMLInputElement>(null)
  const inputArquivoRef = useRef<HTMLInputElement>(null)
  const [arrastando, setArrastando] = useState(false)

  // Formulário de novo envio
  const [tipo, setTipo] = useState<TipoEnvio>('ALTERACAO_ARTE')
  const [texto, setTexto] = useState('')
  // Só mostra tipo de envio, descrição e imagens quando o cliente marca que há alterações.
  const [precisaAlteracao, setPrecisaAlteracao] = useState(false)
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
  const tituloEtapa = etapa === 'MOCKUP' ? 'Aprovação de Mockup' : 'Aprovação de Arte'
  const empresa = dados?.empresa ?? null
  const contato = linkContato(empresa, dados?.numero, etapa)
  useEffect(() => { document.title = empresa?.nome ? `${tituloEtapa} - ${empresa.nome}` : tituloEtapa }, [tituloEtapa, empresa?.nome])

  // Miniaturas das imagens escolhidas (liberadas ao trocar a lista).
  const previas = useMemo(() => fotos.map((f) => ({ f, url: URL.createObjectURL(f) })), [fotos])
  useEffect(() => () => { previas.forEach((p) => URL.revokeObjectURL(p.url)) }, [previas])

  function adicionarFotos(lista: File[]) {
    const validas = lista.filter((f) => f.type.startsWith('image/') && f.size <= TAMANHO_MAX)
    if (validas.length < lista.length) setErro({ message: 'Use somente imagens de até 10 MB.' })
    else setErro(null)
    setFotos((atual) => {
      if (atual.length + validas.length > MAX_IMAGENS_POR_ENVIO) {
        setErro({ message: `Cada envio aceita até ${MAX_IMAGENS_POR_ENVIO} imagens.` })
      }
      return [...atual, ...validas].slice(0, MAX_IMAGENS_POR_ENVIO)
    })
  }

  function exigirNome(): boolean {
    if (nome.trim()) { setErroNome(null); return true }
    setErroNome('Informe seu nome.')
    nomeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    nomeRef.current?.focus()
    return false
  }

  function alternarAlteracao(v: boolean) {
    setPrecisaAlteracao(v)
    if (!v) { setTexto(''); setFotos([]); setMsgEnvio(null); setErro(null); setTipo('ALTERACAO_ARTE') }
  }
  async function enviarEnvio() {
    if (!exigirNome()) return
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
    if (!exigirNome()) return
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

  const botaoContato = contato ? (
    <Button component="a" href={contato} target="_blank" rel="noreferrer" size="xs" variant="default"
      leftSection={<IconHeadset size={14} />} mt={8}>
      Falar com suporte / comercial
    </Button>
  ) : null

  /** Estados que não permitem responder (carregando, erro, já respondido, expirado...). */
  function avisoDeEstado(): React.ReactNode | null {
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
      return (
        <Alert color="orange" icon={<IconClock size={18} />} title="Link expirado">
          Este link expirou. Solicite um novo ao seu contato comercial.
          {botaoContato}
        </Alert>
      )
    }
    if (dados.estado === 'CANCELADO') {
      return <Alert color="gray" icon={<IconAlertTriangle size={18} />} title="Link cancelado">Este link não está mais ativo.</Alert>
    }
    return null
  }

  function corpo() {
    const aviso = avisoDeEstado()
    if (aviso || !dados) {
      return (
        <Paper p="lg" style={cartao}>
          <Title order={3} mb="md">{tituloEtapa}</Title>
          {aviso}
        </Paper>
      )
    }

    // PENDENTE - pode enviar e decidir
    const numeroPasso = (n: number) => (
      <ThemeIcon size={30} radius="xl" color="cyan.8" variant="filled" style={{ fontWeight: 800, fontSize: 14 }}>{n}</ThemeIcon>
    )
    return (
      <Stack gap="lg">
        {/* Resumo do pedido */}
        <Paper p={{ base: 'md', sm: 'xl' }} style={cartao}>
          <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
            <div>
              <Text size="xs" fw={700} c="cyan.8" tt="uppercase" style={{ letterSpacing: 1 }}>Portal do cliente</Text>
              <Title order={2} fw={800} mt={2}>{tituloEtapa}</Title>
            </div>
            <Group gap="xs">
              <Badge size="lg" color="blue" variant="light" radius="xl">PEDIDO Nº {dados.numero}</Badge>
              <Badge size="lg" color={etapa === 'MOCKUP' ? 'grape' : 'cyan'} variant="light" radius="xl">{etapa}</Badge>
            </Group>
          </Group>
          {dados.produto && (
            <Paper mt="md" p="sm" radius="md" style={{ background: '#f7f9fb', border: `1px solid ${BORDA}` }}>
              <Text size="xs" c="dimmed" tt="uppercase">Produto</Text>
              <Text fw={600}>{dados.produto}</Text>
            </Paper>
          )}
        </Paper>

        {/* 1. Arquivos */}
        <Paper p={{ base: 'md', sm: 'xl' }} style={cartao}>
          <Group gap="sm" mb="md">
            {numeroPasso(1)}
            <div>
              <Text fw={700} size="lg" lh={1.2}>Confira o {nomeEtapa}</Text>
              <Text size="sm" c="dimmed">Abra os arquivos e verifique textos, cores e medidas.</Text>
            </div>
          </Group>
          {dados.imagens.length === 0 ? (
            <Alert color="orange" variant="light" icon={<IconAlertTriangle size={18} />}>
              Ainda não há arquivos de {nomeEtapa} anexados. Fale com seu contato comercial.
              {botaoContato && <div>{botaoContato}</div>}
            </Alert>
          ) : (
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              {dados.imagens.map((img) => {
                const src = `${API_BASE}/aprovar-arte/${token}/imagem/${img.id}`
                const ehImagem = img.imagem ?? !(img.tipo === 'application/pdf')
                return ehImagem ? (
                  <a key={img.id} href={src} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                    <Image radius="md" alt={img.nome} src={src} fit="contain" h={300}
                      style={{ border: `1px solid ${BORDA}`, background: '#fafbfc' }} />
                  </a>
                ) : (
                  <PdfMiniatura key={img.id} id={img.id} nome={img.nome} src={src} />
                )
              })}
            </SimpleGrid>
          )}
        </Paper>

        {/* 2. Sua resposta */}
        <Paper p={{ base: 'md', sm: 'xl' }} style={cartao}>
          <Group gap="sm" mb="md">
            {numeroPasso(2)}
            <div>
              <Text fw={700} size="lg" lh={1.2}>Sua resposta</Text>
              <Text size="sm" c="dimmed">Identifique-se e diga se alguma alteração é necessária.</Text>
            </div>
          </Group>
          <Stack gap="md">
            <TextInput
              ref={nomeRef}
              label="Seu nome" withAsterisk placeholder="Nome de quem está respondendo"
              leftSection={<IconUser size={16} />}
              value={nome} error={erroNome}
              onChange={(e) => { setNome(e.currentTarget.value); if (erroNome) setErroNome(null) }}
            />

            <Paper
              p="md" radius="md"
              style={{
                border: `1.5px solid ${precisaAlteracao ? '#f08c00' : BORDA}`,
                background: precisaAlteracao ? '#fff9f0' : '#fcfdfe',
                transition: 'background 150ms, border-color 150ms',
              }}
            >
              <Checkbox
                size="md" color="orange"
                checked={precisaAlteracao}
                onChange={(e) => alternarAlteracao(e.currentTarget.checked)}
                label={<Text fw={700}>Alterações necessárias</Text>}
                description="Marque se algo precisa ser ajustado. Você poderá descrever e anexar imagens de exemplo."
                styles={{ body: { alignItems: 'flex-start' }, labelWrapper: { cursor: 'pointer' } }}
              />
              <Collapse in={precisaAlteracao} transitionDuration={180}>
                <Stack gap="md" mt="md" pt="md" style={{ borderTop: `1px dashed #f1c27a` }}>
                  <Select
                    label="Tipo de envio" allowDeselect={false} data={TIPOS} value={tipo}
                    leftSection={<IconEdit size={16} />}
                    onChange={(v) => v && setTipo(v as TipoEnvio)}
                  />
                  <Textarea
                    label={tipo === 'OBSERVACAO' ? 'Observação' : tipo === 'PECA_PILOTO' ? 'Observação da peça piloto (opcional se enviar imagem)' : 'O que precisa ser alterado?'}
                    withAsterisk={tipo !== 'PECA_PILOTO'} minRows={3} maxLength={2000} autosize
                    placeholder="Descreva com detalhes o que precisa mudar..."
                    value={texto} onChange={(e) => setTexto(e.currentTarget.value)}
                  />
                  <div>
                    <Text size="sm" fw={500} mb={6}>Imagens de demonstração (opcional, até {MAX_IMAGENS_POR_ENVIO})</Text>
                    <input
                      ref={inputArquivoRef} type="file" accept="image/*" multiple hidden
                      onChange={(e) => { adicionarFotos(Array.from(e.currentTarget.files ?? [])); e.currentTarget.value = '' }}
                    />
                    <Box
                      role="button" tabIndex={0}
                      onClick={() => { if (fotos.length < MAX_IMAGENS_POR_ENVIO) inputArquivoRef.current?.click() }}
                      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && fotos.length < MAX_IMAGENS_POR_ENVIO) inputArquivoRef.current?.click() }}
                      onDragOver={(e) => { e.preventDefault(); setArrastando(true) }}
                      onDragLeave={() => setArrastando(false)}
                      onDrop={(e) => { e.preventDefault(); setArrastando(false); adicionarFotos(Array.from(e.dataTransfer.files ?? [])) }}
                      style={{
                        border: `2px dashed ${arrastando ? '#1d7f8c' : '#d3b27a'}`, borderRadius: 12, padding: '20px 16px',
                        textAlign: 'center', cursor: fotos.length < MAX_IMAGENS_POR_ENVIO ? 'pointer' : 'default',
                        background: arrastando ? '#eef8fa' : '#fff', transition: 'background 120ms, border-color 120ms',
                      }}
                    >
                      <Center><IconUpload size={28} stroke={1.4} color="#a07a3a" /></Center>
                      <Text size="sm" c="dimmed" mt={4}>Arraste as imagens ou clique para anexar</Text>
                      {fotos.length < MAX_IMAGENS_POR_ENVIO && (
                        <Button size="xs" variant="default" mt={10} leftSection={<IconPhoto size={14} />}
                          onClick={(e) => { e.stopPropagation(); inputArquivoRef.current?.click() }}>
                          Anexar imagem
                        </Button>
                      )}
                    </Box>
                    {previas.length > 0 && (
                      <Group gap="sm" mt="sm">
                        {previas.map(({ f, url }, i) => (
                          <Box key={`${f.name}-${i}`} style={{ position: 'relative' }}>
                            <Image src={url} alt={f.name} w={76} h={76} radius="sm" fit="cover" style={{ border: `1px solid ${BORDA}` }} />
                            <ActionIcon size="sm" radius="xl" color="red" variant="filled" aria-label="Remover imagem"
                              style={{ position: 'absolute', top: -6, right: -6 }}
                              onClick={() => setFotos((a) => a.filter((_, j) => j !== i))}>
                              <IconTrash size={12} />
                            </ActionIcon>
                          </Box>
                        ))}
                      </Group>
                    )}
                  </div>
                  {msgEnvio && <Alert color="teal" icon={<IconCheck size={16} />}>{msgEnvio}</Alert>}
                  {erro && modo === 'DECIDIR' && <Alert color="red" icon={<IconAlertTriangle size={16} />}>{erro.message}</Alert>}
                  <Group justify="flex-end">
                    <Button color="orange.7" leftSection={<IconSend size={16} />} loading={enviandoEnvio} onClick={enviarEnvio}>
                      Enviar alterações
                    </Button>
                  </Group>
                </Stack>
              </Collapse>
            </Paper>

            {envios.length > 0 && (
              <div>
                <Divider color={BORDA} my="xs" label={`Seus envios (${envios.length})`} labelPosition="left" />
                <Stack gap="xs">
                  {envios.map((e) => (
                    <Paper key={e.id} p="sm" radius="md" style={{ border: `1px solid ${BORDA}`, background: '#fcfdfe' }}>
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
              </div>
            )}
          </Stack>
        </Paper>

        {/* 3. Decisão final */}
        <Paper p={{ base: 'md', sm: 'xl' }} style={cartao}>
          <Group gap="sm" mb="md">
            {numeroPasso(3)}
            <div>
              <Text fw={700} size="lg" lh={1.2}>Decisão final</Text>
              <Text size="sm" c="dimmed">Esta resposta encerra o link.</Text>
            </div>
          </Group>
          {modo === 'REPROVAR' && (
            <Textarea mb="md" label="Motivo da reprovação / ajuste solicitado" withAsterisk minRows={3} maxLength={500} autosize
              placeholder="Descreva o que precisa ser corrigido" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
          )}
          {erro && modo === 'REPROVAR' && <Alert mb="md" color="red" icon={<IconAlertTriangle size={16} />}>{erro.message}</Alert>}
          {modo === 'DECIDIR' ? (
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
              <Button size="lg" color="teal.7" leftSection={<IconThumbUp size={18} />} loading={enviando}
                onClick={() => decidir('APROVADA')}>
                Aprovar {nomeEtapa}
              </Button>
              <Button size="lg" variant="outline" color="red" leftSection={<IconX size={18} />}
                onClick={() => { setModo('REPROVAR'); setMotivo(''); setErro(null) }}>
                Reprovar / Solicitar ajuste
              </Button>
            </SimpleGrid>
          ) : (
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
              <Button size="lg" color="red" leftSection={<IconBan size={18} />} loading={enviando}
                onClick={() => decidir('AJUSTE_SOLICITADO')}>
                Confirmar reprovação
              </Button>
              <Button size="lg" variant="default" onClick={() => { setModo('DECIDIR'); setErro(null) }}>Voltar</Button>
            </SimpleGrid>
          )}
          <Group gap={6} mt="md" wrap="nowrap" align="flex-start">
            <IconShieldCheck size={16} color="#7b8794" style={{ flexShrink: 0, marginTop: 2 }} />
            <Text size="xs" c="dimmed">
              Link seguro e exclusivo para você. A equipe e o comercial recebem suas respostas imediatamente.
            </Text>
          </Group>
        </Paper>
      </Stack>
    )
  }
  return (
    <div style={{ minHeight: '100vh', background: FUNDO_PAGINA }}>
      <header style={{ background: '#fff', borderBottom: `1px solid ${BORDA}` }}>
        <Container size={1100} py={12}>
          <Group justify="space-between" wrap="nowrap" gap="md">
            {empresa ? <LogoEmpresa cnpj={empresa.cnpj} nome={empresa.nome} altura={44} /> : <Box h={44} />}
            <Group gap={8} wrap="nowrap">
              <Avatar size={30} radius="xl" color="gray" variant="light">
                {iniciais(dados?.cliente) || <IconUser size={16} />}
              </Avatar>
              <Text size="sm" fw={500} visibleFrom="xs">Portal do Cliente</Text>
              <Text size="sm" c="dimmed" visibleFrom="sm">•</Text>
              <Text size="sm" c="dimmed" visibleFrom="sm">{tituloEtapa}</Text>
            </Group>
          </Group>
        </Container>
      </header>

      <Container size={760} py="xl">
        {corpo()}
        <Text ta="center" c="dimmed" size="xs" mt="lg">Vizor ERP - aprovação segura por link</Text>
      </Container>
    </div>
  )
}
