// ─── Auth ────────────────────────────────────────────────────────
export interface LoginPayload {
  email: string
  senha: string
  empresaId?: string
}

export interface LoginResponse {
  accessToken: string
  refreshToken: string
  representante: {
    id: string
    nome: string
    email: string
    empresaId: string
    vendedorId: string
    senhaTemporaria: boolean
  }
}

export interface TrocarSenhaPayload {
  senhaAtual: string
  novaSenha: string
}

// ─── Clientes ────────────────────────────────────────────────────
export interface ClienteCarteira {
  id: string
  razaoSocial: string
  nomeFantasia: string | null
  cpfCnpj: string
  inscricaoEstadual: string | null
  telefone: string | null
  email: string | null
  cidade: string | null
  uf: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cep: string | null
}

export interface CriarClientePayload {
  razaoSocial: string
  nomeFantasia?: string
  cpfCnpj: string
  inscricaoEstadual?: string
  telefone?: string
  email?: string
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
  cidade?: string
  uf?: string
  cep?: string
}

export interface EditarClientePayload {
  telefone?: string
  email?: string
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
  cidade?: string
  uf?: string
  cep?: string
}

export interface SolicitarAlteracaoFiscalPayload {
  razaoSocial?: string
  cpfCnpj?: string
  inscricaoEstadual?: string
}

// ─── Solicitações de Orçamento ───────────────────────────────────
export type StatusSolicitacao =
  | 'PENDENTE'
  | 'EM_ORCAMENTO'
  | 'PRECIFICADA'
  | 'CONVERTIDA'
  | 'RECUSADA'
  | 'CANCELADA'

export interface ItemSolicitacao {
  produtoNome: string
  quantidade: number
  especificacao?: string
  precoUnitario?: number  // apenas quando status >= CALCULADO
  precoTotal?: number     // apenas quando status >= CALCULADO
}

export interface SolicitacaoOrcamento {
  id: string
  clienteId: string | null
  clienteNome: string | null
  status: StatusSolicitacao
  criadoEm: string
  atualizadoEm?: string
  tipoEmbalagem: string
  quantidade: number
  medidaLargura?: number | null
  medidaAltura?: number | null
  medidaComprimento?: number | null
  acabamentos?: string | null
  observacoes?: string | null
  precoVenda?: number | null
  precoUnitario?: number | null
  /** Nome do produto informado na solicitação. */
  produtoNome?: string | null
  /** Tiragens pedidas, separadas por vírgula (ex.: "10000, 15000, 25000"). */
  tiragensTexto?: string | null
  propostaLiberadaEm?: string | null
  aprovadaClienteEm?: string | null
  aprovadaClientePor?: string | null
  convertidaPedidoEm?: string | null
  motivoRecusa?: string | null
  dataEntrega?: string | null
  /** Números para citar ao Comercial (existem depois que o Comercial inicia o orçamento / gera o pedido). */
  numeroOrcamento?: number | null
  numeroCompraCliente?: string | null
  numeroPedidoProposta?: number | null
  numeroPedidoVenda?: number | null
  tipoEntrega?: string | null
  entregasProgramadas?: Array<{ data: string; quantidade: number }> | null
  entregaMesmoEndereco?: boolean | null
  entregaEndereco?: string | null
  /** Montados pelo servidor: endereço completo do cliente, local de entrega e programação em texto. */
  enderecoCliente?: string | null
  enderecoEntregaCompleto?: string | null
  programacaoEntrega?: string | null
  alteracoesRep?: Array<{ em: string; itens: Array<{ rotulo: string; antes: string; depois: string }> }> | null
}

/** Tiragens da solicitação: as do texto (vírgula/; /espaço) ou, sem texto, a quantidade. Puro. */
export function tiragensDaSolicitacao(s: Pick<SolicitacaoOrcamento, 'tiragensTexto' | 'quantidade'>): number[] {
  const lista = String(s.tiragensTexto ?? '')
    .split(/[,;\s]+/)
    .map((t) => Number(t.replace(/\./g, '').replace(',', '.')))
    .filter((n) => Number.isFinite(n) && n > 0)
  const unicas = [...new Set(lista)]
  if (unicas.length > 0) return unicas
  return s.quantidade > 0 ? [s.quantidade] : []
}

