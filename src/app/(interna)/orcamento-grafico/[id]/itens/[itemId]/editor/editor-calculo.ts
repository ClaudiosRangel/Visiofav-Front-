/**
 * Editor do Cálculo — tipos da API e funções puras da tela (spec orcamento-editor-calculo).
 * O cálculo é sempre do servidor; aqui só montagem de dados para exibir e enviar.
 */

export type PapelFolha = 'CAPA' | 'MICRO' | 'CAPA_INTERNA' | 'AVULSO'

export interface ImpressaoFolha {
  cores?: string | null
  processoImpressao?: string | null
  coberturaTinta?: number | string | null
  maquinaId?: string | null
  numCores?: number
  tintas?: Array<Record<string, unknown>>
  /** Chapas: quantidade (vazio = nº de cores) × jogos (vazio = 1). */
  chapasQuantidade?: number | null
  chapasJogos?: number | null
  /** Quantidade de lavagens (informativo; padrão = nº de cores). */
  lavagens?: number | null
  /** Digitados na janela da impressão (vazio = calculado pela máquina). */
  producaoHora?: number | null
  entradas?: number | null
  tempoAcertoMin?: number | null
}

/** O que a impressão do plano usou no cálculo (servidor). */
export interface ImpressaoCalculada {
  tiragem?: number | null
  folhas?: number | null
  producaoHora?: number | null
  entradas?: number | null
  tempoAcertoMin?: number | null
  tempoProducaoMin?: number | null
}

export interface OpcoesFolha {
  naoCalcular?: boolean
  naoCobrarImpressao?: boolean
  naoExibirProposta?: boolean
  tiraRetira?: boolean
  pinca?: boolean
  refileFolha?: number | null
  refileFinal?: number | null
  contraPinca?: number | null
  corteDuplo?: number | null
}

export interface SuporteNc {
  nome?: string
  gramatura?: number | null
  espessura?: number | null
  formato?: string | null
  custoKg?: number | null
  freteKg?: number | null
  creditoIcms?: number | null
  creditoIpi?: number | null
}

export interface FolhaApi {
  id: string
  planoId: string | null
  papel: PapelFolha
  sequencia: number
  nome: string
  nomeExibido: string
  tiragem: number | null
  ocorrencias: number
  fibra: string | null
  formatoLarguraMm: number | null
  formatoAlturaMm: number | null
  formatoFolhaLarguraMm: number | null
  formatoFolhaAlturaMm: number | null
  suporteId: string | null
  suporteNome: string | null
  gramatura: number | null
  suporteNc: SuporteNc | null
  aproveitamento: number | null
  quebraFixa: number | null
  quebraVariavel: number | null
  apara: number | null
  /** Apara informativa calculada pelo servidor: 1 − (A × peças) ÷ C. */
  aparaCalculada?: number | null
  /** Aviso de apara acima do limite (padrão 25%), como no sistema de referência. */
  avisoApara?: string | null
  impressao: ImpressaoFolha[] | null
  opcoes: OpcoesFolha | null
  camposManuais: string[]
  alteradaNoEditor: boolean
  custoTotal: number | null
  impressaoCalculada?: ImpressaoCalculada | null
  resultadoCalculo?: { encaixe?: { aproveitamento?: number; folhasNecessarias?: number } } | null
}

export interface DetalhesAtividade {
  tiragem?: number | null
  producaoHora?: number | null
  entradas?: number | null
  repeticoes?: string | null
  tempoPrimeiroAcertoMin?: number | null
  quantAcertos?: number | null
  tempoPorAcertoMin?: number | null
  quebraFixa?: number | null
  quebraVariavel?: number | null
  formatoCorte?: string | null
  /** Centro de produção escolhido (vazio = o do cadastro da atividade). */
  centroProducaoId?: string | null
  restricaoIds?: string[]
}

export interface MaterialAtividade {
  materialAcabamentoId: string
  medida?: string | null
  coberturaFrente?: number | null
  coberturaVerso?: number | null
}

