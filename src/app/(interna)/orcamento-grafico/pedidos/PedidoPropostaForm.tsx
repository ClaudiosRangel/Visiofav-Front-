'use client'

/**
 * Formulário do Pedido/Proposta (RFQ) — campos da planilha Carton Wega +
 * consulta CNPJ + galeria de até 5 imagens. Spec comercial-pedido-proposta.
 * Usado por /pedidos/novo (criação) e /pedidos/[id] (edição).
 */
import ExplicacaoArteBloco from '@/components/comercial/ExplicacaoArteBloco'
import MatrizFacaSelect from '@/components/comercial/MatrizFacaSelect'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Stack, Group, Title, Button, Paper, TextInput, Select, Textarea, Switch,
  NumberInput, SimpleGrid, Text, Image, ActionIcon, Loader, Divider, Badge,
  Autocomplete, Checkbox, Modal,
} from '@mantine/core'
import { IconArrowLeft, IconSearch, IconUpload, IconTrash, IconDeviceFloppy, IconPlus, IconPrinter, IconFileTypePdf, IconLock } from '@tabler/icons-react'
import { MunicipioAutocomplete } from '@/components/fiscal/MunicipioAutocomplete'
import { api } from '@/lib/api'
import { getAuthToken } from '@/lib/authStorage'
import { notifications } from '@mantine/notifications'
import { ativarGuardaNavegacao, desativarGuardaNavegacao } from '@/lib/navigationGuardStore'
import {
  SUG_MERCADO, SUG_GRAMATURA, SUG_ACONDICIONAMENTO,
  SUG_CORES,
} from './sugestoes-rfq'


const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3333/api'

interface AnexoMeta { id: string; nome: string; tipo: string; tamanho: number }

interface FormState {
  origem: 'REPRESENTANTE' | 'VENDEDOR' | 'INTERNA'
  representanteId?: string | null
  vendedorId?: string | null
  tipoPedido: 'REPETICAO' | 'MOSTRUARIO' | 'NOVO'
  clienteNome: string
  clienteCpfCnpj: string
  clienteTelefone: string
  jaCliente: boolean
  mercado: string
  ufOrigem: string
  cidade: string
  tipoEntrega: 'UNICA' | 'FRACIONADA' | ''
  entregaFracionadaDias: string
  dataEntrega: string
  prazoPagamento: string
  produtoNome: string
  tipoEmbalagem: string
  quantidade: number | ''
  cartao: string
  gramatura: string
  medidasTexto: string
  cartaoFsc: boolean
  corteInternoVerso: boolean
  passtime: boolean
  acabamentos: string
  matriz: string
  acabamentoManual: boolean
  quantidadePorVolume: string
  variacoesArte: string
  exportacao: 'COMUM' | 'EXPORTACAO' | ''
  dataValidade: string
  discriminacao: string
  observacoes: string
  exigeAmostra: boolean
  solicitaAlteracao: boolean
  // Revisão 3
  clienteId: string | null
  produtoId: string | null
  prazoPagamentoId: string | null
  acabamentosSelecionados: Array<{ acabamentoId?: string | null; nome: string; marcado: boolean; detalhe?: string | null }>
  tiragensTexto: string
  // Alinhamento Portal Rep x Pedidos/Propostas (reuniao 24/11/2026)
  materiaPrimaCamadas: Array<{ funcao: string; suporte: string; gramatura: string }>
  entregaMesmoEndereco: boolean
  entregaEndereco: string
  alteracaoImpressao: string
  explicacaoArte: string
  numeroCompraCliente: string
  acondicionamento: string
  // Imagem da faca (dataURL/base64). '' = sem imagem.
  imagemFaca: string
  // Respostas_Pedido (status fiel — spec comercial-pedido-status-fiel).
  situacaoCliente: 'NOVO' | 'EXISTENTE' | ''
  situacaoFaca: 'NOVA' | 'EXISTENTE' | 'NAO_INFORMADA' | ''
  numeroMatriz: string
  situacaoArte: 'CRIAR' | 'CLIENTE_ENVIA' | 'EXISTENTE_SEM_ALTERACAO' | 'EXISTENTE_COM_ALTERACAO' | 'NAO_INFORMADA' | ''
  exigeProva: boolean
  referenciaOrigemTipo: 'CALCULO' | 'PROPOSTA' | 'OP' | 'PEDIDO' | ''
  referenciaOrigemNumero: string
}

/**
 * Deriva o Tipo_Pedido no front (espelho de status-fiel.motor.ts no back).
 * Só para exibir em tempo real; a fonte da verdade é o back.
 */
function derivarTipoFront(faca: string, arte: string): { tipo: 'REPETICAO' | 'ALTERACAO' | 'PRODUTO_NOVO'; aConfirmar: boolean } {
  const f = faca || 'NAO_INFORMADA'
  const a = arte || 'NAO_INFORMADA'
  if (f === 'NOVA' || a === 'CRIAR') return { tipo: 'PRODUTO_NOVO', aConfirmar: false }
  if (a === 'EXISTENTE_COM_ALTERACAO' || a === 'CLIENTE_ENVIA') return { tipo: 'ALTERACAO', aConfirmar: false }
  if (f === 'EXISTENTE' && a === 'EXISTENTE_SEM_ALTERACAO') return { tipo: 'REPETICAO', aConfirmar: false }
  return { tipo: 'PRODUTO_NOVO', aConfirmar: true }
}

const TIPO_DERIVADO_LABEL: Record<string, string> = {
  REPETICAO: 'Repetição', ALTERACAO: 'Alteração', PRODUTO_NOVO: 'Produto novo',
}
/** Tipo derivado (novo) → tipoPedido legado para compat. do payload. */
function tipoLegadoDe(tipo: 'REPETICAO' | 'ALTERACAO' | 'PRODUTO_NOVO', exigeProva: boolean): 'REPETICAO' | 'MOSTRUARIO' | 'NOVO' {
  if (exigeProva) return 'MOSTRUARIO'
  if (tipo === 'REPETICAO') return 'REPETICAO'
  return 'NOVO'
}

interface ClienteOpc { id: string; razaoSocial: string; nomeFantasia?: string | null; cpfCnpj: string; uf?: string | null; cidade?: string | null; telefone?: string | null }
interface ProdutoOpc { id: string; nome: string; codigo: string; imagemUrl?: string | null; descricao?: string | null; gramatura?: number | string | null }
interface PrazoOpc { id: string; descricao: string; dias: number; parcelas: number }
interface AcabamentoOpc { id: string; nome: string }

const COMPOSICOES_PP: Record<string, string[]> = {
  CARTAO: ['Cartão'],
  CARTAO_MICRO: ['Cartão', 'Microondulado'],
  CARTAO_CARTAO: ['Cartão', 'Cartão (2ª camada)'],
}

const VAZIO: FormState = {
  origem: 'INTERNA', tipoPedido: 'NOVO', clienteNome: '', clienteCpfCnpj: '', clienteTelefone: '', jaCliente: false,
  mercado: '', ufOrigem: '', cidade: '', tipoEntrega: '', entregaFracionadaDias: '', dataEntrega: '', prazoPagamento: '',
  produtoNome: '', tipoEmbalagem: '', quantidade: '', cartao: '', gramatura: '', medidasTexto: '',
  cartaoFsc: false, corteInternoVerso: false, passtime: false, acabamentos: '', matriz: '',
  acabamentoManual: false, quantidadePorVolume: '', variacoesArte: '', exportacao: '', dataValidade: '',
  discriminacao: '', observacoes: '', exigeAmostra: false, solicitaAlteracao: false,
  clienteId: null, produtoId: null, prazoPagamentoId: null, acabamentosSelecionados: [], tiragensTexto: '',
  materiaPrimaCamadas: [], entregaMesmoEndereco: true, entregaEndereco: '', alteracaoImpressao: '', explicacaoArte: '', numeroCompraCliente: '', acondicionamento: '',
  imagemFaca: '',
  situacaoCliente: '', situacaoFaca: '', numeroMatriz: '', situacaoArte: '', exigeProva: false,
  referenciaOrigemTipo: '', referenciaOrigemNumero: '',
}

