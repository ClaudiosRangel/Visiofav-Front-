'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Card, Textarea, NumberInput, Select, Checkbox, Button, Stack, Group, Title,
  Collapse, TextInput, Divider, SegmentedControl, Switch, SimpleGrid, Text, Autocomplete, Modal, ActionIcon,
  Alert, Badge, Loader, Paper, Progress, ThemeIcon, Box, FileButton, UnstyledButton, Tooltip, CloseButton,
} from '@mantine/core'
import {
  IconPlus, IconUser, IconPackage, IconTruckDelivery, IconPaperclip, IconCircleCheckFilled, IconSparkles,
  IconRepeat, IconFileUpload, IconSend, IconClipboardList, IconFileTypePdf, IconPhoto, IconAlertTriangle,
} from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { usePortalRepClientes, useConsultarCnpj, useCriarCliente } from '@/data/hooks/portal-rep-app/usePortalRepClientes'
import { useCriarSolicitacao } from '@/data/hooks/portal-rep-app/usePortalRepOrcamentos'
import { CidadeAutocomplete } from '@/components/portal-rep/CidadeAutocomplete'
import { portalRepApi } from '@/data/hooks/portal-rep-app/portal-rep-api'
import EntregasFracionadas, { LINHA_VAZIA, entregasValidas, type EntregaLinha, type ModoProgramacao } from '@/components/portal-rep/EntregasFracionadas'
import GradeVariacoes, {
  gradeVazia, gradeParaEntregas, totalGrade, pendenciasGrade, novaVariacao, type GradeEstado, type VariacaoFamilia,
} from '@/components/portal-rep/GradeVariacoes'
import ExplicacaoArte from '@/components/portal-rep/ExplicacaoArte'
import { useGravadorAudio } from '@/components/comercial/useGravadorAudio'
import {
  SUG_MERCADO, SUG_CORES, SUG_ACONDICIONAMENTO,
} from '@/app/(interna)/orcamento-grafico/pedidos/sugestoes-rfq'

// ─── Catálogo comercial único (mesmas listas de Pedidos/Propostas) ───────────
interface CatalogoComercial {
  tiposEmbalagem: Array<{ id: string; codigo: string; descricao: string }>
  acabamentos: Array<{ id: string; codigo: string; nome: string }>
  acondicionamentos: Array<{ id: string; nome: string }>
  suportes: Array<{ id: string; descricao: string; tipoSuporte: string; gramaturas: string[] }>
  /** Opções definidas na aba Microondulados do Catálogo do Portal. */
  microondulados?: Array<{ id: string; descricao: string; tipoSuporte: string; gramaturas: string[] }>
  prazos: Array<{ id: string; descricao: string }>
}

function useCatalogoComercial() {
  return useQuery<CatalogoComercial>({
    queryKey: ['portal-rep-catalogo-comercial'],
    queryFn: async () => (await portalRepApi.get('/catalogo/comercial')).data,
    staleTime: 5 * 60 * 1000,
  })
}

// Produtos do representante (pedido de Repetição), opcionalmente do cliente escolhido
function useMeusProdutos(clienteId: string | null, ativo: boolean) {
  return useQuery<Array<{ id: string; codigo: string; nome: string; ultimoPedidoEm: string | null }>>({
    queryKey: ['portal-rep-catalogo-meus-produtos', clienteId],
    enabled: ativo,
    queryFn: async () => {
      const { data } = await portalRepApi.get('/catalogo/meus-produtos', {
        params: clienteId ? { clienteId } : undefined,
      })
      return data
    },
    staleTime: 60 * 1000,
  })
}

// Pedidos concluídos de um produto (o representante escolhe qual repetir).
interface DadosPedidoOrigem {
  tipoEmbalagem: string; medidasTexto: string; cartao: string; gramatura: string
  camadas: Array<{ funcao: string; suporte: string; gramatura: string }>
  acabamentos: Array<{ acabamentoId: string | null; nome: string }>
  variacoesArte: string; situacaoFaca: string; numeroMatriz: string
  cartaoFsc: boolean; corteInternoVerso: boolean; passtime: boolean
  quantidadePorVolume: string; acondicionamento: string; tiragensTexto: string
  quemEnviaProposta: '' | 'REPRESENTANTE' | 'EMPRESA'
}
interface PedidoOrigem {
  chave: string; origem: 'PROPOSTA' | 'SOLICITACAO' | 'VENDA'; numero: number | null
  data: string; quantidade: number | null; situacao: string; resumo: string; dados: DadosPedidoOrigem | null
}

function usePedidosDoProduto(produtoId: string | null, clienteId: string | null) {
  return useQuery<{ pedidos: PedidoOrigem[] }>({
    queryKey: ['portal-rep-catalogo-pedidos-produto', produtoId, clienteId],
    enabled: !!produtoId,
    queryFn: async () => {
      const { data } = await portalRepApi.get(`/catalogo/meus-produtos/${produtoId}/pedidos`, {
        params: clienteId ? { clienteId } : undefined,
      })
      return data
    },
    staleTime: 60 * 1000,
  })
}

// Produtos já vendidos ao cliente (histórico) e famílias de variações dele.
interface FamiliaDoCliente {
  id: string; nome: string; vezes: number; ultimaData: string | null
  itens: Array<{ sigla: string; descricao: string; ultimaQuantidade: number | null }>
}
interface ProdutoVendido {
  sigla: string; descricao: string; produtoId: string | null; vezes: number
  ultimaData: string | null; ultimaQuantidade: number | null
}
function useProdutosDoCliente(clienteId: string | null, ativo: boolean) {
  return useQuery<{ familias: FamiliaDoCliente[]; produtos: ProdutoVendido[] }>({
    queryKey: ['portal-rep-catalogo-produtos-do-cliente', clienteId],
    enabled: ativo && !!clienteId,
    queryFn: async () => (await portalRepApi.get('/catalogo/produtos-do-cliente', { params: { clienteId } })).data,
    staleTime: 60 * 1000,
  })
}
const fmtData = (d: string | null) => (d ? new Date(d).toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' }) : '')

const MAX_ANEXOS = 5
const EXT_IMAGEM = /\.(jpe?g|png|gif|webp|bmp|tiff?|heic|heif|avif|ico)$/i
const ACCEPT_ANEXOS = 'application/pdf,.pdf,image/*,.heic,.heif,.tif,.tiff,.avif'
/** PDF ou imagem (menos SVG, por segurança); usa a extensão quando o navegador não informa o tipo (ex.: HEIC no Windows). */
function ehAnexoPermitido(f: File): boolean {
  if (f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)) return false
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return true
  return f.type.startsWith('image/') || EXT_IMAGEM.test(f.name)
}

const UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI',
  'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
]

type Composicao = 'CARTAO' | 'CARTAO_MICRO' | 'CARTAO_CARTAO'
const COMPOSICOES: Array<{ value: Composicao; label: string; camadas: string[] }> = [
  { value: 'CARTAO', label: 'Cartão', camadas: ['Cartão'] },
  { value: 'CARTAO_MICRO', label: 'Cartão + Microondulado', camadas: ['Cartão', 'Microondulado'] },
  { value: 'CARTAO_CARTAO', label: 'Cartão + Cartão', camadas: ['Cartão', 'Cartão (2ª camada)'] },
]

// ─── Visual da tela (só apresentação) ───────────────────────────────────────
function Secao({
  numero, icone, titulo, descricao, completo, opcional, children,
}: {
  numero: number
  icone: React.ReactNode
  titulo: string
  descricao?: string
  completo: boolean
  opcional?: boolean
  children: React.ReactNode
}) {
  return (
    <Paper
      withBorder radius="lg" p={{ base: 'md', sm: 'lg' }} shadow="xs"
      style={{
        borderLeft: `4px solid var(--mantine-color-${completo ? 'teal' : 'blue'}-6)`,
        transition: 'border-color 200ms, box-shadow 200ms',
      }}
    >
      <Group justify="space-between" align="flex-start" wrap="nowrap" mb="md">
        <Group gap="sm" wrap="nowrap" align="flex-start">
          <ThemeIcon size={40} radius="md" variant="light" color={completo ? 'teal' : 'blue'}>{icone}</ThemeIcon>
          <div>
            <Group gap={6}>
              <Text size="xs" c="dimmed" fw={700} tt="uppercase">Etapa {numero}</Text>
              {opcional && <Badge size="xs" variant="outline" color="gray">opcional</Badge>}
            </Group>
            <Text fw={700} size="lg" lh={1.2}>{titulo}</Text>
            {descricao && <Text size="xs" c="dimmed" mt={2}>{descricao}</Text>}
          </div>
        </Group>
        {completo ? (
          <Tooltip label="Etapa preenchida" withArrow>
            <IconCircleCheckFilled size={26} color="var(--mantine-color-teal-6)" />
          </Tooltip>
        ) : (
          <Box w={26} h={26} style={{ borderRadius: '50%', border: '2px dashed var(--mantine-color-default-border)' }} />
        )}
      </Group>
      {children}
    </Paper>
  )
}