export interface CriarSolicitacaoPayload {
  clienteId?: string
  clienteNome?: string
  clienteCpfCnpj?: string
  tipoEmbalagem: string
  quantidade: number
  medidaLargura?: number
  medidaAltura?: number
  medidaComprimento?: number
  acabamentos?: string
  observacoes?: string
  // Campos da planilha Carton Wega (B2 Fase B) — todos opcionais.
  tipoPedido?: 'REPETICAO' | 'MOSTRUARIO' | 'NOVO'
  /** Repetição: produto já fabricado que o representante quer reproduzir. */
  produtoId?: string
  jaCliente?: boolean
  mercado?: string
  ufOrigem?: string
  cidade?: string
  tipoEntrega?: 'UNICA' | 'FRACIONADA'
  entregaFracionadaDias?: string
  entregasProgramadas?: Array<{ data: string; quantidade: number }>
  numeroCompraCliente?: string
  prazoPagamento?: string
  produtoNome?: string
  dataValidade?: string
  variacoesArte?: string
  exportacao?: 'COMUM' | 'EXPORTACAO'
  cartao?: string
  gramaturaTexto?: string
  cartaoFsc?: boolean
  medidasTexto?: string
  corteInternoVerso?: boolean
  passtime?: boolean
  matriz?: string
  acabamentoManual?: boolean
  quantidadePorVolume?: string
  /** Quem envia o orçamento ao cliente: o representante ou o Setor de Orçamento. */
  quemEnviaProposta?: 'REPRESENTANTE' | 'EMPRESA'
  anexo1Url?: string
  anexo2Url?: string
  discriminacao?: string
  // Alinhamento Portal x Pedidos/Propostas (reunião 24/11/2026)
  exigeAmostra?: boolean
  solicitaAlteracao?: boolean
  tiragensTexto?: string
  prazoPagamentoId?: string
  materiaPrimaCamadas?: Array<{ funcao: string; suporte: string; gramatura?: string }>
  situacaoFaca?: 'NOVA' | 'EXISTENTE'
  numeroMatriz?: string
  alteracaoImpressao?: string
  explicacaoArte?: string
  entregaMesmoEndereco?: boolean
  entregaEndereco?: string
  acondicionamento?: string
  acabamentosSelecionados?: Array<{ acabamentoId?: string; nome: string }>
}

// ─── Pipeline ────────────────────────────────────────────────────
export type StatusPedido =
  | 'ORCAMENTO'
  | 'PV'
  | 'OP'
  | 'PRODUCAO'
  | 'EXPEDICAO'
  | 'ENTREGUE'

export interface PedidoPipeline {
  pedidoVendaId: string
  numeroPedido: number
  clienteNome: string
  clienteId: string | null
  valorTotal: number
  dataEntrega: string | null
  criadoEm: string
  etapaAtual: string
  etapaIndex: number
  progressoProducao: number | null
}

export interface DetalhePipeline {
  id: string
  numero: string
  clienteNome: string
  statusAtual: StatusPedido
  percentualProducao: number | null // só quando status === 'PRODUCAO'
  produtos: Array<{ nome: string; quantidade: number }>
  criadoEm: string
  dataEntregaPrevista: string | null
  transicoes: Array<{ status: StatusPedido; data: string }>
}

// ─── Comissões ───────────────────────────────────────────────────
export interface ResumoComissao {
  mes: number
  ano: number
  projetada: number
  realizada: number
}

export interface DetalheComissao {
  pedidoVendaId: string
  numeroPedido: number
  clienteNome: string | null
  precoVenda: number
  comissaoPercentual: number
  comissaoValor: number
  status: 'PROJETADA' | 'REALIZADA'
  dataPedido: string
  dataRealizacao: string | null
}

// ─── Notificações ────────────────────────────────────────────────
export interface Notificacao {
  id: string
  titulo: string
  mensagem: string
  lida: boolean
  criadoEm: string
}

// ─── Dashboard ───────────────────────────────────────────────────
export interface DashboardData {
  orcamentosPendentes: number
  pipeline: Record<StatusPedido, number>
  comissaoMes: { projetada: number; realizada: number }
}
