export interface Composicao {
  quantidadeUnidades: number
  unidadesPorCaixa: number
  caixasTotal: number
  caixasPorPalete: number | null
  lastro: number | null
  camadas: number | null
  paletesCheios: number
  paleteParcial: { caixas: number; camadasCheias: number; caixasUltimaCamada: number } | null
  totalPaletes: number
  semPaletizacao: boolean
  pesoCaixaKg: number | null
  pesoTotalKg: number | null
  caixaCm: { largura: number; altura: number; comprimento: number } | null
  alturaPaleteCheioM: number | null
}

export interface SaldoDTO {
  produtoId: string
  codigo: string
  nome: string
  unidade: string
  quantidade: number
  lote: string | null
  validade: string | null
  diasParaVencer: number | null
  recebidoEm: string
  idadeDias: number
  bloqueado: boolean
  motivoBloqueio: string | null
  /** Saldo criado pelo script de demonstração do mapa 3D. */
  demonstracao?: boolean
  /** Ordem de Produção de origem (ligada pelo lote). */
  op?: {
    id: string
    numero: number
    referencia: string
    cliente: string | null
    produtoOp: string | null
    status: string
    quantidade: number
    entrega: string | null
  } | null
  sku: { descricao: string | null; codigoBarra: string | null; unidade: string; tipoPalete: string | null } | null
  composicao: Composicao
}

export interface EnderecoDTO {
  id: string
  codigo: string | null
  rua: string | null
  predio: string | null
  nivel: string | null
  apto: string | null
  tipo: string
  estrategia?: string
  tipoEndereco?: string
  area: string | null
  zona: string | null
  bloqueado: boolean
  motivoBloqueio: string | null
  quarentena: boolean
  inventarioAtivo: boolean
  estrutura: {
    descricao: string
    tipo: string
    largura: number | null
    altura: number | null
    comprimento: number | null
    capacidadeKg: number | null
    paletesPorPosicao?: number
    capacidadePaleteKg?: number | null
    cubagemPalete?: { modo: 'CALCULADA' | 'MANUAL'; valor: number | null; calculada: number | null }
  } | null
  capacidadeNivel: { pesoMaximoKg: number | null; paletesMaximo: number | null } | null
  saldos: SaldoDTO[]
}

export interface LayoutParams {
  larguraCorredorM: number
  espacoEntreRuasM: number
  larguraBaiaM: number
  profundidadeM: number
  alturaNivelM: number
  margemGalpaoM: number
  alturaGalpaoM: number
}

export interface DadosMapa3D {
  deposito: { id: string; descricao: string }
  layout: LayoutParams
  total: number
  truncado: boolean
  geradoEm: string
  data: EnderecoDTO[]
}

export type ModoCor = 'FEFO' | 'FIFO' | 'OCUPACAO' | 'PRODUTO'