function OpcaoTipo({
  ativo, icone, titulo, descricao, onClick,
}: { ativo: boolean; icone: React.ReactNode; titulo: string; descricao: string; onClick: () => void }) {
  return (
    <UnstyledButton
      onClick={onClick}
      style={{
        display: 'block', width: '100%', padding: 14, borderRadius: 12,
        border: `2px solid ${ativo ? 'var(--mantine-color-green-6)' : 'var(--mantine-color-default-border)'}`,
        background: ativo ? 'var(--mantine-color-green-light)' : 'var(--mantine-color-body)',
        transition: 'all 150ms',
      }}
    >
      <Group gap="sm" wrap="nowrap">
        <ThemeIcon size={36} radius="xl" variant={ativo ? 'filled' : 'light'} color={ativo ? 'green' : 'gray'}>{icone}</ThemeIcon>
        <div style={{ flex: 1 }}>
          <Text fw={700}>{titulo}</Text>
          <Text size="xs" c="dimmed">{descricao}</Text>
        </div>
        {ativo && <IconCircleCheckFilled size={22} color="var(--mantine-color-green-6)" />}
      </Group>
    </UnstyledButton>
  )
}

export default function NovaSolicitacaoPage() {
  const router = useRouter()
  const { data: clientes, isLoading: carregandoClientes } = usePortalRepClientes()
  const { data: catalogo, isLoading: carregandoCatalogo } = useCatalogoComercial()
  const queryClient = useQueryClient()

  // ─── Novo prazo de pagamento (vai para o mesmo cadastro do Comercial) ───────
  const [prazoModal, setPrazoModal] = useState(false)
  const [prazoDesc, setPrazoDesc] = useState('')
  const [prazoDias, setPrazoDias] = useState<number | ''>(0)
  const [prazoParcelas, setPrazoParcelas] = useState<number | ''>(1)
  const [salvandoPrazo, setSalvandoPrazo] = useState(false)

  /** "28/35/42" ou "30,60,90" → parcelas = 3 e prazo médio = média dos dias; "30 dias" → 1 parcela, 30 dias. */
  function sugerirPrazo(desc: string) {
    const nums = (desc.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0 && n <= 720)
    if (/vista/i.test(desc)) { setPrazoDias(0); setPrazoParcelas(1); return }
    if (nums.length === 0) return
    setPrazoParcelas(Math.min(60, nums.length))
    setPrazoDias(Math.round(nums.reduce((a, b) => a + b, 0) / nums.length))
  }

  async function salvarPrazo() {
    const descricao = prazoDesc.trim()
    if (descricao.length < 2) {
      notifications.show({ message: 'Informe a descrição do prazo (ex.: 28/35/42).', color: 'red' })
      return
    }
    setSalvandoPrazo(true)
    try {
      const { data } = await portalRepApi.post('/catalogo/prazos-pagamento', {
        descricao,
        dias: prazoDias === '' ? 0 : prazoDias,
        parcelas: prazoParcelas === '' ? 1 : prazoParcelas,
      })
      await queryClient.invalidateQueries({ queryKey: ['portal-rep-catalogo-comercial'] })
      setW('prazoPagamentoId', data.id)
      notifications.show({
        message: data.reaproveitado ? 'Esse prazo já existia: foi selecionado.' : 'Prazo cadastrado e selecionado.',
        color: 'green',
      })
      setPrazoModal(false); setPrazoDesc(''); setPrazoDias(0); setPrazoParcelas(1)
    } catch (err: any) {
      notifications.show({ message: err?.response?.data?.message || 'Falha ao cadastrar o prazo.', color: 'red' })
    } finally {
      setSalvandoPrazo(false)
    }
  }
  const criarSolicitacao = useCriarSolicitacao()
  const consultarCnpj = useConsultarCnpj()
  const criarCliente = useCriarCliente()

  // ─── Cliente novo: CNPJ, telefone e cidade são obrigatórios ─────────────────
  const [mostrarNovoCliente, setMostrarNovoCliente] = useState(false)
  const [novoCliente, setNovoCliente] = useState({
    cpfCnpj: '', razaoSocial: '', nomeFantasia: '', telefone: '', email: '',
    logradouro: '', numero: '', bairro: '', cidade: '', uf: '', cep: '',
  })
  const setNC = (k: keyof typeof novoCliente, v: string) => setNovoCliente((c) => ({ ...c, [k]: v }))

  async function buscarCnpj() {
    try {
      const d = await consultarCnpj.mutateAsync(novoCliente.cpfCnpj)
      setNovoCliente((c) => ({
        ...c,
        cpfCnpj: d.cpfCnpj || c.cpfCnpj,
        razaoSocial: d.razaoSocial || '',
        nomeFantasia: d.nomeFantasia || '',
        telefone: d.telefone || c.telefone,
        email: d.email || c.email,
        logradouro: d.logradouro || '',
        numero: d.numero || '',
        bairro: d.bairro || '',
        cidade: d.cidade || '',
        uf: d.uf || '',
        cep: d.cep || '',
      }))
      notifications.show({ message: 'Dados do CNPJ preenchidos. Confira e salve.', color: 'green' })
    } catch (err: any) {
      notifications.show({
        message: err?.response?.data?.message || 'Não foi possível consultar o CNPJ. Preencha manualmente.',
        color: 'orange',
      })
    }
  }

  async function salvarNovoCliente() {
    const faltando: string[] = []
    if (novoCliente.cpfCnpj.replace(/\D/g, '').length < 11) faltando.push('CNPJ/CPF')
    if (!novoCliente.razaoSocial.trim()) faltando.push('razão social')
    if (novoCliente.telefone.replace(/\D/g, '').length < 8) faltando.push('telefone')
    if (!novoCliente.cidade.trim()) faltando.push('cidade')
    if (faltando.length) {
      notifications.show({ message: `Informe: ${faltando.join(', ')}.`, color: 'red' })
      return
    }
    try {
      const criado = await criarCliente.mutateAsync({
        razaoSocial: novoCliente.razaoSocial,
        nomeFantasia: novoCliente.nomeFantasia || undefined,
        cpfCnpj: novoCliente.cpfCnpj,
        telefone: novoCliente.telefone,
        email: novoCliente.email || undefined,
        logradouro: novoCliente.logradouro || undefined,
        numero: novoCliente.numero || undefined,
        bairro: novoCliente.bairro || undefined,
        cidade: novoCliente.cidade,
        uf: novoCliente.uf || undefined,
        cep: novoCliente.cep || undefined,
      })
      notifications.show({ message: 'Cliente cadastrado e selecionado.', color: 'green' })
      setClienteId(criado.id)
      preencherOrigemDoCliente(criado as { uf?: string | null; cidade?: string | null })
      setMostrarNovoCliente(false)
    } catch (err: any) {
      notifications.show({
        message: err?.response?.data?.message || 'Falha ao cadastrar cliente.',
        color: 'red',
      })
    }
  }

  // ─── Estado do pedido ───────────────────────────────────────────────────────
  const [clienteId, setClienteId] = useState<string | null>(null)
  const [tipoPedido, setTipoPedido] = useState<'NOVO' | 'REPETICAO'>('NOVO')
  const [mostruario, setMostruario] = useState(false) // pedido (novo ou repetição) com amostra para teste
  const [solicitaAlteracao, setSolicitaAlteracao] = useState(false) // alteração de arte ou faca
  const [produtoId, setProdutoId] = useState<string | null>(null)
  const [alteraImpressao, setAlteraImpressao] = useState(false)
  const [alteracaoImpressao, setAlteracaoImpressao] = useState('')
  const [explicacaoArte, setExplicacaoArte] = useState('')
  const [entregas, setEntregas] = useState<EntregaLinha[]>([{ ...LINHA_VAZIA }])
  const [modoEntrega, setModoEntrega] = useState<ModoProgramacao>('DATA')
  // Repetição: 'P:<produtoId>' (pedido no Vizor), 'H:<sigla>' (vendido antes) ou 'F:<familiaId>' (família).
  const [selecaoRep, setSelecaoRep] = useState<string | null>(null)
  const [grade, setGrade] = useState<GradeEstado>({ modo: 'MES', colunas: [''], qtd: {} })
  // Pedido Novo com variações (cores, sabores, versões) digitadas pelo representante.
  const [novoComVariacoes, setNovoComVariacoes] = useState(false)
  const [variacoesNovas, setVariacoesNovas] = useState<VariacaoFamilia[]>([])
  function ligarVariacoesNovo(ligar: boolean) {
    setNovoComVariacoes(ligar)
    if (ligar) {
      const iniciais = [novaVariacao(), novaVariacao()]
      setVariacoesNovas(iniciais)
      setGrade(gradeVazia(iniciais, 'MES'))
    }
  }
  const gravadorArte = useGravadorAudio()
  const [tipoEmbalagem, setTipoEmbalagem] = useState<string | null>(null)
  const [tiragensTexto, setTiragensTexto] = useState('')
  const [comprimento, setComprimento] = useState<number | ''>('')
  const [largura, setLargura] = useState<number | ''>('')
  const [altura, setAltura] = useState<number | ''>('')
  const [composicao, setComposicao] = useState<Composicao>('CARTAO')
  const [camadas, setCamadas] = useState<Array<{ suporte: string; gramatura: string }>>([
    { suporte: '', gramatura: '' },
  ])
  const [acabamentosIds, setAcabamentosIds] = useState<string[]>([])
  const [acabamentoDetalhes, setAcabamentoDetalhes] = useState<Record<string, string>>({})
  const [situacaoFaca, setSituacaoFaca] = useState<'NOVA' | 'EXISTENTE'>('NOVA')
  const [observacoes, setObservacoes] = useState('')
  const [entregaMesmoEndereco, setEntregaMesmoEndereco] = useState(true)
  // Anexos da solicitação: PDF e imagens (JPG, PNG, WebP, HEIC do celular, TIFF, BMP...). SVG não.
  const [pdfs, setPdfs] = useState<File[]>([])
  const [w, setWega] = useState({
    mercado: '', ufOrigem: '', cidade: '', produtoNome: '', numeroCompraCliente: '',
    tipoEntrega: 'UNICA' as 'UNICA' | 'FRACIONADA', entregaFracionadaDias: '', dataEntrega: '',
    prazoPagamentoId: '', variacoesArte: '', cartaoFsc: false, corteInternoVerso: false, passtime: false,
    numeroMatriz: '', acondicionamento: '', quantidadePorVolume: '', quemEnviaProposta: 'REPRESENTANTE' as '' | 'REPRESENTANTE' | 'EMPRESA',
    anexo1Url: '', anexo2Url: '', discriminacao: '', entregaEndereco: '',
  })
  const setW = (k: keyof typeof w, v: string | boolean) => setWega((s) => ({ ...s, [k]: v }))

  const repeticao = tipoPedido === 'REPETICAO'
  const entregasOk = entregasValidas(entregas, modoEntrega)
  // Nova arte (pedido novo) ou alteração (arte/faca ou impressão na repetição): pede a explicação.
  const pedeExplicacaoArte = tipoPedido === 'NOVO' || solicitaAlteracao || (repeticao && alteraImpressao)
  const { data: meusProdutos, isLoading: carregandoProdutos } = useMeusProdutos(clienteId, repeticao)
  const { data: origemData, isLoading: carregandoPedidos } = usePedidosDoProduto(repeticao ? produtoId : null, clienteId)
  const pedidosOrigem = origemData?.pedidos ?? []
  const [pedidoOrigemChave, setPedidoOrigemChave] = useState<string | null>(null)
  const [acabamentosRep, setAcabamentosRep] = useState<Array<{ acabamentoId: string | null; nome: string }>>([])
  const origemSemDados = !!pedidoOrigemChave && !pedidosOrigem.find((p) => p.chave === pedidoOrigemChave)?.dados
  const { data: doCliente, isLoading: carregandoDoCliente } = useProdutosDoCliente(clienteId, repeticao)
  const familiaSel = selecaoRep?.startsWith('F:') ? (doCliente?.familias ?? []).find((f) => f.id === selecaoRep.slice(2)) ?? null : null
  const vendidoSel = selecaoRep?.startsWith('H:') ? (doCliente?.produtos ?? []).find((h) => h.sigla === selecaoRep.slice(2)) ?? null : null
  /** Repetição do histórico (família ou produto vendido sem pedido no Vizor): o Comercial puxa o cálculo. */
  const repeticaoHistorico = repeticao && (!!familiaSel || (!!vendidoSel && !vendidoSel.produtoId))
  /** Variações da grade: as da família (repetição) ou as digitadas (pedido Novo). Null = sem grade. */
  const variacoesGrade: VariacaoFamilia[] | null = familiaSel
    ? familiaSel.itens
    : !repeticao && novoComVariacoes ? variacoesNovas : null
  const semProdutosParaRepetir = repeticao && !!clienteId && !carregandoProdutos && !carregandoDoCliente &&
    (meusProdutos ?? []).length === 0 && (doCliente?.familias ?? []).length === 0 && (doCliente?.produtos ?? []).length === 0
  const idsMeusProdutos = new Set((meusProdutos ?? []).map((p) => p.id))
  const opcoesRepeticao = [
    ...((doCliente?.familias ?? []).length ? [{
      group: 'Famílias com variações',
      items: (doCliente?.familias ?? []).map((f) => ({
        value: `F:${f.id}`, label: `${f.nome} (${f.itens.length} variações${f.ultimaData ? `, último ${fmtData(f.ultimaData)}` : ''})`,
      })),
    }] : []),
    ...((meusProdutos ?? []).length ? [{
      group: 'Pedidos no Vizor',
      items: (meusProdutos ?? []).map((p) => ({ value: `P:${p.id}`, label: `${p.codigo} - ${p.nome}` })),
    }] : []),
    ...((doCliente?.produtos ?? []).filter((h) => !h.produtoId || !idsMeusProdutos.has(h.produtoId)).length ? [{
      group: 'Produtos já vendidos',
      items: (doCliente?.produtos ?? []).filter((h) => !h.produtoId || !idsMeusProdutos.has(h.produtoId)).map((h) => ({
        value: `H:${h.sigla}`,
        label: `${h.sigla} - ${h.descricao}${h.ultimaData ? ` (último ${fmtData(h.ultimaData)}${h.ultimaQuantidade ? `, ${h.ultimaQuantidade.toLocaleString('pt-BR')} un` : ''})` : ''}`,
      })),
    }] : []),
  ]
  function escolherRepeticao(v: string | null) {
    setSelecaoRep(v); setPedidoOrigemChave(null); setAcabamentosRep([])
    if (!v) { setProdutoId(null); return }
    const id = v.slice(2)
    if (v.startsWith('P:')) {
      setProdutoId(id)
      const p = (meusProdutos ?? []).find((x) => x.id === id)
      if (p) setW('produtoNome', p.nome)
    } else if (v.startsWith('H:')) {
      const h = (doCliente?.produtos ?? []).find((x) => x.sigla === id)
      setProdutoId(h?.produtoId ?? null)
      if (h) setW('produtoNome', h.descricao)
    } else {
      setProdutoId(null)
      const f = (doCliente?.familias ?? []).find((x) => x.id === id)
      if (f) { setW('produtoNome', f.nome); setGrade(gradeVazia(f.itens, 'MES')) }
    }
  }

  // Preenche o formulário com os dados do pedido escolhido (tudo é mantido na repetição).
  /** UF e cidade de origem seguem o cadastro do cliente (o representante ainda pode ajustar). */
  function preencherOrigemDoCliente(c: { uf?: string | null; cidade?: string | null } | undefined | null) {
    if (!c) return
    if (c.uf) setW('ufOrigem', c.uf)
    if (c.cidade) setW('cidade', c.cidade)
  }
  function aplicarPedidoOrigem(p: PedidoOrigem) {
    setPedidoOrigemChave(p.chave)
    const d = p.dados
    if (!d) {
      notifications.show({ color: 'orange', message: 'Este pedido não tem a especificação gravada. Confira os campos com o Comercial.' })
      return
    }
    if (d.tipoEmbalagem) setTipoEmbalagem(d.tipoEmbalagem)
    if (d.tiragensTexto) setTiragensTexto(d.tiragensTexto)
    const nums = (d.medidasTexto.match(/\d+([.,]\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.')))
    setComprimento(nums[0] ?? ''); setLargura(nums[1] ?? ''); setAltura(nums[2] ?? '')
    const lista = d.camadas.length
      ? d.camadas
      : d.cartao ? [{ funcao: 'Cartão', suporte: d.cartao, gramatura: d.gramatura }] : []
    if (lista.length) {
      const comp: Composicao = lista.some((c) => c.funcao === 'Microondulado')
        ? 'CARTAO_MICRO' : lista.length > 1 ? 'CARTAO_CARTAO' : 'CARTAO'
      setComposicao(comp)
      setCamadas(lista.map((c) => ({ suporte: c.suporte, gramatura: c.gramatura ?? '' })))
    }
    setAcabamentosRep(d.acabamentos)
    setSituacaoFaca(d.situacaoFaca === 'EXISTENTE' ? 'EXISTENTE' : 'NOVA')
    setWega((s) => ({
      ...s,
      variacoesArte: d.variacoesArte, numeroMatriz: d.numeroMatriz,
      cartaoFsc: d.cartaoFsc, corteInternoVerso: d.corteInternoVerso, passtime: d.passtime,
      quantidadePorVolume: d.quantidadePorVolume, acondicionamento: d.acondicionamento,
    }))
  }

  const clienteOptions = (clientes ?? []).map((c) => ({
    value: c.id,
    label: c.razaoSocial + (c.nomeFantasia ? ` (${c.nomeFantasia})` : ''),
  }))
  // Mesmo padrão de nome do Pedido/Proposta: só a descrição do cadastro. O valor atual entra na lista
  // (ex.: tipo de um pedido repetido que não está mais no catálogo) para o campo não ficar vazio.
  const tipoEmbalagemOptions = Array.from(new Set([
    ...(catalogo?.tiposEmbalagem ?? []).map((t) => t.descricao),
    ...(tipoEmbalagem ? [tipoEmbalagem] : []),
  ])).map((d) => ({ value: d, label: d }))
  const acabamentosOptions = (catalogo?.acabamentos ?? []).map((a) => ({ value: a.id, label: a.nome }))
  const prazoOptions = (catalogo?.prazos ?? []).map((p) => ({ value: p.id, label: p.descricao }))
  const acondicionamentoOptions = useMemo(() => {
    const doCatalogo = (catalogo?.acondicionamentos ?? []).map((a) => a.nome)
    const nomes = doCatalogo.length > 0 ? doCatalogo : [...SUG_ACONDICIONAMENTO]
    return Array.from(new Set(nomes.map((n) => n.trim()).filter(Boolean)))
  }, [catalogo])

  const camadasDef = COMPOSICOES.find((c) => c.value === composicao)!.camadas
  function trocarComposicao(v: Composicao) {
    setComposicao(v)
    const n = COMPOSICOES.find((c) => c.value === v)!.camadas.length
    setCamadas((atual) => Array.from({ length: n }, (_, i) => atual[i] ?? { suporte: '', gramatura: '' }))
  }
  function suportesDaCamada(funcao: string) {
    const todos = catalogo?.suportes ?? []
    const micro = todos.filter((s) => /MICRO/i.test(s.tipoSuporte))
    const cartao = todos.filter((s) => !/MICRO/i.test(s.tipoSuporte))
    const definidos = catalogo?.microondulados ?? []
    const lista = funcao === 'Microondulado'
      ? (definidos.length ? definidos : micro.length ? micro : todos)
      : (cartao.length ? cartao : todos)
    const atual = camadas[camadasDef.indexOf(funcao)]?.suporte
    return Array.from(new Set([...lista.map((s) => s.descricao), ...(atual ? [atual] : [])]))
  }
  function gramaturasDe(suporte: string) {
    const s = [...(catalogo?.microondulados ?? []), ...(catalogo?.suportes ?? [])].find((x) => x.descricao === suporte)
    return s?.gramaturas ?? []
  }

  // Tiragens: lista (a primeira é a quantidade principal).
  const tiragensDigitadas = tiragensTexto
    .split(/[,;]/)
    .map((s) => Number(s.replace(/\D/g, '')))
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(0, 6)
  // Família com variações: a quantidade é o total da grade.
  const tiragensValidas = variacoesGrade ? (totalGrade(grade) > 0 ? [totalGrade(grade)] : []) : tiragensDigitadas
  // Quantidade total = soma das tiragens; a programação de entrega fracionada precisa fechar exatamente nela.
  const quantidadeTotal = tiragensValidas.reduce((s, n) => s + n, 0)
  const somaEntregas = entregasOk.reduce((s, e) => s + e.quantidade, 0)
  const entregaFechaTotal = somaEntregas === quantidadeTotal
  const camadasPreenchidas = camadas.every((c) => c.suporte.trim())

  const cidadeInformada = !!w.cidade.trim()
  const formValido =
    !!clienteId && !!tipoEmbalagem && tiragensValidas.length > 0 && cidadeInformada && !!w.mercado.trim() &&
    (!repeticao || repeticaoHistorico || (!!produtoId && !!pedidoOrigemChave)) &&
    (entregaMesmoEndereco || !!w.entregaEndereco.trim()) &&
    (variacoesGrade ? pendenciasGrade(grade, variacoesGrade).length === 0 : (w.tipoEntrega !== 'FRACIONADA' || (entregasOk.length > 0 && entregaFechaTotal))) &&
    !!w.quemEnviaProposta &&
    (camadasPreenchidas || (repeticao && (origemSemDados || repeticaoHistorico)))

  // Lista do que ainda falta, para o representante saber por que o botão está desabilitado.
  const pendencias: string[] = []
  if (!clienteId) pendencias.push('Cliente')
  if (repeticao && !produtoId && !repeticaoHistorico) pendencias.push('Produto a repetir')
  if (repeticao && !!produtoId && !pedidoOrigemChave && !repeticaoHistorico) pendencias.push('Pedido a repetir')
  if (!tipoEmbalagem) pendencias.push('Tipo de embalagem')
  if (tiragensValidas.length === 0) pendencias.push('Quantidade (tiragens)')
  if (!(camadasPreenchidas || (repeticao && (origemSemDados || repeticaoHistorico)))) pendencias.push('Matéria-prima (cartão)')
  if (!w.mercado.trim()) pendencias.push('Mercado atuante')
  if (!cidadeInformada) pendencias.push(w.ufOrigem ? 'Cidade de origem' : 'UF e cidade de origem')
  if (variacoesGrade) pendencias.push(...pendenciasGrade(grade, variacoesGrade))
  else if (w.tipoEntrega === 'FRACIONADA' && entregasOk.length === 0) pendencias.push('Datas e quantidades da entrega fracionada')
  else if (w.tipoEntrega === 'FRACIONADA' && !entregaFechaTotal) pendencias.push(`Soma das entregas (${somaEntregas.toLocaleString('pt-BR')}) deve ser igual à quantidade total (${quantidadeTotal.toLocaleString('pt-BR')})`)
  if (!entregaMesmoEndereco && !w.entregaEndereco.trim()) pendencias.push('Endereço de entrega')
  if (!w.quemEnviaProposta) pendencias.push('Quem enviará o orçamento ao cliente')
  // Situação de cada etapa (só para o indicador visual; a validação é a de cima).
  const secaoCliente = !!clienteId
  const secaoProduto = !!tipoEmbalagem && !!w.mercado.trim() && tiragensValidas.length > 0 &&
    (camadasPreenchidas || (repeticao && (origemSemDados || repeticaoHistorico))) && (!repeticao || repeticaoHistorico || (!!produtoId && !!pedidoOrigemChave))
  const secaoEntrega = cidadeInformada && !!w.quemEnviaProposta &&
    (entregaMesmoEndereco || !!w.entregaEndereco.trim()) && (variacoesGrade ? pendenciasGrade(grade, variacoesGrade).length === 0 : (w.tipoEntrega !== 'FRACIONADA' || (entregasOk.length > 0 && entregaFechaTotal)))
  const secaoAnexos = pdfs.length > 0 || !!explicacaoArte.trim() || !!gravadorArte.audio || !!w.anexo1Url.trim() || !!w.anexo2Url.trim() || !!w.discriminacao.trim()
  const etapasObrigatorias = [true, secaoCliente, secaoProduto, secaoEntrega]
  const progresso = Math.round((etapasObrigatorias.filter(Boolean).length / etapasObrigatorias.length) * 100)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!formValido || !clienteId || !tipoEmbalagem) return

    const acabamentosSel = (catalogo?.acabamentos ?? [])
      .filter((a) => acabamentosIds.includes(a.id))
      .map((a) => ({ acabamentoId: a.id, nome: a.nome, detalhe: acabamentoDetalhes[a.id] ?? '' }))
    const acabamentosEnviar: Array<{ acabamentoId: string | null; nome: string; detalhe?: string }> = repeticao ? acabamentosRep : acabamentosSel
    const prazo = (catalogo?.prazos ?? []).find((p) => p.id === w.prazoPagamentoId)
    const medidasTexto = [comprimento, largura, altura].every((m) => typeof m === 'number' && m > 0)
      ? `${comprimento} x ${largura} x ${altura}` : ''

    criarSolicitacao.mutate(
      {
        clienteId,
        tipoEmbalagem,
        quantidade: tiragensValidas[0],
        tiragensTexto: tiragensValidas.join(', '),
        ...(typeof comprimento === 'number' && comprimento > 0 ? { medidaComprimento: comprimento } : {}),
        ...(typeof largura === 'number' && largura > 0 ? { medidaLargura: largura } : {}),
        ...(typeof altura === 'number' && altura > 0 ? { medidaAltura: altura } : {}),
        ...(medidasTexto ? { medidasTexto } : {}),
        ...(acabamentosEnviar.length
          ? {
              acabamentos: acabamentosEnviar.map((a) => a.nome).join(', '),
              acabamentosSelecionados: acabamentosEnviar.map((a) => ({ ...(a.acabamentoId ? { acabamentoId: a.acabamentoId } : {}), nome: a.nome, ...(a.detalhe?.trim() ? { detalhe: a.detalhe.trim() } : {}) })),
            }
          : {}),
        ...(() => {
          const ref = familiaSel
            ? `Repetição da família ${familiaSel.nome} (Siglas: ${familiaSel.itens.map((i) => i.sigla).join(', ')})`
            : vendidoSel && !vendidoSel.produtoId ? `Repetição do produto ${vendidoSel.sigla} - ${vendidoSel.descricao}`
            : variacoesGrade ? `Produto novo com variações: ${variacoesGrade.map((v) => v.descricao.trim()).filter(Boolean).join(', ')}` : ''
          const obs = [ref, observacoes.trim()].filter(Boolean).join('\n')
          return obs ? { observacoes: obs } : {}
        })(),
        tipoPedido,
        exigeAmostra: mostruario,
        solicitaAlteracao,
        ...(pedeExplicacaoArte && explicacaoArte.trim() ? { explicacaoArte: explicacaoArte.trim() } : {}),
        ...(repeticao && produtoId ? { produtoId } : {}),
        ...(repeticao && alteraImpressao && alteracaoImpressao.trim()
          ? { alteracaoImpressao: alteracaoImpressao.trim() } : {}),
        jaCliente: true,
        mercado: w.mercado.trim(),
        ...(w.ufOrigem ? { ufOrigem: w.ufOrigem } : {}),
        cidade: w.cidade.trim(),
        ...(w.produtoNome.trim() ? { produtoNome: w.produtoNome.trim() } : {}),
        tipoEntrega: variacoesGrade ? 'FRACIONADA' : w.tipoEntrega,
        ...(w.numeroCompraCliente.trim() ? { numeroCompraCliente: w.numeroCompraCliente.trim() } : {}),
        ...(variacoesGrade
          ? { entregasProgramadas: gradeParaEntregas(grade, variacoesGrade) }
          : w.tipoEntrega === 'FRACIONADA' ? { entregasProgramadas: entregasOk } : {}),
        ...(!variacoesGrade && w.tipoEntrega !== 'FRACIONADA' && w.dataEntrega ? { dataEntrega: w.dataEntrega } : {}),
        entregaMesmoEndereco,
        ...(!entregaMesmoEndereco ? { entregaEndereco: w.entregaEndereco.trim() } : {}),
        quemEnviaProposta: 'REPRESENTANTE' as const,
        ...(w.prazoPagamentoId ? { prazoPagamentoId: w.prazoPagamentoId } : {}),
        ...(prazo ? { prazoPagamento: prazo.descricao } : {}),
        ...(w.variacoesArte.trim() ? { variacoesArte: w.variacoesArte.trim() } : {}),
        materiaPrimaCamadas: camadas
          .map((c, i) => ({
            funcao: camadasDef[i], suporte: c.suporte.trim(),
            ...(c.gramatura.trim() ? { gramatura: c.gramatura.trim() } : {}),
          }))
          .filter((c) => c.suporte),
        cartaoFsc: w.cartaoFsc,
        corteInternoVerso: w.corteInternoVerso,
        passtime: w.passtime,
        situacaoFaca,
        ...(situacaoFaca === 'EXISTENTE' && w.numeroMatriz.trim()
          ? { numeroMatriz: w.numeroMatriz.trim(), matriz: w.numeroMatriz.trim() } : {}),
        ...(w.acondicionamento ? { acondicionamento: w.acondicionamento } : {}),
        ...(w.quantidadePorVolume.trim() ? { quantidadePorVolume: w.quantidadePorVolume.trim() } : {}),
        ...(w.anexo1Url.trim() ? { anexo1Url: w.anexo1Url.trim() } : {}),
        ...(w.anexo2Url.trim() ? { anexo2Url: w.anexo2Url.trim() } : {}),
        ...(w.discriminacao.trim() ? { discriminacao: w.discriminacao.trim() } : {}),
      },
      {
        onSuccess: async (criada) => {
          // Anexos (PDF e imagens): enviados após a criação (vão para o Pedido/Proposta).
          let falhas = 0
          for (const arq of pdfs) {
            try {
              const fd = new FormData()
              fd.append('file', arq)
              await portalRepApi.post(`/solicitacoes-orcamento/${criada.id}/anexos`, fd)
            } catch { falhas++ }
          }
          if (pedeExplicacaoArte && gravadorArte.audio) {
            try {
              const fd = new FormData()
              fd.append('file', gravadorArte.audio.blob, gravadorArte.audio.nome)
              await portalRepApi.post(`/solicitacoes-orcamento/${criada.id}/anexos?categoria=AUDIO_EXPLICACAO`, fd)
            } catch { falhas++ }
          }
          notifications.show({
            message: falhas
              ? `Solicitação enviada, mas ${falhas} anexo(s) não foram enviados. Reenvie pelo Comercial.`
              : 'Solicitação de orçamento enviada com sucesso!',
            color: falhas ? 'orange' : 'green',
          })
          router.push('/portal-rep/orcamentos')
        },
        onError: (error: Error & { response?: { data?: { message?: string } } }) => {
          const msg =
            (error as unknown as { response?: { data?: { message?: string } } })
              .response?.data?.message || 'Erro ao enviar solicitação. Tente novamente.'
          notifications.show({ message: msg, color: 'red' })
        },
      },
    )
  }

  return (
    <Stack gap="md" p={{ base: 'sm', sm: 'md' }} maw={1040} mx="auto" w="100%" pb={110}>
      <Paper radius="lg" p={{ base: 'md', sm: 'xl' }} shadow="sm"
        style={{ background: 'linear-gradient(135deg, var(--mantine-color-green-7) 0%, var(--mantine-color-teal-6) 55%, var(--mantine-color-cyan-6) 100%)', color: 'white' }}>
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="md">
          <Group gap="md" wrap="nowrap">
            <ThemeIcon size={52} radius="md" variant="white" color="teal"><IconClipboardList size={28} /></ThemeIcon>
            <div>
              <Title order={2} c="white" lh={1.15}>Nova solicitação de orçamento</Title>
              <Text size="sm" c="rgba(255,255,255,0.85)">Preencha as etapas abaixo. O Comercial recebe na hora e responde pela conversa do orçamento.</Text>
            </div>
          </Group>
          <Box miw={180}>
            <Group justify="space-between" mb={4}>
              <Text size="xs" fw={700} c="white">Progresso</Text>
              <Text size="xs" fw={700} c="white">{progresso}%</Text>
            </Group>
            <Progress value={progresso} color="white" size="md" radius="xl" styles={{ root: { background: 'rgba(255,255,255,0.25)' } }} />
          </Box>
        </Group>
      </Paper>

      <form onSubmit={handleSubmit}>
        <Stack gap="md">
          {/* 1. Tipo de pedido */}
          <Secao numero={1} icone={<IconSparkles size={22} />} titulo="Tipo de pedido" descricao="Produto novo ou repetição de um pedido já fabricado." completo>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              {[
                { value: 'NOVO' as const, titulo: 'Novo', descricao: 'Produto que ainda não foi fabricado', icone: <IconSparkles size={20} /> },
                { value: 'REPETICAO' as const, titulo: 'Repetição', descricao: 'Repetir um pedido já concluído', icone: <IconRepeat size={20} /> },
              ].map((o) => (
                <OpcaoTipo key={o.value} ativo={tipoPedido === o.value} icone={o.icone} titulo={o.titulo} descricao={o.descricao}
                  onClick={() => {
                    setTipoPedido(o.value as typeof tipoPedido)
                    if (o.value === 'REPETICAO') setNovoComVariacoes(false)
                    if (o.value !== 'REPETICAO') { setSelecaoRep(null); setProdutoId(null); setAlteraImpressao(false); setPedidoOrigemChave(null); setAcabamentosRep([]) }
                  }} />
              ))}
            </SimpleGrid>
            <Switch
              mt="sm"
              label="Solicitar mostruário (amostra para teste de embalagem)"
              description="Aprovada a amostra, o pedido segue o fluxo de mostruário."
              checked={mostruario}
              onChange={(e) => setMostruario(e.currentTarget.checked)}
            />
            <Switch
              mt="sm"
              label="Solicitar alteração (arte ou faca)"
              description="O pedido segue o fluxo de alteração."
              checked={solicitaAlteracao}
              onChange={(e) => setSolicitaAlteracao(e.currentTarget.checked)}
            />
            {mostruario && solicitaAlteracao && (
              <Text size="xs" c="dimmed" mt={4}>
                Com mostruário e alteração marcados, vale o fluxo de mostruário.
              </Text>
            )}
          </Secao>

          {/* 2. Cliente */}
          <Secao numero={2} icone={<IconUser size={22} />} titulo="Cliente" descricao="Escolha um cliente da sua carteira ou cadastre um novo." completo={secaoCliente}>
            <Select
              label="Cliente"
              placeholder="Selecione o cliente"
              data={clienteOptions}
              value={clienteId}
              onChange={(v) => {
                setClienteId(v); setProdutoId(null); setPedidoOrigemChave(null); setAcabamentosRep([]); setSelecaoRep(null)
                  preencherOrigemDoCliente((clientes ?? []).find((c) => c.id === v))
                // Prazo padrão = o mais usado pelo cliente (só quando ainda não há prazo escolhido).
                if (v && !w.prazoPagamentoId) {
                  portalRepApi
                    .get(`/catalogo/clientes/${v}/prazo-padrao`)
                    .then(({ data }) => {
                      const id = data?.padrao?.prazoId as string | null | undefined
                      if (id && (catalogo?.prazos ?? []).some((p) => p.id === id)) setW('prazoPagamentoId', id)
                    })
                    .catch(() => undefined)
                }
              }}
              searchable
              nothingFoundMessage="Nenhum cliente encontrado"
              disabled={carregandoClientes}
              withAsterisk
            />
            <Button variant="subtle" size="compact-sm" mt="xs" onClick={() => setMostrarNovoCliente((v) => !v)}>
              {mostrarNovoCliente ? 'Cancelar cadastro' : 'Não achou? Cadastrar cliente novo'}
            </Button>
            <Collapse in={mostrarNovoCliente}>
              <Divider my="sm" label="Novo cliente (CNPJ, telefone e cidade são obrigatórios)" labelPosition="left" />
              <Stack gap="xs">
                <Group align="flex-end" gap="xs">
                  <TextInput label="CNPJ" placeholder="Somente números" withAsterisk value={novoCliente.cpfCnpj}
                    onChange={(e) => setNC('cpfCnpj', e.currentTarget.value)} style={{ flex: 1 }} />
                  <Button variant="light" loading={consultarCnpj.isPending} onClick={buscarCnpj}>
                    Buscar na Receita
                  </Button>
                </Group>
                <TextInput label="Razão social" withAsterisk value={novoCliente.razaoSocial}
                  onChange={(e) => setNC('razaoSocial', e.currentTarget.value)} />
                <TextInput label="Nome fantasia" value={novoCliente.nomeFantasia}
                  onChange={(e) => setNC('nomeFantasia', e.currentTarget.value)} />
                <Group grow>
                  <TextInput label="Telefone" withAsterisk value={novoCliente.telefone}
                    onChange={(e) => setNC('telefone', e.currentTarget.value)} />
                  <TextInput label="E-mail" value={novoCliente.email}
                    onChange={(e) => setNC('email', e.currentTarget.value)} />
                </Group>
                <Group grow>
                  <Select label="UF" data={UFS} searchable clearable value={novoCliente.uf || null}
                    onChange={(v) => setNC('uf', v ?? '')} />
                  <CidadeAutocomplete withAsterisk uf={novoCliente.uf} value={novoCliente.cidade}
                    onChange={(v) => setNC('cidade', v)} />
                </Group>
                <Button onClick={salvarNovoCliente} loading={criarCliente.isPending}>
                  Salvar e selecionar cliente
                </Button>
              </Stack>
            </Collapse>
          </Secao>

          {/* 3. Produto e especificação */}
          <Secao numero={3} icone={<IconPackage size={22} />} titulo="Produto e especificação" descricao="Embalagem, tiragens, medidas, material e acabamentos." completo={secaoProduto}>
            <Stack gap="sm">
              {semProdutosParaRepetir && (
                <Alert color="orange" variant="light" title="Nada para repetir ainda">
                  Este cliente ainda não tem produtos no histórico nem pedidos concluídos. Faça um pedido do tipo Novo.
                </Alert>
              )}
              {repeticao && !semProdutosParaRepetir && (
                <Select
                  label="Produto a repetir"
                  placeholder={!clienteId ? 'Selecione o cliente primeiro' : (carregandoProdutos || carregandoDoCliente) ? 'Carregando...' : 'Selecione um produto já vendido a este cliente'}
                  description="Famílias com variações, pedidos feitos no Vizor e produtos já vendidos a este cliente."
                  data={opcoesRepeticao}
                  value={selecaoRep}
                  onChange={escolherRepeticao}
                  searchable clearable withAsterisk limit={300}
                  disabled={!clienteId || carregandoProdutos || carregandoDoCliente}
                  nothingFoundMessage="Nenhum produto encontrado para este cliente"
                />
              )}

              {repeticaoHistorico && (
                <Alert color="blue" variant="light">
                  Repetição pelo histórico: o Comercial puxa a especificação do último cálculo deste produto.
                  Informe a quantidade e a entrega{familiaSel ? ' de cada variação na grade abaixo' : ''}.
                </Alert>
              )}

              {familiaSel && (
                <GradeVariacoes variacoes={familiaSel.itens} value={grade} onChange={setGrade} />
              )}

              {!repeticao && (
                <Switch
                  label="Este produto tem variações (cores, sabores, versões)"
                  description="Informe cada variação e a quantidade dela em cada entrega."
                  checked={novoComVariacoes}
                  onChange={(e) => ligarVariacoesNovo(e.currentTarget.checked)}
                />
              )}
              {!repeticao && novoComVariacoes && (
                <GradeVariacoes variacoes={variacoesNovas} value={grade} onChange={setGrade} onVariacoesChange={setVariacoesNovas} />
              )}

              {repeticao && produtoId && (
                <Stack gap="xs">
                  <Text size="sm" fw={600}>Escolha o pedido que será repetido <Text span c="red">*</Text></Text>
                  {carregandoPedidos && <Loader size="sm" />}
                  {!carregandoPedidos && pedidosOrigem.length === 0 && (
                    <Alert color="orange" variant="light">
                      Este produto ainda não tem pedido concluído para repetir.
                    </Alert>
                  )}
                  {pedidosOrigem.map((p) => {
                    const ativo = p.chave === pedidoOrigemChave
                    return (
                      <Card
                        key={p.chave} withBorder padding="sm" radius="md"
                        onClick={() => aplicarPedidoOrigem(p)}
                        style={{
                          cursor: 'pointer',
                          borderColor: ativo ? 'var(--mantine-color-green-6)' : undefined,
                          background: ativo ? 'var(--mantine-color-green-light)' : undefined,
                        }}
                      >
                        <Group justify="space-between" wrap="nowrap" align="flex-start">
                          <div>
                            <Group gap={6}>
                              <Text size="sm" fw={600}>
                                {p.numero != null ? `Pedido nº ${p.numero}` : 'Pedido'}
                              </Text>
                              <Badge size="xs" variant="light">{p.situacao}</Badge>
                            </Group>
                            <Text size="xs" c="dimmed">
                              {new Date(p.data).toLocaleDateString('pt-BR')}
                              {p.quantidade != null ? ` · ${p.quantidade.toLocaleString('pt-BR')} un` : ''}
                            </Text>
                            {p.resumo && <Text size="xs" mt={2}>{p.resumo}</Text>}
                          </div>
                          {ativo && <Badge color="green">Selecionado</Badge>}
                        </Group>
                      </Card>
                    )
                  })}
                  {pedidoOrigemChave && (
                    <Text size="xs" c="dimmed">
                      Os dados do pedido escolhido foram preenchidos abaixo. Informe só a nova quantidade e, se houver, a alteração na impressão.
                    </Text>
                  )}
                </Stack>
              )}

              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <TextInput label="Nome do produto" value={w.produtoNome}
                  onChange={(e) => setW('produtoNome', e.currentTarget.value)} />
                <Select
                  label="Tipo de embalagem" placeholder="Selecione" withAsterisk searchable
                  data={tipoEmbalagemOptions} value={tipoEmbalagem} onChange={setTipoEmbalagem}
                  nothingFoundMessage="Nenhum tipo encontrado" disabled={carregandoCatalogo}
                />
              </SimpleGrid>

              <Autocomplete label="Mercado atuante" withAsterisk placeholder="Ex.: Alimentício, Cosméticos"
                data={SUG_MERCADO} value={w.mercado} onChange={(v) => setW('mercado', v)} />
              {/* Tiragens (mais de uma) */}
              {!variacoesGrade && <Group align="flex-start" grow wrap="nowrap">
                <TextInput style={{ flex: 2 }}
                label="Quantidade (tiragens)"
                withAsterisk
                description="Separe por vírgula: 1000, 5000, 8000"
                placeholder="1000, 5000, 8000, 10000"
                value={tiragensTexto}
                onChange={(e) => setTiragensTexto(e.currentTarget.value)}
              />
                <NumberInput label="Quantidade total" description="Soma das tiragens" readOnly hideControls
                  thousandSeparator="." decimalSeparator="," value={quantidadeTotal || ''} style={{ flex: 1 }} />
              </Group>}

              {repeticao ? (
                <>
                  {pedidoOrigemChave && !origemSemDados && (
                    <Card withBorder padding="sm" radius="md">
                      <Text size="sm" fw={600} mb={4}>Especificação do pedido repetido</Text>
                      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                        <Text size="xs"><b>Medidas (mm):</b> {[comprimento, largura, altura].filter((m) => m !== '').join(' x ') || '—'}</Text>
                        <Text size="xs"><b>Material:</b> {camadas.filter((c) => c.suporte).map((c) => `${c.suporte}${c.gramatura ? ` ${c.gramatura}` : ''}`).join(' + ') || '—'}</Text>
                        <Text size="xs"><b>Cores:</b> {w.variacoesArte || '—'}</Text>
                        <Text size="xs"><b>Faca / matriz:</b> {situacaoFaca === 'EXISTENTE' ? `Existente${w.numeroMatriz ? ` (${w.numeroMatriz})` : ''}` : 'Nova'}</Text>
                        <Text size="xs"><b>Acabamentos:</b> {acabamentosRep.map((a) => a.nome).join(', ') || '—'}</Text>
                        <Text size="xs"><b>Acondicionamento:</b> {w.acondicionamento || '—'}{w.quantidadePorVolume ? ` · ${w.quantidadePorVolume} por volume` : ''}</Text>
                      </SimpleGrid>
                    </Card>
                  )}
                  {origemSemDados && (
                    <Alert color="orange" variant="light">
                      Este pedido não tem a especificação gravada. O Comercial confere os dados ao receber a solicitação.
                    </Alert>
                  )}
                  <Divider label="Impressão" labelPosition="left" />
                  <Text size="xs" c="dimmed">
                    Na repetição, o produto mantém material, medidas e acabamentos. Somente a impressão pode ser alterada.
                  </Text>
                  <Switch label="Haverá alteração na impressão?" checked={alteraImpressao}
                    onChange={(e) => setAlteraImpressao(e.currentTarget.checked)} />
                  {alteraImpressao && (
                    <>
                      <Autocomplete label="Cores / variações de arte" placeholder="4x0, 5x0, 2x0..."
                        data={SUG_CORES} value={w.variacoesArte} onChange={(v) => setW('variacoesArte', v)} />
                      <Textarea label="Descreva a alteração" autosize minRows={2} value={alteracaoImpressao}
                        onChange={(e) => setAlteracaoImpressao(e.currentTarget.value)} />
                    </>
                  )}
                </>
              ) : (
                <>
                  <Divider label="Medidas (mm)" labelPosition="left" />
                  <SimpleGrid cols={{ base: 1, sm: 3 }}>
                    <NumberInput label="Comprimento" placeholder="mm" min={0} value={comprimento}
                      onChange={(v) => setComprimento(v === '' ? '' : Number(v))} />
                    <NumberInput label="Largura" placeholder="mm" min={0} value={largura}
                      onChange={(v) => setLargura(v === '' ? '' : Number(v))} />
                    <NumberInput label="Altura" placeholder="mm" min={0} value={altura}
                      onChange={(v) => setAltura(v === '' ? '' : Number(v))} />
                  </SimpleGrid>

                  <Divider label="Matéria-prima" labelPosition="left" />
                  <Select label="Composição" data={COMPOSICOES.map((c) => ({ value: c.value, label: c.label }))}
                    value={composicao} onChange={(v) => v && trocarComposicao(v as Composicao)} allowDeselect={false}
                    description="Caixa acoplada: escolha a composição com mais de uma camada." />
                  {camadasDef.map((funcao, i) => (
                    <SimpleGrid key={funcao + i} cols={{ base: 1, sm: 2 }}>
                      <Select label={`${funcao} - tipo`} placeholder="Selecione" searchable withAsterisk
                        description={!carregandoCatalogo && (catalogo?.suportes ?? []).length === 0
                          ? 'Nenhum cartão cadastrado. Peça ao Comercial para cadastrar em Suportes.' : undefined}
                        nothingFoundMessage="Nenhum cartão encontrado" disabled={carregandoCatalogo}
                        data={suportesDaCamada(funcao)} value={camadas[i]?.suporte || null}
                        onChange={(v) => setCamadas((arr) => arr.map((c, j) => (j === i ? { suporte: v ?? '', gramatura: '' } : c)))} />
                      <Autocomplete label={`${funcao} - gramatura`} placeholder="Ex.: 300"
                        data={gramaturasDe(camadas[i]?.suporte ?? '')} value={camadas[i]?.gramatura ?? ''}
                        onChange={(v) => setCamadas((arr) => arr.map((c, j) => (j === i ? { ...c, gramatura: v } : c)))} />
                    </SimpleGrid>
                  ))}

                  <Autocomplete label="Cores / variações de arte" placeholder="4x0, 5x0, 2x0..."
                    data={SUG_CORES} value={w.variacoesArte} onChange={(v) => setW('variacoesArte', v)} />

                  <SimpleGrid cols={{ base: 1, sm: 2 }}>
                    <Select label="Faca / matriz" allowDeselect={false} value={situacaoFaca}
                      onChange={(v) => setSituacaoFaca((v as 'NOVA' | 'EXISTENTE') ?? 'NOVA')}
                      data={[{ value: 'NOVA', label: 'Matriz nova' }, { value: 'EXISTENTE', label: 'Matriz existente' }]} />
                    {situacaoFaca === 'EXISTENTE' && (
                      <TextInput label="Nº da matriz" placeholder="Ex.: 2529B" value={w.numeroMatriz}
                        onChange={(e) => setW('numeroMatriz', e.currentTarget.value)} />
                    )}
                  </SimpleGrid>

                  <Group gap="lg">
                    <Switch label="Cartão FSC" checked={w.cartaoFsc} onChange={(e) => setW('cartaoFsc', e.currentTarget.checked)} />
                    <Switch label="Impressão interna" checked={w.corteInternoVerso} onChange={(e) => setW('corteInternoVerso', e.currentTarget.checked)} />
                    <Switch label="Passtime (visor)" checked={w.passtime} onChange={(e) => setW('passtime', e.currentTarget.checked)} />
                  </Group>

                  <div>
                    <Text size="sm" fw={500} mb={4}>Acabamentos (marque e detalhe)</Text>
                    {!carregandoCatalogo && acabamentosOptions.length === 0 && (
                      <Text size="xs" c="dimmed">
                        Nenhum acabamento disponível na lista comercial. Peça ao Comercial para liberar em Cadastros → Acabamentos.
                      </Text>
                    )}
                    <Stack gap={6}>
                      {acabamentosOptions.map((a) => {
                        const marcado = acabamentosIds.includes(a.value)
                        return (
                          <Group key={a.value} gap="xs" wrap="nowrap" align="center">
                            <Checkbox
                              label={a.label}
                              checked={marcado}
                              onChange={(e) => setAcabamentosIds((ids) =>
                                e.currentTarget.checked ? [...ids, a.value] : ids.filter((x) => x !== a.value))}
                              style={{ minWidth: 220 }}
                            />
                            {marcado && (
                              <TextInput
                                placeholder="Detalhe (ex.: verniz localizado no logo)"
                                size="xs"
                                value={acabamentoDetalhes[a.value] ?? ''}
                                onChange={(e) => {
                                  const v = e.currentTarget.value
                                  setAcabamentoDetalhes((d) => ({ ...d, [a.value]: v }))
                                }}
                                style={{ flex: 1 }}
                              />
                            )}
                          </Group>
                        )
                      })}
                    </Stack>
                  </div>

                  <SimpleGrid cols={{ base: 1, sm: 2 }}>
                    <Select label="Forma de acondicionamento" placeholder="Selecione" clearable searchable
                      data={Array.from(new Set([...acondicionamentoOptions, ...(w.acondicionamento ? [w.acondicionamento] : [])]))} value={w.acondicionamento || null}
                      onChange={(v) => setW('acondicionamento', v ?? '')} />
                    <TextInput label="Quant. por volume" value={w.quantidadePorVolume}
                      onChange={(e) => setW('quantidadePorVolume', e.currentTarget.value)} />
                  </SimpleGrid>
                </>
              )}

              <Textarea label="Observações" placeholder="Informações adicionais sobre a solicitação"
                value={observacoes} onChange={(e) => setObservacoes(e.currentTarget.value)} minRows={3} autosize />
            </Stack>
          </Secao>

          {/* 4. Entrega e pagamento */}
          <Secao numero={4} icone={<IconTruckDelivery size={22} />} titulo="Entrega e pagamento" descricao="Prazo de pagamento e onde entregar." completo={secaoEntrega}>
            <Stack gap="sm">
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <Group gap={6} align="flex-end" wrap="nowrap">
                  <Select label="Prazo de pagamento" placeholder={prazoOptions.length ? 'Selecione' : 'Nenhum prazo cadastrado'}
                    data={prazoOptions} value={w.prazoPagamentoId || null} clearable style={{ flex: 1 }}
                    description="Somente os prazos cadastrados pela empresa."
                    onChange={(v) => setW('prazoPagamentoId', v ?? '')} />
                </Group>
              </SimpleGrid>
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <Select label="UF" data={UFS} searchable clearable value={w.ufOrigem || null}
                  onChange={(v) => setW('ufOrigem', v ?? '')} />
                <CidadeAutocomplete label="Cidade de origem" withAsterisk uf={w.ufOrigem} value={w.cidade}
                  onChange={(v) => setW('cidade', v)} />
              </SimpleGrid>

              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <div>
                  <Text size="sm" mb={4}>Entrega</Text>
                  <SegmentedControl fullWidth disabled={!!variacoesGrade} value={variacoesGrade ? 'FRACIONADA' : w.tipoEntrega} onChange={(v) => setW('tipoEntrega', v)}
                    data={[{ label: 'Única', value: 'UNICA' }, { label: 'Fracionada', value: 'FRACIONADA' }]} />
                </div>
              </SimpleGrid>
              <TextInput label="Nº da compra do cliente" description="Número do pedido de compra emitido pelo cliente (opcional)" maxLength={60}
                value={w.numeroCompraCliente} onChange={(e) => setW('numeroCompraCliente', e.currentTarget.value)} />
              {variacoesGrade ? (
                <Alert color="blue" variant="light">A programação de entrega deste pedido está na grade de variações (etapa 3).</Alert>
              ) : w.tipoEntrega === 'FRACIONADA' ? (
                <EntregasFracionadas value={entregas} onChange={setEntregas} quantidadeTotal={quantidadeTotal || null}
                  modo={modoEntrega} onModoChange={setModoEntrega} />
              ) : (
                <TextInput type="date" label="Data de entrega" description="Quando o cliente precisa receber"
                  min={new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10)}
                  value={w.dataEntrega} onChange={(e) => setW('dataEntrega', e.currentTarget.value)} />
              )}
              <Switch label="Entrega no mesmo endereço do CNPJ" checked={entregaMesmoEndereco}
                onChange={(e) => setEntregaMesmoEndereco(e.currentTarget.checked)} />
              {!entregaMesmoEndereco && (
                <Textarea label="Endereço de entrega" withAsterisk autosize minRows={2}
                  placeholder="Rua, número, bairro, cidade, UF, CEP"
                  value={w.entregaEndereco} onChange={(e) => setW('entregaEndereco', e.currentTarget.value)} />
              )}
            </Stack>
          </Secao>

          {/* 5. Anexos e discriminação */}
          <Secao numero={5} icone={<IconPaperclip size={22} />} titulo="Anexos e discriminação" descricao="Arte, referências e itens do pedido." completo={secaoAnexos} opcional>
            <Stack gap="sm">
              {pedeExplicacaoArte && (
                <ExplicacaoArte
                  titulo={tipoPedido === 'NOVO' ? 'Explique a nova arte' : 'Explique a alteração'}
                  texto={explicacaoArte} onTexto={setExplicacaoArte} gravador={gravadorArte}
                />
              )}
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <TextInput label="Anexo 1 (link)" placeholder="Drive / WhatsApp" value={w.anexo1Url}
                  onChange={(e) => setW('anexo1Url', e.currentTarget.value)} />
                <TextInput label="Anexo 2 (link)" value={w.anexo2Url}
                  onChange={(e) => setW('anexo2Url', e.currentTarget.value)} />
              </SimpleGrid>
              <div>
                <Text size="sm" fw={500} mb={6}>Arquivos (PDF ou imagem, até {MAX_ANEXOS} arquivos de 10 MB)</Text>
                <FileButton
                  multiple accept={ACCEPT_ANEXOS}
                  onChange={(lista) => {
                    const todos = [...pdfs, ...(lista ?? [])]
                    const validos = todos.filter((f) => ehAnexoPermitido(f) && f.size <= 10 * 1024 * 1024).slice(0, MAX_ANEXOS)
                    if (validos.length < todos.length) {
                      notifications.show({ message: `Use PDF ou imagem de até 10 MB, no máximo ${MAX_ANEXOS} arquivos.`, color: 'orange' })
                    }
                    setPdfs(validos)
                  }}
                >
                  {(props) => (
                    <UnstyledButton {...props}
                      style={{
                        display: 'block', width: '100%', padding: '18px 12px', borderRadius: 12, textAlign: 'center',
                        border: '2px dashed var(--mantine-color-default-border)', background: 'var(--mantine-color-default)',
                      }}>
                      <IconFileUpload size={28} color="var(--mantine-color-teal-6)" />
                      <Text fw={600} size="sm">Clique para escolher os arquivos</Text>
                      <Text size="xs" c="dimmed">{pdfs.length}/{MAX_ANEXOS} selecionado(s)</Text>
                    </UnstyledButton>
                  )}
                </FileButton>
                {pdfs.length > 0 && (
                  <Group gap={6} mt="xs">
                    {pdfs.map((f, i) => (
                      <Badge key={f.name + i} size="lg" variant="light" radius="sm"
                        leftSection={f.type === 'application/pdf' ? <IconFileTypePdf size={14} /> : <IconPhoto size={14} />}
                        rightSection={<CloseButton size="xs" aria-label="Remover" onClick={() => setPdfs((l) => l.filter((_, j) => j !== i))} />}
                        style={{ textTransform: 'none', maxWidth: 260 }}>
                        <Text size="xs" truncate="end" maw={180}>{f.name}</Text>
                      </Badge>
                    ))}
                  </Group>
                )}
              </div>
              <Textarea label="Discriminação (itens do pedido)" placeholder="Produto / descrição / quantidade por item"
                value={w.discriminacao} onChange={(e) => setW('discriminacao', e.currentTarget.value)} autosize minRows={2} />
            </Stack>
          </Secao>

          <style>{`.portal-barra-envio { bottom: 78px } @media (min-width: 62em) { .portal-barra-envio { bottom: 16px } }`}</style>
          {pendencias.length > 0 && (
            <Alert color="orange" variant="light" radius="md" icon={<IconAlertTriangle size={18} />} title="Para enviar, preencha:">
              {pendencias.join(', ')}.
            </Alert>
          )}

          <Paper
            shadow="lg" radius="lg" p="sm" withBorder
            className="portal-barra-envio" style={{ position: 'sticky', zIndex: 20, backdropFilter: 'blur(8px)', background: 'color-mix(in srgb, var(--mantine-color-body) 88%, transparent)' }}
          >
            <Group justify="space-between" wrap="nowrap" gap="sm">
              <Box style={{ flex: 1, minWidth: 0 }}>
                <Text size="sm" fw={700}>{formValido ? 'Tudo pronto para enviar' : `Faltam ${pendencias.length} item(ns)`}</Text>
                <Progress value={progresso} color={formValido ? 'teal' : 'blue'} size="sm" radius="xl" mt={4} />
              </Box>
              <Button type="submit" size="md" radius="xl" leftSection={<IconSend size={18} />}
                loading={criarSolicitacao.isPending} disabled={!formValido || criarSolicitacao.isPending}
                variant="gradient" gradient={{ from: 'green', to: 'teal', deg: 90 }}>
                Enviar solicitação
              </Button>
            </Group>
          </Paper>
        </Stack>
      </form>

      <Modal opened={prazoModal} onClose={() => setPrazoModal(false)} title="Novo prazo de pagamento" centered>
        <Stack gap="sm">
          <TextInput
            label="Descrição" withAsterisk placeholder="Ex.: 28/35/42, 30 dias, À vista"
            value={prazoDesc}
            onChange={(e) => { setPrazoDesc(e.currentTarget.value); sugerirPrazo(e.currentTarget.value) }}
            data-autofocus
          />
          <SimpleGrid cols={2}>
            <NumberInput label="Prazo médio (dias)" min={0} max={720} value={prazoDias}
              onChange={(v) => setPrazoDias(v === '' ? '' : Number(v))} />
            <NumberInput label="Parcelas" min={1} max={60} value={prazoParcelas}
              onChange={(v) => setPrazoParcelas(v === '' ? '' : Number(v))} />
          </SimpleGrid>
          <Text size="xs" c="dimmed">
            Dias e parcelas são sugeridos pela descrição; confira antes de salvar. O prazo fica disponível para todo o Comercial.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setPrazoModal(false)}>Cancelar</Button>
            <Button loading={salvandoPrazo} onClick={salvarPrazo}>Salvar prazo</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