export interface AtividadeApi {
  id: string
  folhaId: string | null
  acabamentoId: string
  nome: string
  sequencia: number
  detalhes: DetalhesAtividade | null
  materiais: MaterialAtividade[] | null
  infoComplementar: string | null
  camposManuais: string[]
  /** Centro do cadastro da atividade (usado quando nenhum foi escolhido). */
  centroPadraoId?: string | null
  /** Valores que o cálculo usou (tiragem, produção/hora da faixa e restrição, repetições, acertos). */
  calculado?: DetalhesAtividade | null
}

/** Campos da janela "Detalhes..." que o cálculo preenche (o que o usuário digitar por cima vale). */
export const CAMPOS_CALCULADOS_ATIVIDADE = [
  'tiragem', 'producaoHora', 'entradas', 'repeticoes', 'tempoPrimeiroAcertoMin', 'quantAcertos', 'tempoPorAcertoMin',
] as const

/**
 * Só fica gravado como digitado o que difere do calculado: abrir e salvar sem mexer não "trava" valores,
 * e o campo igual ao calculado volta a acompanhar o cálculo. Puro.
 */
export function detalhesSemOCalculado(d: DetalhesAtividade, calculado: DetalhesAtividade | null | undefined): DetalhesAtividade {
  const saida: DetalhesAtividade = { ...d }
  for (const k of CAMPOS_CALCULADOS_ATIVIDADE) {
    const v = saida[k]
    if (v == null || v === '') {
      delete saida[k]
      continue
    }
    const c = calculado?.[k]
    if (c != null && String(c).trim().toLowerCase() === String(v).trim().toLowerCase()) delete saida[k]
  }
  return saida
}

export interface CentroOpcao {
  id: string
  nome: string
  impressao: boolean
}

/** Centros ativos da API → opções; impressão = tipo Impressão com formato de folha cadastrado. Puro. */
export function centrosDaApi(lista: unknown): CentroOpcao[] {
  const itens = (Array.isArray(lista) ? lista : []) as Array<Record<string, unknown>>
  return itens
    .filter((c) => c && typeof c.id === 'string')
    .map((c) => {
      const tipo = (c.tipoProcesso ?? {}) as { codigo?: unknown; descricao?: unknown }
      const ehImp = tipo.codigo === 'IMPRESSAO' || /impress/i.test(String(tipo.descricao ?? ''))
      const temFormato = Number(c.formatoFolhaLargura) > 0 && Number(c.formatoFolhaAltura) > 0
      const nome = [c.codigo, c.descricao].filter((x) => typeof x === 'string' && x.trim() !== '').join(' - ')
      return { id: c.id as string, nome: nome || String(c.id), impressao: ehImp && temFormato }
    })
}

/** Chapas = quantidade (vazio = cores) × jogos (vazio = 1). Puro, igual ao servidor. */
export function totalChapas(quantidade: number | null | undefined, jogos: number | null | undefined, cores: number): number {
  const q = Number(quantidade) > 0 ? Math.round(Number(quantidade)) : Math.max(0, Math.round(cores))
  const j = Number(jogos) > 0 ? Math.round(Number(jogos)) : 1
  return q * j
}

/** Nº de cores de "5x0" / "4x1" (frente + verso); tintas como reserva. Puro. */
export function coresDaImpressao(i: Pick<ImpressaoFolha, 'cores' | 'tintas' | 'numCores'> | null | undefined): number {
  const m = String(i?.cores ?? '').match(/^\s*(\d+)\s*[xX×]\s*(\d+)/)
  if (m) return Number(m[1]) + Number(m[2])
  return i?.numCores ?? i?.tintas?.length ?? 0
}

export interface VisaoEditor {
  item: {
    id: string
    descricao: string | null
    tiragem: number
    siglaAcabado: string | null
    medidas: Record<string, number> | null
    /** Comp x Larg x Alt do produto (ex.: `47x24x94`). */
    formatoProduto?: string | null
    /** Acondicionamento do item (ex.: Caixa Padrão), exibido no Acabamento do Produto. */
    acondicionamento?: string[]
    custoProducao: number | null
    valorTotal: number | null
    numeroOrcamento: number | null
    editavel: boolean
  }
  linhaProduto: string | null
  modelo: string
  /** Número do cálculo do item. */
  numeroCalculo?: number | null
  calculoOrigem: number | null
  gerado: boolean
  folhas: FolhaApi[]
  atividades: AtividadeApi[]
  custoFolhas: number
}