export default function PedidoPropostaForm({ pedidoId }: { pedidoId?: string }) {
  const router = useRouter()
  const editando = !!pedidoId
  const [form, setForm] = useState<FormState>(VAZIO)
  const [loading, setLoading] = useState(editando)
  const [salvando, setSalvando] = useState(false)
  const [buscandoCnpj, setBuscandoCnpj] = useState(false)
  const [anexos, setAnexos] = useState<AnexoMeta[]>([])
  const [idAtual, setIdAtual] = useState<string | undefined>(pedidoId)
  const fileRef = useRef<HTMLInputElement>(null)
  // Imagem da faca: input dedicado (lida como dataURL e guardada em form.imagemFaca,
  // salva junto com o RFQ — funciona mesmo antes de o pedido existir).
  const facaRef = useRef<HTMLInputElement>(null)

  // Revisão 3 — busca cliente/produto, prazos e checklist de acabamentos.
  const [clienteOpcoes, setClienteOpcoes] = useState<ClienteOpc[]>([])
  const [clienteBusca, setClienteBusca] = useState('')
  const [produtoOpcoes, setProdutoOpcoes] = useState<ProdutoOpc[]>([])
  const [produtoBusca, setProdutoBusca] = useState('')
  const [produtoSel, setProdutoSel] = useState<ProdutoOpc | null>(null)
  const [prazos, setPrazos] = useState<PrazoOpc[]>([])
  const [acabamentosCad, setAcabamentosCad] = useState<AcabamentoOpc[]>([])
  const [dirty, setDirty] = useState(false)
  const [vendedores, setVendedores] = useState<Array<{ value: string; label: string }>>([])
  const [representantes, setRepresentantes] = useState<Array<{ value: string; label: string }>>([])


  // Representantes (Portal Representante) e vendedores ativos — obrigatórios
  // conforme a origem do pedido. Rota do Comercial (não exige ADMIN/Vendas).
  useEffect(() => {
    api.get('/orcamento-grafico/pedidos-proposta/opcoes-origem')
      .then(({ data }) => {
        setRepresentantes((data?.representantes ?? []).map((r: { id: string; nome: string }) => ({ value: r.id, label: r.nome })))
        setVendedores((data?.vendedores ?? []).map((v: { id: string; nome: string }) => ({ value: v.id, label: v.nome })))
      })
      .catch(() => { setRepresentantes([]); setVendedores([]) })
  }, [])

  // Ponto 2 — modal "novo prazo" inline (sem sair do cadastro)
  const [prazoModal, setPrazoModal] = useState(false)
  const [prazoDesc, setPrazoDesc] = useState('')
  const [prazoDias, setPrazoDias] = useState<number | ''>(0)
  const [prazoParc, setPrazoParc] = useState<number | ''>(1)
  const [salvandoPrazo, setSalvandoPrazo] = useState(false)
  // Prazo travado: o orçamento vinculado já tem cálculo (o prazo só muda no orçamento).
  const [prazoTravado, setPrazoTravado] = useState<string | null>(null)
  const [prazoPadraoCliente, setPrazoPadraoCliente] = useState<string | null>(null)
  useEffect(() => {
    setPrazoTravado(null)
    if (!idAtual) return
    let ativo = true
    api
      .get(`/orcamento-grafico/pedidos-proposta/${idAtual}/situacao-prazo`)
      .then(({ data }) => { if (ativo) setPrazoTravado(data?.travado ? String(data.motivo ?? 'Prazo definido no orçamento.') : null) })
      .catch(() => { if (ativo) setPrazoTravado(null) })
    return () => { ativo = false }
  }, [idAtual])

  // Ponto 4 — modal "novo cliente" inline
  const [clienteModal, setClienteModal] = useState(false)
  const [novoCli, setNovoCli] = useState({ razaoSocial: '', nomeFantasia: '', cpfCnpj: '', uf: '', cidade: '' })
  const [salvandoCli, setSalvandoCli] = useState(false)

  // Acabamento livre (quando não está no cadastro) — nome digitado
  const [acabLivre, setAcabLivre] = useState('')

  // Comboboxes: tipos de embalagem e suportes (cartão) cadastrados
  const [tiposEmb, setTiposEmb] = useState<string[]>([])
  const [suportes, setSuportes] = useState<string[]>([])
  const [suportesCat, setSuportesCat] = useState<Array<{ descricao: string; tipoSuporte: string; gramaturas: string[] }>>([])
  const [acondOpc, setAcondOpc] = useState<string[]>([])
  const [microsCat, setMicrosCat] = useState<Array<{ descricao: string; tipoSuporte: string; gramaturas: string[] }>>([])

  // Ponto 3 — modal de imagem ampliada
  const [imgAmpliada, setImgAmpliada] = useState<string | null>(null)

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => { setForm((f) => ({ ...f, [k]: v })); setDirty(true) }

  // Matéria-prima por camadas (mesma regra do Portal do Representante).
  const camadasForm = form.materiaPrimaCamadas.length
    ? form.materiaPrimaCamadas
    : [{ funcao: 'Cartão', suporte: form.cartao, gramatura: form.gramatura }]
  const composicaoAtual = camadasForm.some((c) => c.funcao === 'Microondulado')
    ? 'CARTAO_MICRO' : camadasForm.length > 1 ? 'CARTAO_CARTAO' : 'CARTAO'
  function aplicarCamadas(novas: FormState['materiaPrimaCamadas']) {
    set('materiaPrimaCamadas', novas)
    set('cartao', novas.map((c) => c.suporte).filter(Boolean).join(' + '))
    set('gramatura', novas.map((c) => c.gramatura).filter(Boolean).join('+'))
  }
  function trocarComposicao(v: string) {
    const defs = COMPOSICOES_PP[v] ?? COMPOSICOES_PP.CARTAO
    aplicarCamadas(defs.map((funcao, i) => ({
      funcao, suporte: camadasForm[i]?.suporte ?? '', gramatura: camadasForm[i]?.gramatura ?? '',
    })))
  }
  function suportesDaCamada(funcao: string) {
    const micro = suportesCat.filter((s) => /MICRO/i.test(s.tipoSuporte))
    const cartao = suportesCat.filter((s) => !/MICRO/i.test(s.tipoSuporte))
    const lista = funcao === 'Microondulado'
      ? (microsCat.length ? microsCat : micro.length ? micro : suportesCat)
      : (cartao.length ? cartao : suportesCat)
    return Array.from(new Set(lista.map((s) => s.descricao)))
  }
  function gramaturasDe(suporte: string) {
    return [...microsCat, ...suportesCat].find((s) => s.descricao === suporte)?.gramaturas ?? []
  }

  useEffect(() => {
    if (!pedidoId) return
    setLoading(true)
    api.get(`/orcamento-grafico/pedidos-proposta/${pedidoId}`)
      .then(({ data }) => {
        setForm({ ...VAZIO, ...sanitizar(data) })
        setAnexos(Array.isArray(data.anexos) ? data.anexos.filter((x: { categoria?: string }) => x.categoria !== 'AUDIO_EXPLICACAO') : [])
        // Carrega a foto/características do produto vinculado (se houver).
        if (data.produtoId) {
          api.get(`/produtos/${data.produtoId}`)
            .then((r) => setProdutoSel(r.data))
            .catch(() => { /* produto removido — ignora */ })
        }
      })
      .catch(() => notifications.show({ title: 'Erro', message: 'Falha ao carregar o pedido.', color: 'red' }))
      .finally(() => setLoading(false))
  }, [pedidoId])

  function sanitizar(d: any): Partial<FormState> {
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(VAZIO) as (keyof FormState)[]) {
      if (d[k] !== undefined && d[k] !== null) out[k] = d[k]
    }
    // Opcionais (fora do VAZIO): sem isso o representante/vendedor gravado não aparecia na edição.
    if (d.representanteId) out.representanteId = d.representanteId
    if (d.vendedorId) out.vendedorId = d.vendedorId
    if (Array.isArray(d.acabamentosSelecionados)) out.acabamentosSelecionados = d.acabamentosSelecionados
    if (Array.isArray(d.materiaPrimaCamadas)) {
      out.materiaPrimaCamadas = d.materiaPrimaCamadas.map((c: { funcao?: string; suporte?: string; gramatura?: string | null }) => ({
        funcao: c.funcao ?? '', suporte: c.suporte ?? '', gramatura: c.gramatura ?? '',
      }))
    }
    if (typeof d.dataEntrega === 'string') out.dataEntrega = d.dataEntrega.slice(0, 10)
    // Tiragens: usa o texto se existir; senão deriva da quantidade numérica.
    if (!out.tiragensTexto && d.quantidade != null) out.tiragensTexto = String(d.quantidade)
    return out as Partial<FormState>
  }

  // Ponto 3 — guarda de navegação: enquanto houver alterações não salvas,
  // avisa ao sair da tela (menu lateral usa confirmarNavegacaoOuBloquear) e
  // ao fechar/recarregar a aba (beforeunload).
  useEffect(() => {
    if (dirty) {
      ativarGuardaNavegacao('Há alterações não salvas neste pedido/proposta. Deseja sair sem salvar?')
    } else {
      desativarGuardaNavegacao()
    }
    return () => desativarGuardaNavegacao()
  }, [dirty])

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!dirty) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  // Carrega prazos (Select) e acabamentos cadastrados (checklist) uma vez.
  useEffect(() => {
    api.get('/orcamento-grafico/pedidos-proposta/prazos-pagamento')
      .then(({ data }) => setPrazos(Array.isArray(data) ? data : []))
      .catch(() => setPrazos([]))
    // Catálogo comercial ÚNICO (mesmas listas do Portal do Representante).
    api.get('/orcamento-grafico/pedidos-proposta/catalogo-comercial')
      .then(({ data }) => {
        setAcabamentosCad((data?.acabamentos ?? []).map((a: { id: string; nome: string }) => ({ id: a.id, nome: a.nome })))
        setTiposEmb((data?.tiposEmbalagem ?? []).map((t: { descricao: string }) => t.descricao).filter(Boolean))
        setSuportes((data?.suportes ?? []).map((s: { descricao: string }) => s.descricao).filter(Boolean))
        setSuportesCat(data?.suportes ?? [])
        setMicrosCat(data?.microondulados ?? [])
        const doCatalogo: string[] = (data?.acondicionamentos ?? []).map((a: { nome: string }) => a.nome)
        setAcondOpc(Array.from(new Set((doCatalogo.length > 0 ? doCatalogo : [...SUG_ACONDICIONAMENTO])
          .map((n: string) => n.trim()).filter(Boolean))))
      })
      .catch(() => { setAcabamentosCad([]); setTiposEmb([]); setSuportes([]); setSuportesCat([]); setAcondOpc([...SUG_ACONDICIONAMENTO]) })
  }, [])

  // Busca de cliente do cadastro (debounce simples).
  useEffect(() => {
    if (!clienteBusca.trim() || clienteBusca.trim().length < 2) { setClienteOpcoes([]); return }
    const t = setTimeout(() => {
      api.get('/clientes', { params: { busca: clienteBusca.trim(), limit: 10 } })
        .then(({ data }) => setClienteOpcoes(Array.isArray(data?.data) ? data.data : []))
        .catch(() => setClienteOpcoes([]))
    }, 300)
    return () => clearTimeout(t)
  }, [clienteBusca])

  // Busca de produto do cadastro (debounce simples).
  useEffect(() => {
    if (!produtoBusca.trim() || produtoBusca.trim().length < 2) { setProdutoOpcoes([]); return }
    const t = setTimeout(() => {
      api.get('/produtos', { params: { busca: produtoBusca.trim(), limit: 10 } })
        .then(({ data }) => setProdutoOpcoes(Array.isArray(data?.data) ? data.data : []))
        .catch(() => setProdutoOpcoes([]))
    }, 300)
    return () => clearTimeout(t)
  }, [produtoBusca])

  // Ao escolher um cliente do cadastro, preenche nome/CNPJ/UF/cidade + vincula.
  function selecionarCliente(c: ClienteOpc) {
    setForm((f) => ({
      ...f,
      clienteId: c.id,
      clienteNome: c.razaoSocial,
      clienteCpfCnpj: c.cpfCnpj || f.clienteCpfCnpj,
      clienteTelefone: c.telefone || f.clienteTelefone,
      ufOrigem: c.uf || f.ufOrigem,
      cidade: c.cidade || f.cidade,
      jaCliente: true,
    }))
    setDirty(true)
    setClienteOpcoes([])
    setClienteBusca('')
    // Prazo padrão = o mais usado pelo cliente (só preenche se ainda não houver prazo).
    api
      .get(`/orcamento-grafico/clientes/${c.id}/prazos`)
      .then(({ data }) => {
        const padrao = data?.padrao as { prazoId: string | null; descricao: string } | null
        setPrazoPadraoCliente(padrao?.descricao ?? null)
        if (padrao?.prazoId && !prazoTravado) {
          setForm((f) => (f.prazoPagamentoId ? f : { ...f, prazoPagamentoId: padrao.prazoId, prazoPagamento: padrao.descricao }))
        }
      })
      .catch(() => setPrazoPadraoCliente(null))
  }

  // Ao escolher um produto do cadastro, traz nome/foto + busca características
  // (cartão/gramatura/cores/medidas/formato) do CalculoGrafico migrado e preenche
  // os campos VAZIOS (não sobrescreve o que o usuário já digitou).
  async function selecionarProduto(p: ProdutoOpc) {
    setProdutoSel(p)
    setForm((f) => ({
      ...f,
      produtoId: p.id,
      produtoNome: p.nome || f.produtoNome,
      tipoPedido: 'REPETICAO', // produto do cadastro = repetição
    }))
    setDirty(true)
    setProdutoOpcoes([])
    setProdutoBusca('')
    try {
      const { data } = await api.get(`/orcamento-grafico/pedidos-proposta/caracteristicas-produto/${p.id}`)
      if (data?.produto?.imagemUrl) setProdutoSel((s) => (s ? { ...s, imagemUrl: data.produto.imagemUrl } : s))
      const c = data?.caracteristicas
      if (c) {
        setForm((f) => ({
          ...f,
          cartao: f.cartao || c.cartao || f.cartao,
          gramatura: f.gramatura || c.gramatura || f.gramatura,
          medidasTexto: f.medidasTexto || c.medidasTexto || f.medidasTexto,
          // cores da engenharia vão para "Variações de arte" (campo textual livre
          // mais próximo) + acabamentos ricos não alteram o checklist aqui.
          variacoesArte: f.variacoesArte || c.cores || f.variacoesArte,
        }))
        if (c.temCalculo) {
          notifications.show({ title: 'Características', message: 'Dados do cálculo de origem preenchidos nos campos vazios.', color: 'green' })
        }
      }
    } catch { /* sem características — mantém o que já está */ }
  }

  // Alterna/edita um acabamento no checklist.
  function toggleAcabamento(nome: string, acabamentoId: string | null, marcado: boolean) {
    setForm((f) => {
      const lista = [...f.acabamentosSelecionados]
      const idx = lista.findIndex((a) => a.nome === nome)
      if (idx >= 0) lista[idx] = { ...lista[idx], marcado }
      else lista.push({ acabamentoId, nome, marcado, detalhe: '' })
      return { ...f, acabamentosSelecionados: lista }
    })
    setDirty(true)
  }
  function setDetalheAcabamento(nome: string, detalhe: string) {
    setForm((f) => {
      const lista = [...f.acabamentosSelecionados]
      const idx = lista.findIndex((a) => a.nome === nome)
      if (idx >= 0) lista[idx] = { ...lista[idx], detalhe }
      return { ...f, acabamentosSelecionados: lista }
    })
    setDirty(true)
  }
  function estadoAcabamento(nome: string) {
    return form.acabamentosSelecionados.find((a) => a.nome === nome)
  }

  // Adiciona um acabamento LIVRE (fora do cadastro) ao checklist, já marcado.
  function adicionarAcabamentoLivre() {
    const nome = acabLivre.trim()
    if (!nome) return
    if (form.acabamentosSelecionados.some((a) => a.nome === nome)) { setAcabLivre(''); return }
    setForm((f) => ({ ...f, acabamentosSelecionados: [...f.acabamentosSelecionados, { acabamentoId: null, nome, marcado: true, detalhe: '' }] }))
    setDirty(true)
    setAcabLivre('')
  }

  // Ponto 2 — cria um prazo e já seleciona, sem fechar o cadastro do pedido.
  async function salvarPrazoInline() {
    if (!prazoDesc.trim()) { notifications.show({ message: 'Informe a descrição do prazo.', color: 'red' }); return }
    setSalvandoPrazo(true)
    try {
      const { data } = await api.post('/orcamento-grafico/pedidos-proposta/prazos-pagamento', {
        descricao: prazoDesc.trim(),
        dias: prazoDias === '' ? 0 : Number(prazoDias),
        parcelas: prazoParc === '' ? 1 : Number(prazoParc),
      })
      // Recarrega e seleciona o recém-criado.
      const { data: lista } = await api.get('/orcamento-grafico/pedidos-proposta/prazos-pagamento')
      setPrazos(Array.isArray(lista) ? lista : [])
      setForm((f) => ({ ...f, prazoPagamentoId: data.id, prazoPagamento: data.descricao }))
      setDirty(true)
      setPrazoModal(false)
      setPrazoDesc(''); setPrazoDias(0); setPrazoParc(1)
      notifications.show({ title: 'Prazo criado', message: data.descricao, color: 'green' })
    } catch (err: any) {
      const msg = err?.response?.data?.code === 'DUPLICADO' ? 'Já existe um prazo com essa descrição.' : (err?.response?.data?.message || 'Falha ao criar prazo')
      notifications.show({ title: 'Erro', message: msg, color: 'red' })
    } finally {
      setSalvandoPrazo(false)
    }
  }

  // Ponto 4 — cadastra um cliente novo na tabela de clientes e vincula ao RFQ.
  async function salvarClienteInline() {
    if (!novoCli.razaoSocial.trim() || !novoCli.cpfCnpj.trim()) {
      notifications.show({ message: 'Informe razão social e CPF/CNPJ.', color: 'red' }); return
    }
    setSalvandoCli(true)
    try {
      const { data } = await api.post('/clientes', {
        razaoSocial: novoCli.razaoSocial.trim(),
        nomeFantasia: novoCli.nomeFantasia.trim() || undefined,
        cpfCnpj: novoCli.cpfCnpj.replace(/\D/g, ''),
        uf: novoCli.uf.trim() || undefined,
        cidade: novoCli.cidade.trim() || undefined,
      })
      selecionarCliente({ id: data.id, razaoSocial: data.razaoSocial, cpfCnpj: data.cpfCnpj, uf: data.uf, cidade: data.cidade })
      setClienteModal(false)
      setNovoCli({ razaoSocial: '', nomeFantasia: '', cpfCnpj: '', uf: '', cidade: '' })
      notifications.show({ title: 'Cliente cadastrado', message: data.razaoSocial, color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao cadastrar cliente', color: 'red' })
    } finally {
      setSalvandoCli(false)
    }
  }

  async function buscarCnpj() {
    const digits = form.clienteCpfCnpj.replace(/\D/g, '')
    if (digits.length !== 14) {
      notifications.show({ message: 'Informe um CNPJ com 14 dígitos.', color: 'red' })
      return
    }
    setBuscandoCnpj(true)
    try {
      const { data } = await api.get(`/orcamento-grafico/cnpj/${digits}`)
      set('clienteNome', data?.razaoSocial || data?.nomeFantasia || form.clienteNome)
      if (data?.uf) set('ufOrigem', data.uf)
      if (data?.cidade || data?.municipio) set('cidade', data.cidade || data.municipio)
      set('jaCliente', false)
      notifications.show({ title: 'CNPJ', message: 'Dados preenchidos a partir da Receita.', color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'CNPJ', message: err?.response?.data?.message || 'Não encontrado.', color: 'orange' })
    } finally {
      setBuscandoCnpj(false)
    }
  }

  function montarPayload() {
    const p: Record<string, unknown> = { ...form }
    // Tiragens múltiplas em texto; `quantidade` = 1ª tiragem (compat.).
    const primeira = (form.tiragensTexto || '').split(',').map((s) => Number(s.replace(/\D/g, ''))).find((n) => Number.isFinite(n) && n > 0)
    p.quantidade = primeira ?? (form.quantidade === '' ? null : Number(form.quantidade))
    p.tiragensTexto = form.tiragensTexto.trim() || null
    p.tipoEntrega = form.tipoEntrega || null
    p.dataEntrega = form.dataEntrega || null
    p.exportacao = form.exportacao || null
    p.materiaPrimaCamadas = camadasForm.some((c) => c.suporte.trim())
      ? camadasForm.filter((c) => c.suporte.trim()).map((c) => ({ funcao: c.funcao, suporte: c.suporte.trim(), gramatura: c.gramatura.trim() || null }))
      : null
    p.entregaEndereco = form.entregaMesmoEndereco ? null : (form.entregaEndereco.trim() || null)
    p.alteracaoImpressao = form.alteracaoImpressao.trim() || null
    p.explicacaoArte = form.explicacaoArte.trim() || null
    p.numeroCompraCliente = form.numeroCompraCliente.trim() || null
    p.acondicionamento = form.acondicionamento.trim() || null
    // Imagem da faca: '' → null (não gravar string vazia).
    p.imagemFaca = form.imagemFaca ? form.imagemFaca : null
    // Tipo legado derivado das respostas (compat. do payload de criação).
    const d = derivarTipoFront(form.situacaoFaca, form.situacaoArte)
    p.tipoPedido = tipoLegadoDe(d.tipo, form.exigeProva)
    // Respostas_Pedido (status fiel) — só envia o que foi preenchido.
    p.situacaoCliente = form.situacaoCliente || (form.jaCliente ? 'EXISTENTE' : 'NOVO')
    p.situacaoFaca = form.situacaoFaca || undefined
    p.numeroMatriz = form.situacaoFaca === 'EXISTENTE' ? (form.numeroMatriz || null) : null
    p.situacaoArte = form.situacaoArte || undefined
    p.exigeProva = !!form.exigeProva
    p.referenciaOrigemTipo = form.referenciaOrigemTipo || null
    p.referenciaOrigemNumero = form.referenciaOrigemNumero.trim() || null
    return p
  }

  async function salvar() {
    if (!form.mercado.trim()) {
      notifications.show({ message: 'O campo Mercado é obrigatório.', color: 'red' })
      return
    }
    if (form.clienteCpfCnpj.replace(/\D/g, '').length < 11 && !form.clienteId) {
      notifications.show({ message: 'Informe o CNPJ/CPF do cliente (obrigatório).', color: 'red' })
      return
    }
    if (!form.cidade.trim()) {
      notifications.show({ message: 'Informe a cidade (obrigatório).', color: 'red' })
      return
    }
    if (form.clienteTelefone.replace(/\D/g, '').length < 8) {
      notifications.show({ message: 'Informe o telefone do cliente (obrigatório).', color: 'red' })
      return
    }
    if (!form.entregaMesmoEndereco && !form.entregaEndereco.trim()) {
      notifications.show({ message: 'Informe o endereço de entrega.', color: 'red' })
      return
    }
    if (form.origem === 'REPRESENTANTE' && !form.representanteId) {
      notifications.show({ message: 'Selecione o representante (campo "Representante" em Origem e tipo).', color: 'red' })
      return
    }
    if (form.origem === 'VENDEDOR' && !form.vendedorId) {
      notifications.show({ message: 'Selecione o vendedor (campo "Vendedor" em Origem e tipo).', color: 'red' })
      return
    }
    if (form.tipoEntrega === 'FRACIONADA' && !form.entregaFracionadaDias.trim()) {
      notifications.show({ message: 'Informe o intervalo de dias da entrega fracionada.', color: 'red' })
      return
    }
    setSalvando(true)
    try {
      if (idAtual) {
        await api.put(`/orcamento-grafico/pedidos-proposta/${idAtual}`, montarPayload())
        notifications.show({ title: 'Salvo', message: 'Pedido/Proposta atualizado.', color: 'green' })
      } else {
        const { data } = await api.post('/orcamento-grafico/pedidos-proposta', montarPayload())
        setIdAtual(data.id)
        notifications.show({ title: 'Criado', message: `Pedido/Proposta nº ${data.numero} criado.`, color: 'green' })
        router.replace(`/orcamento-grafico/pedidos/${data.id}`)
      }
      setDirty(false) // alterações persistidas — libera a navegação
      desativarGuardaNavegacao()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar.', color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  async function enviarImagem(file: File) {
    if (!idAtual) {
      notifications.show({ message: 'Salve o pedido antes de anexar imagens.', color: 'orange' })
      return
    }
    if (anexos.length >= 5) {
      notifications.show({ message: 'Limite de 5 imagens atingido.', color: 'orange' })
      return
    }
    const fd = new FormData()
    fd.append('file', file)
    try {
      await api.post(`/orcamento-grafico/pedidos-proposta/${idAtual}/anexos`, fd)
      const { data } = await api.get(`/orcamento-grafico/pedidos-proposta/${idAtual}/anexos`)
      setAnexos(Array.isArray(data) ? data.filter((x: { categoria?: string }) => x.categoria !== 'AUDIO_EXPLICACAO') : [])
    } catch (err: any) {
      const code = err?.response?.data?.code
      const msg = code === 'LIMITE_ANEXOS' ? 'Limite de 5 imagens.'
        : code === 'MIME_INVALIDO' ? 'Apenas imagens ou PDF são aceitos.'
        : code === 'ARQUIVO_GRANDE' ? 'Imagem acima de 10MB.'
        : err?.response?.data?.message || 'Falha ao enviar imagem.'
      notifications.show({ title: 'Imagem', message: msg, color: 'red' })
    }
  }

  // Lê a imagem da faca como dataURL (base64) e guarda em form.imagemFaca.
  // Limite ~5MB (fica confortável sob o teto do backend de ~8MB em base64).
  function selecionarImagemFaca(file: File) {
    if (!file.type.startsWith('image/')) {
      notifications.show({ message: 'Selecione um arquivo de imagem.', color: 'red' })
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      notifications.show({ message: 'Imagem da faca acima de 5MB.', color: 'red' })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      set('imagemFaca', String(reader.result || ''))
    }
    reader.onerror = () => notifications.show({ message: 'Falha ao ler a imagem.', color: 'red' })
    reader.readAsDataURL(file)
  }

  async function removerImagem(anexoId: string) {
    if (!idAtual) return
    try {
      await api.delete(`/orcamento-grafico/pedidos-proposta/${idAtual}/anexos/${anexoId}`)
      setAnexos((a) => a.filter((x) => x.id !== anexoId))
    } catch {
      notifications.show({ title: 'Imagem', message: 'Falha ao remover.', color: 'red' })
    }
  }

  function urlAnexo(anexoId: string): string {
    const token = getAuthToken()
    return `${API_BASE}/orcamento-grafico/pedidos-proposta/${idAtual}/anexos/${anexoId}?token=${token ?? ''}`
  }

  // Imprime o RFQ (PDF com todos os campos) em nova aba.
  function imprimirPdf() {
    if (!idAtual) return
    const token = getAuthToken()
    window.open(
      `${API_BASE}/orcamento-grafico/pedidos-proposta/${idAtual}/pdf?token=${token ?? ''}`,
      '_blank', 'noopener,noreferrer',
    )
  }

  if (loading) return <Center><Loader /></Center>

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Group>
          <Button variant="subtle" leftSection={<IconArrowLeft size={16} />} onClick={() => {
            if (dirty && !window.confirm('Há alterações não salvas. Deseja sair sem salvar?')) return
            desativarGuardaNavegacao()
            router.push('/orcamento-grafico/pedidos')
          }}>
            Voltar
          </Button>
          <Title order={3}>{editando ? 'Editar Pedido / Proposta' : 'Novo Pedido / Proposta'}</Title>
        </Group>
        <Group gap="xs">
          {idAtual && (
            <Button variant="light" leftSection={<IconPrinter size={16} />} onClick={imprimirPdf}>Imprimir</Button>
          )}
          <Button leftSection={<IconDeviceFloppy size={16} />} loading={salvando} onClick={salvar}>Salvar</Button>
        </Group>
      </Group>

      {/* Origem / tipo */}
      <Paper withBorder p="md">
        <Text fw={600} mb="sm">Origem e tipo</Text>
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          <Select label="Origem" data={[
            { value: 'REPRESENTANTE', label: 'Representante' },
            { value: 'VENDEDOR', label: 'Vendedor' },
            { value: 'INTERNA', label: 'Venda interna' },
          ]} value={form.origem} onChange={(v) => {
            const o = (v as FormState['origem']) || 'INTERNA'
            set('origem', o)
            if (o !== 'VENDEDOR' && o !== 'INTERNA') set('vendedorId', null)
            if (o !== 'REPRESENTANTE' && o !== 'INTERNA') set('representanteId', null)
          }} />
          {(form.origem === 'REPRESENTANTE' || form.origem === 'INTERNA') && (
            <Select label="Representante" required={form.origem === 'REPRESENTANTE'} searchable clearable
              placeholder={representantes.length ? 'Selecione o representante' : 'Nenhum representante ativo'}
              nothingFoundMessage="Nenhum representante encontrado"
              data={representantes} value={form.representanteId ?? null}
              onChange={(v) => set('representanteId', v)} />
          )}
          {(form.origem === 'VENDEDOR' || form.origem === 'INTERNA') && (
            <Select label="Vendedor" required={form.origem === 'VENDEDOR'} searchable clearable
              placeholder={vendedores.length ? 'Selecione o vendedor' : 'Nenhum vendedor cadastrado'}
              nothingFoundMessage="Nenhum vendedor encontrado"
              data={vendedores} value={form.vendedorId ?? null}
              onChange={(v) => set('vendedorId', v)} />
          )}
          <div>
            <Text size="sm" fw={500} mb={4}>Tipo de pedido (derivado)</Text>
            {(() => {
              const d = derivarTipoFront(form.situacaoFaca, form.situacaoArte)
              return (
                <Group gap={6}>
                  <Badge size="lg" color={d.tipo === 'REPETICAO' ? 'cyan' : d.tipo === 'ALTERACAO' ? 'grape' : 'blue'}>
                    {TIPO_DERIVADO_LABEL[d.tipo]}
                  </Badge>
                  {d.aConfirmar && <Badge variant="light" color="yellow">a confirmar</Badge>}
                </Group>
              )
            })()}
            <Text size="xs" c="dimmed" mt={4}>Calculado pelas respostas abaixo.</Text>
          </div>
          <Switch label="Exige prova (mostruário)" checked={form.exigeProva}
            onChange={(e) => { set('exigeProva', e.currentTarget.checked); set('exigeAmostra', e.currentTarget.checked) }} mt="lg" />
          <Switch label="Solicita alteração (arte ou faca)" checked={form.solicitaAlteracao}
            onChange={(e) => set('solicitaAlteracao', e.currentTarget.checked)} mt="lg" />
        </SimpleGrid>
      </Paper>

      {/* Classificação — fatos do pedido (Respostas_Pedido) */}
      <Paper withBorder p="md">
        <Text fw={600} mb={4}>Classificação do pedido</Text>
        <Text size="xs" c="dimmed" mb="sm">
          Responda os fatos; o sistema deriva o tipo (Repetição / Alteração / Produto novo).
        </Text>
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          <Select label="Situação do cliente" clearable
            data={[{ value: 'NOVO', label: 'Cliente novo' }, { value: 'EXISTENTE', label: 'Já é cliente' }]}
            value={form.situacaoCliente || null}
            onChange={(v) => { set('situacaoCliente', (v as FormState['situacaoCliente']) || ''); set('jaCliente', v === 'EXISTENTE') }}
            comboboxProps={{ withinPortal: true }}
          />
          <Select label="Situação da faca" clearable
            data={[
              { value: 'NOVA', label: 'Faca nova' },
              { value: 'EXISTENTE', label: 'Faca existente (da casa)' },
              { value: 'NAO_INFORMADA', label: 'Não informada' },
            ]}
            value={form.situacaoFaca || null}
            onChange={(v) => set('situacaoFaca', (v as FormState['situacaoFaca']) || '')}
            comboboxProps={{ withinPortal: true }}
          />
          <MatrizFacaSelect label="Nº da matriz (se existente)"
            value={form.numeroMatriz}
            disabled={form.situacaoFaca !== 'EXISTENTE'}
            onChange={(v) => set('numeroMatriz', v ?? '')}
            comboboxProps={{ withinPortal: true }}
          />
          <Select label="Situação da arte" clearable
            data={[
              { value: 'CRIAR', label: 'Criar arte' },
              { value: 'CLIENTE_ENVIA', label: 'Cliente envia a arte' },
              { value: 'EXISTENTE_SEM_ALTERACAO', label: 'Existente, sem alteração' },
              { value: 'EXISTENTE_COM_ALTERACAO', label: 'Existente, com alteração' },
              { value: 'NAO_INFORMADA', label: 'Não informada' },
            ]}
            value={form.situacaoArte || null}
            onChange={(v) => set('situacaoArte', (v as FormState['situacaoArte']) || '')}
            comboboxProps={{ withinPortal: true }}
          />
          {form.situacaoArte === 'EXISTENTE_COM_ALTERACAO' && (
            <Textarea label="Alteração na impressão" autosize minRows={2}
              description="Somente a impressão pode ser alterada na repetição."
              value={form.alteracaoImpressao} onChange={(e) => set('alteracaoImpressao', e.currentTarget.value)} />
          )}
          <TextInput label="Nº da compra do cliente" maxLength={60}
            value={form.numeroCompraCliente} onChange={(e) => set('numeroCompraCliente', e.currentTarget.value)} />
          <Textarea label="Explicação da arte" autosize minRows={2} maxLength={4000}
            description="Nova arte ou alteração: o que o cliente quer. O áudio do representante aparece no resumo do pedido."
            value={form.explicacaoArte} onChange={(e) => set('explicacaoArte', e.currentTarget.value)} />
          {pedidoId && <ExplicacaoArteBloco pedidoId={pedidoId} />}
          <Select label="Referência de origem (tipo)" clearable
            data={[
              { value: 'CALCULO', label: 'Cálculo' }, { value: 'PROPOSTA', label: 'Proposta' },
              { value: 'OP', label: 'OP' }, { value: 'PEDIDO', label: 'Pedido' },
            ]}
            value={form.referenciaOrigemTipo || null}
            onChange={(v) => set('referenciaOrigemTipo', (v as FormState['referenciaOrigemTipo']) || '')}
            comboboxProps={{ withinPortal: true }}
          />
          <TextInput label="Referência de origem (número)" placeholder="Ex.: 12992"
            value={form.referenciaOrigemNumero}
            onChange={(e) => set('referenciaOrigemNumero', e.currentTarget.value)}
          />
        </SimpleGrid>
      </Paper>

      {/* Cliente */}
      <Paper withBorder p="md">
        <Text fw={600} mb="sm">Cliente</Text>
        <Group align="flex-end" gap="xs" mb="sm">
          <Autocomplete
            label="Buscar no cadastro de clientes"
            placeholder="Digite razão social, nome fantasia, CNPJ ou código..."
            leftSection={<IconSearch size={16} />}
            data={clienteOpcoes.map((c) => ({
              value: c.id,
              label: `${c.razaoSocial}${c.nomeFantasia ? ` (${c.nomeFantasia})` : ''}${c.cpfCnpj ? ` — ${c.cpfCnpj}` : ''}`,
            }))}
            value={clienteBusca}
            onChange={setClienteBusca}
            onOptionSubmit={(id) => { const c = clienteOpcoes.find((x) => x.id === id); if (c) selecionarCliente(c) }}
            comboboxProps={{ withinPortal: true }}
            style={{ flex: 1 }}
          />
          <Button variant="light" leftSection={<IconPlus size={16} />} onClick={() => {
            setNovoCli({ razaoSocial: form.clienteNome || '', nomeFantasia: '', cpfCnpj: form.clienteCpfCnpj || '', uf: form.ufOrigem || '', cidade: form.cidade || '' })
            setClienteModal(true)
          }}>
            Cadastrar novo
          </Button>
        </Group>
        {form.clienteId && (
          <Badge color="teal" variant="light" mb="sm">Cliente do cadastro vinculado</Badge>
        )}
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Group align="flex-end" gap="xs">
            <TextInput label="CNPJ" placeholder="00.000.000/0000-00" value={form.clienteCpfCnpj}
              onChange={(e) => set('clienteCpfCnpj', e.currentTarget.value)} style={{ flex: 1 }} />
            <Button variant="light" leftSection={<IconSearch size={16} />} loading={buscandoCnpj} onClick={buscarCnpj}>Receita</Button>
          </Group>
          <TextInput label="Razão social / Nome" value={form.clienteNome} onChange={(e) => set('clienteNome', e.currentTarget.value)} />
          <Switch label="Já é cliente" checked={form.jaCliente} onChange={(e) => set('jaCliente', e.currentTarget.checked)} />
          <Autocomplete label="Mercado (obrigatório)" data={SUG_MERCADO} value={form.mercado} onChange={(v) => set('mercado', v)} comboboxProps={{ withinPortal: true }} />
          <TextInput label="Telefone do cliente" required value={form.clienteTelefone}
            onChange={(e) => set('clienteTelefone', e.currentTarget.value)} />
          <Select label="UF de origem" searchable clearable
            data={['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO']}
            value={form.ufOrigem || null} onChange={(v) => set('ufOrigem', v ?? '')}
            comboboxProps={{ withinPortal: true }} />
          <MunicipioAutocomplete label="Cidade" required uf={form.ufOrigem} value={form.cidade}
            onChange={(nome) => set('cidade', nome)} onSelect={() => { /* nome já atualizado em onChange */ }} />
        </SimpleGrid>
      </Paper>

      {/* Entrega / pagamento */}
      <Paper withBorder p="md">
        <Text fw={600} mb="sm">Entrega e pagamento</Text>
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          <Select label="Entrega" clearable data={[
            { value: 'UNICA', label: 'Única' }, { value: 'FRACIONADA', label: 'Fracionada' },
          ]} value={form.tipoEntrega || null} onChange={(v) => set('tipoEntrega', (v as FormState['tipoEntrega']) || '')} />
          <TextInput type="date" label="Data de entrega" value={form.dataEntrega}
            onChange={(e) => set('dataEntrega', e.currentTarget.value)} />
          {form.tipoEntrega === 'FRACIONADA' && (
            <TextInput label="A cada quantos dias?" value={form.entregaFracionadaDias} onChange={(e) => set('entregaFracionadaDias', e.currentTarget.value)} />
          )}
          <div>
            <Group gap={4} align="flex-end" wrap="nowrap">
              <Select
                label="Prazo de pagamento (cadastro)"
                placeholder={prazos.length ? 'Selecione...' : 'Nenhum prazo cadastrado'}
                data={prazos.map((p) => ({ value: p.id, label: p.descricao }))}
                value={form.prazoPagamentoId}
                onChange={(v) => {
                  set('prazoPagamentoId', v)
                  const p = prazos.find((x) => x.id === v)
                  if (p) set('prazoPagamento', p.descricao) // espelha no texto livre p/ proposta/PDF
                }}
                clearable={!prazoTravado}
                searchable
                disabled={!!prazoTravado}
                description={prazoTravado ?? (prazoPadraoCliente ? `Mais usado pelo cliente: ${prazoPadraoCliente}` : undefined)}
                leftSection={prazoTravado ? <IconLock size={14} /> : undefined}
                comboboxProps={{ withinPortal: true }}
                style={{ flex: 1 }}
              />
              {!prazoTravado && (
                <ActionIcon variant="light" size="lg" aria-label="Novo prazo" onClick={() => setPrazoModal(true)}>
                  <IconPlus size={18} />
                </ActionIcon>
              )}
            </Group>
          </div>
          <div>
            <Switch label="Entrega no mesmo endereço do CNPJ" checked={form.entregaMesmoEndereco}
              onChange={(e) => set('entregaMesmoEndereco', e.currentTarget.checked)} mt="lg" />
          </div>
          {!form.entregaMesmoEndereco && (
            <Textarea label="Endereço de entrega" required autosize minRows={2}
              placeholder="Rua, número, bairro, cidade, UF, CEP"
              value={form.entregaEndereco} onChange={(e) => set('entregaEndereco', e.currentTarget.value)} />
          )}
        </SimpleGrid>
      </Paper>

      {/* Produto / técnico */}
      <Paper withBorder p="md">
        <Text fw={600} mb="sm">Produto e especificação</Text>
        <Group align="flex-start" mb="sm" wrap="nowrap">
          <Autocomplete
            label="Localizar no cadastro de produtos"
            placeholder="Digite nome, código ou EAN..."
            leftSection={<IconSearch size={16} />}
            data={produtoOpcoes.map((p) => ({ value: p.id, label: `${p.codigo} — ${p.nome}` }))}
            value={produtoBusca}
            onChange={setProdutoBusca}
            onOptionSubmit={(id) => { const p = produtoOpcoes.find((x) => x.id === id); if (p) selecionarProduto(p) }}
            comboboxProps={{ withinPortal: true }}
            style={{ flex: 1 }}
          />
          {produtoSel?.imagemUrl && (
            <Image
              src={produtoSel.imagemUrl}
              alt={produtoSel.nome}
              w={90}
              h={90}
              fit="cover"
              radius="sm"
              style={{ cursor: 'zoom-in' }}
              onClick={() => setImgAmpliada(produtoSel.imagemUrl!)}
            />
          )}
        </Group>
        {form.produtoId && produtoSel && (
          <Text size="xs" c="dimmed" mb="sm">
            Produto vinculado: {produtoSel.codigo} — {produtoSel.nome}
            {produtoSel.descricao ? ` · ${produtoSel.descricao}` : ''}
          </Text>
        )}
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          <TextInput label="Nome do produto" value={form.produtoNome} onChange={(e) => set('produtoNome', e.currentTarget.value)} />
          <Select
            label="Tipo de embalagem"
            placeholder="Selecione"
            searchable
            data={Array.from(new Set([...tiposEmb, ...(form.tipoEmbalagem ? [form.tipoEmbalagem] : [])]))}
            value={form.tipoEmbalagem || null}
            onChange={(v) => set('tipoEmbalagem', v ?? '')}
            comboboxProps={{ withinPortal: true }}
          />
          <TextInput
            label="Quantidade (tiragens)"
            description="Separe por vírgula: 1000, 5000, 8000"
            placeholder="1000, 5000, 8000, 10000"
            value={form.tiragensTexto}
            onChange={(e) => set('tiragensTexto', e.currentTarget.value)}
          />
          <TextInput label="Medidas (C x L x A mm)" value={form.medidasTexto} onChange={(e) => set('medidasTexto', e.currentTarget.value)} />
          <Autocomplete label="Variações de arte / cores" placeholder="4x0, 5x0, 2x0..." data={SUG_CORES} value={form.variacoesArte} onChange={(v) => set('variacoesArte', v)} comboboxProps={{ withinPortal: true }} />
          <TextInput label="Matriz (nova / anterior)" value={form.matriz} onChange={(e) => set('matriz', e.currentTarget.value)} />
          <TextInput label="Qtd. por volume" value={form.quantidadePorVolume} onChange={(e) => set('quantidadePorVolume', e.currentTarget.value)} />
          <Select label="Forma de acondicionamento" placeholder="Selecione" clearable searchable
            data={Array.from(new Set([...acondOpc, ...(form.acondicionamento ? [form.acondicionamento] : [])]))}
            value={form.acondicionamento || null}
            onChange={(v) => set('acondicionamento', v ?? '')}
            comboboxProps={{ withinPortal: true }} />
        </SimpleGrid>

        {/* Matéria-prima por camadas (caixa acoplada = mais de uma camada) */}
        <Divider my="sm" label="Matéria-prima" labelPosition="left" />
        <Select label="Composição" allowDeselect={false} maw={320}
          data={[
            { value: 'CARTAO', label: 'Cartão' },
            { value: 'CARTAO_MICRO', label: 'Cartão + Microondulado' },
            { value: 'CARTAO_CARTAO', label: 'Cartão + Cartão' },
          ]}
          value={composicaoAtual} onChange={(v) => v && trocarComposicao(v)}
          comboboxProps={{ withinPortal: true }} />
        {camadasForm.map((c, i) => (
          <SimpleGrid key={`${c.funcao}-${i}`} cols={{ base: 1, sm: 2 }} mt="xs">
            <Select label={`${c.funcao} - tipo`} placeholder="Selecione" searchable
              data={Array.from(new Set([...suportesDaCamada(c.funcao), ...(c.suporte ? [c.suporte] : [])]))}
              value={c.suporte || null}
              onChange={(v) => aplicarCamadas(camadasForm.map((x, j) => (j === i ? { ...x, suporte: v ?? '', gramatura: '' } : x)))}
              comboboxProps={{ withinPortal: true }} />
            <Autocomplete label={`${c.funcao} - gramatura`} placeholder="Ex.: 300"
              data={gramaturasDe(c.suporte).length ? gramaturasDe(c.suporte) : SUG_GRAMATURA}
              value={c.gramatura}
              onChange={(v) => aplicarCamadas(camadasForm.map((x, j) => (j === i ? { ...x, gramatura: v } : x)))}
              comboboxProps={{ withinPortal: true }} />
          </SimpleGrid>
        ))}
        <Group mt="sm" gap="lg">
          <Switch label="Cartão FSC" checked={form.cartaoFsc} onChange={(e) => set('cartaoFsc', e.currentTarget.checked)} />
          <Switch label="Impressão interna" checked={form.corteInternoVerso} onChange={(e) => set('corteInternoVerso', e.currentTarget.checked)} />
          <Switch label="Passtime (visor)" checked={form.passtime} onChange={(e) => set('passtime', e.currentTarget.checked)} />
        </Group>
        {/* Checklist de acabamentos (cadastrados + livres) + detalhe por item */}
        <div style={{ marginTop: 12 }}>
          <Text size="sm" fw={600} mb={4}>Acabamentos (marque e detalhe)</Text>
          <Stack gap={6}>
            {/* Lista combinada: cadastro (AcabamentoGrafico) + sugestões da planilha. */}
            {(() => {
              const nomesCad = acabamentosCad.map((a) => ({ id: a.id, nome: a.nome }))
              // Lista única: a mesma do Portal do Representante (catálogo comercial).
              return nomesCad
            })().map((a) => {
                const est = estadoAcabamento(a.nome)
                const marcado = !!est?.marcado
                const idReal = a.id.startsWith('sug-') ? null : a.id
                return (
                  <Group key={a.id} gap="xs" wrap="nowrap" align="center">
                    <Checkbox
                      label={a.nome}
                      checked={marcado}
                      onChange={(e) => toggleAcabamento(a.nome, idReal, e.currentTarget.checked)}
                      style={{ minWidth: 220 }}
                    />
                    {marcado && (
                      <TextInput
                        placeholder="Detalhe (ex.: verniz localizado no logo)"
                        size="xs"
                        value={est?.detalhe ?? ''}
                        onChange={(e) => setDetalheAcabamento(a.nome, e.currentTarget.value)}
                        style={{ flex: 1 }}
                      />
                    )}
                  </Group>
                )
              })}

              {/* Acabamentos LIVRES já adicionados (fora do cadastro e das sugestões) */}
              {form.acabamentosSelecionados
                .filter((a) => !a.acabamentoId
                  && !acabamentosCad.some((c) => c.nome === a.nome))
                .map((a) => (
                  <Group key={`livre-${a.nome}`} gap="xs" wrap="nowrap" align="center">
                    <Checkbox
                      label={a.nome}
                      checked={!!a.marcado}
                      onChange={(e) => toggleAcabamento(a.nome, null, e.currentTarget.checked)}
                      style={{ minWidth: 220 }}
                    />
                    <TextInput
                      placeholder="Detalhe"
                      size="xs"
                      value={a.detalhe ?? ''}
                      onChange={(e) => setDetalheAcabamento(a.nome, e.currentTarget.value)}
                      style={{ flex: 1 }}
                    />
                  </Group>
                ))}

            </Stack>
            {acabamentosCad.length === 0 && (
              <Text size="xs" c="dimmed" mt={4}>Nenhum acabamento disponível na lista comercial (cadastro de acabamentos).</Text>
            )}
          </div>
        <Textarea label="Acabamentos (texto livre / complemento)" mt="sm" minRows={2} value={form.acabamentos} onChange={(e) => set('acabamentos', e.currentTarget.value)} />
        <Textarea label="Discriminação (itens)" mt="sm" minRows={2} value={form.discriminacao} onChange={(e) => set('discriminacao', e.currentTarget.value)} />
        <Textarea label="Observações" mt="sm" minRows={2} value={form.observacoes} onChange={(e) => set('observacoes', e.currentTarget.value)} />
      </Paper>

      {/* Imagem da FACA do produto — informação técnica. Quando a proposta tem a
          faca/corte, o calculista a vê no orçamento junto com a foto do produto.
          Guardada como dataURL no form.imagemFaca e salva com o RFQ. */}
      <Paper withBorder p="md">
        <Group justify="space-between" mb="sm">
          <Text fw={600}>Imagem da faca</Text>
          <Group gap="xs">
            <Button variant="light" leftSection={<IconUpload size={16} />}
              onClick={() => facaRef.current?.click()}>
              {form.imagemFaca ? 'Trocar imagem' : 'Selecionar imagem'}
            </Button>
            {form.imagemFaca && (
              <Button variant="light" color="red" leftSection={<IconTrash size={16} />}
                onClick={() => set('imagemFaca', '')}>
                Remover
              </Button>
            )}
          </Group>
          <input ref={facaRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) selecionarImagemFaca(f); e.currentTarget.value = '' }} />
        </Group>
        {form.imagemFaca ? (
          <Image src={form.imagemFaca} alt="Imagem da faca" radius="sm" h={160} fit="contain"
            style={{ cursor: 'zoom-in' }} onClick={() => setImgAmpliada(form.imagemFaca)} />
        ) : (
          <Text size="xs" c="dimmed">
            Opcional. Normalmente a Pré-Impressão anexa a faca (menu Pré-Impressão). Se você já tiver o desenho, pode anexar aqui como sugestão.
          </Text>
        )}
      </Paper>

      {/* Imagens */}
      <Paper withBorder p="md">
        <Group justify="space-between" mb="sm">
          <Group gap="xs">
            <Text fw={600}>Anexos da amostra/arte (imagem ou PDF)</Text>
            <Badge variant="light" color="gray">{anexos.length}/5</Badge>
          </Group>
          <Button variant="light" leftSection={<IconUpload size={16} />} disabled={!idAtual || anexos.length >= 5}
            onClick={() => fileRef.current?.click()}>
            Adicionar anexo
          </Button>
          <input ref={fileRef} type="file" accept="image/*,application/pdf" style={{ display: 'none' }}
            onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) enviarImagem(f); e.currentTarget.value = '' }} />
        </Group>
        {!idAtual && <Text size="xs" c="dimmed">Salve o pedido para habilitar o anexo de imagens.</Text>}
        {anexos.length > 0 && (
          <SimpleGrid cols={{ base: 2, sm: 5 }}>
            {anexos.map((a) => (
              <div key={a.id} style={{ position: 'relative' }}>
                {a.tipo === 'application/pdf' ? (
                  <a href={urlAnexo(a.id)} target="_blank" rel="noreferrer"
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      height: 120, border: '1px solid var(--mantine-color-default-border)', borderRadius: 4, textDecoration: 'none',
                      padding: 6, textAlign: 'center' }}>
                    <IconFileTypePdf size={36} color="var(--mantine-color-red-6)" />
                    <Text size="xs" lineClamp={2} mt={4}>{a.nome}</Text>
                  </a>
                ) : (
                  <Image src={urlAnexo(a.id)} alt={a.nome} radius="sm" h={120} fit="cover"
                    style={{ cursor: 'zoom-in' }} onClick={() => setImgAmpliada(urlAnexo(a.id))} />
                )}
                <ActionIcon color="red" variant="filled" size="sm" style={{ position: 'absolute', top: 4, right: 4 }}
                  onClick={() => removerImagem(a.id)}>
                  <IconTrash size={14} />
                </ActionIcon>
              </div>
            ))}
          </SimpleGrid>
        )}
      </Paper>

      <Divider />
      <Group justify="flex-end">
        <Button leftSection={<IconDeviceFloppy size={16} />} loading={salvando} onClick={salvar}>Salvar</Button>
      </Group>

      {/* Modal — novo prazo (inline, sem sair do cadastro) */}
      <Modal opened={prazoModal} onClose={() => setPrazoModal(false)} title="Novo prazo de pagamento" centered>
        <Stack gap="md">
          <TextInput label="Descrição" placeholder="Ex.: 28/35/42, 30 dias, À vista" required value={prazoDesc} onChange={(e) => setPrazoDesc(e.currentTarget.value)} />
          <Group grow>
            <NumberInput label="Prazo médio (dias)" min={0} value={prazoDias} onChange={(v) => setPrazoDias(v === '' ? '' : Number(v))} />
            <NumberInput label="Parcelas" min={1} value={prazoParc} onChange={(v) => setPrazoParc(v === '' ? '' : Number(v))} />
          </Group>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setPrazoModal(false)}>Cancelar</Button>
            <Button loading={salvandoPrazo} onClick={salvarPrazoInline}>Salvar prazo</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Modal — novo cliente (grava na tabela de clientes e vincula) */}
      <Modal opened={clienteModal} onClose={() => setClienteModal(false)} title="Cadastrar novo cliente" centered>
        <Stack gap="md">
          <TextInput label="Razão social" required value={novoCli.razaoSocial} onChange={(e) => setNovoCli((c) => ({ ...c, razaoSocial: e.currentTarget.value }))} />
          <TextInput label="Nome fantasia" value={novoCli.nomeFantasia} onChange={(e) => setNovoCli((c) => ({ ...c, nomeFantasia: e.currentTarget.value }))} />
          <TextInput label="CPF/CNPJ" required value={novoCli.cpfCnpj} onChange={(e) => setNovoCli((c) => ({ ...c, cpfCnpj: e.currentTarget.value }))} />
          <Group grow>
            <TextInput label="UF" maxLength={2} value={novoCli.uf} onChange={(e) => setNovoCli((c) => ({ ...c, uf: e.currentTarget.value.toUpperCase() }))} />
            <TextInput label="Cidade" value={novoCli.cidade} onChange={(e) => setNovoCli((c) => ({ ...c, cidade: e.currentTarget.value }))} />
          </Group>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setClienteModal(false)}>Cancelar</Button>
            <Button loading={salvandoCli} onClick={salvarClienteInline}>Cadastrar e vincular</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Modal — imagem ampliada (ponto 3) */}
      <Modal opened={!!imgAmpliada} onClose={() => setImgAmpliada(null)} size="xl" centered withCloseButton title="Imagem">
        {imgAmpliada && <Image src={imgAmpliada} alt="Imagem ampliada" fit="contain" mah="75vh" />}
      </Modal>
    </Stack>
  )
}

// Center helper (evita import extra só p/ isso).
function Center({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>{children}</div>
}