export const ROTULO_PAPEL: Record<PapelFolha, string> = {
  CAPA: 'Capa',
  MICRO: 'Microondulado',
  CAPA_INTERNA: 'Capa interna',
  AVULSO: 'Incluído no Editor',
}

/** Atividades agrupadas: uma linha por atividade, com os planos em que ela roda ("Aplicado sobre"). Puro. */
export function aplicadoSobre(atividades: readonly AtividadeApi[]): Map<string, { nome: string; folhaIds: string[]; produto: boolean }> {
  const m = new Map<string, { nome: string; folhaIds: string[]; produto: boolean }>()
  for (const a of [...atividades].sort((x, y) => x.sequencia - y.sequencia)) {
    const atual = m.get(a.acabamentoId) ?? { nome: a.nome, folhaIds: [], produto: false }
    if (a.folhaId === null) atual.produto = true
    else if (!atual.folhaIds.includes(a.folhaId)) atual.folhaIds.push(a.folhaId)
    m.set(a.acabamentoId, atual)
  }
  return m
}

/** Corpo do PUT de atividades a partir do mapa da tela. Puro. */
export function corpoAtividades(mapa: ReadonlyMap<string, { folhaIds: string[] }>) {
  return { atividades: [...mapa.entries()].map(([acabamentoId, v]) => ({ acabamentoId, folhaIds: [...v.folhaIds] })) }
}

const fmt = (n: number | null | undefined) => (n == null ? '' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }))

export function textoFormato(l: number | null | undefined, a: number | null | undefined): string {
  return l && a ? `${fmt(l)} x ${fmt(a)}` : '—'
}

/**
 * Montagem (repetições) do plano para exibir: a montagem digitada no item (ex.: 3x3) quando o cálculo a
 * trouxe e ela dá as mesmas peças por folha; senão "N x 1"; sem aproveitamento, `vazio`. Puro.
 */
export function textoMontagemDaFolha(
  f: { aproveitamento?: number | null; resultadoCalculo?: unknown },
  vazio = '—',
): string {
  const r = (f.resultadoCalculo ?? null) as {
    encaixe?: { aproveitamento?: number | null }
    atividadesCalculadas?: Array<{ repeticoes?: string | null }>
  } | null
  const aprov = Number(f.aproveitamento ?? r?.encaixe?.aproveitamento ?? 0)
  if (!(aprov > 0)) return vazio
  const rep = (r?.atividadesCalculadas ?? [])
    .map((a) => a?.repeticoes)
    .find((x) => {
      const m = /^(\d+)x(\d+)$/i.exec(String(x ?? ''))
      return !!m && Number(m[1]) * Number(m[2]) === aprov && Number(m[2]) > 1
    })
  return rep ?? `${aprov}x1`
}

/** "6x0 · Offset Plana" da 1ª impressão da folha; "—" sem impressão. Puro. */
export function textoImpressao(f: Pick<FolhaApi, 'impressao' | 'papel'>): string {
  const i = f.impressao?.[0]
  if (!i || f.papel === 'MICRO') return '—'
  const partes = [i.cores || (i.numCores ? `${i.numCores} cor(es)` : ''), i.processoImpressao || ''].filter(Boolean)
  return partes.length > 0 ? partes.join(' - ') : '—'
}

/** Texto "x,yy x z" → [x, z] em mm; inválido → null. Puro. */
export function lerFormato(texto: string): [number, number] | null {
  const m = texto.replace(/\s/g, '').replace(/\./g, '').replace(/,/g, '.').match(/^(\d+(?:\.\d+)?)[xX×](\d+(?:\.\d+)?)$/)
  if (!m) return null
  const l = Number(m[1])
  const a = Number(m[2])
  return l > 0 && a > 0 ? [l, a] : null
}

export const moeda = (n: number | null | undefined) =>
  (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
