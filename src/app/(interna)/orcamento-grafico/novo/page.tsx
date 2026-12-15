'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Title, Stack, Stepper, Group, Button, Paper, Container, LoadingOverlay, Divider,
} from '@mantine/core'
import { IconArrowLeft, IconArrowRight, IconDeviceFloppy, IconSend } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

import StepCliente from './StepCliente'
import StepTipo from './StepTipo'
import StepMedidas from './StepMedidas'
import StepPapel, { papelPreenchido } from './StepPapel'
import StepCores from './StepCores'
import StepAcabamentos from './StepAcabamentos'
import StepItensDiversos from './StepItensDiversos'
import StepDadosTecnicos from './StepDadosTecnicos'
import StepRevisao from './StepRevisao'
import { montarPayloadDadosTecnicos } from './dadosTecnicosPayload'
import type { SelecaoPendente } from '../[id]/editor/catalogo/catalogo.types'
import { lerPreImpressao, type PreImpressao } from '../[id]/itens/[itemId]/_item/pre-impressao'

// ============================================================================
// Tipos do Wizard
// ============================================================================

export interface CorItem {
  nome: string
  tipo: 'CMYK' | 'PANTONE'
  coberturaPercent: number
  precoKg: number
  rendimentoM2Kg: number
  /** Janela "Tintas": tinta do cadastro e complemento (fora do cálculo). */
  tintaId?: string | null
  tinta?: string | null
  complemento?: string | null
}

export interface AcabamentoItem {
  tipo: string
  label: string
  ativo: boolean
  custoHora: number
  velocidade: number
  custoMaterialM2: number
}

/**
 * Acabamento RICO selecionado do cadastro (paridade Calcgraf). Referencia um
 * AcabamentoGrafico por id e carrega os overrides por orçamento (consumo de
 * material, tempos). Enviado ao backend em `acabamentosRicos`.
 */
export interface AcabamentoRicoSelecionado {
  acabamentoId: string
  nome: string
  naturezaCusto: 'HORA_MAQUINA' | 'MATERIAL_KG' | 'MATERIAL_UN' | 'CUSTO_FIXO'
  // overrides por orçamento (opcionais — default vem do cadastro)
  variavelKg?: number
  precoKg?: number
  variavelUn?: number
  precoUn?: number
  valorFixo?: number
  custoHora?: number
  producaoHora?: number
  unidadeBase?: 'FOLHA' | 'PRODUTO'
  quantAcertos?: number
  tempoPorAcertoMin?: number
  tempoPrimeiroAcertoMin?: number
  tempoFixoHoras?: number
  tempoVarHoras?: number
  // Restrição (sub-opção) escolhida para este acabamento rico (Fase 3 — GCad).
  restricaoAcabamentoId?: string
  // P16 — seleção INFORMATIVA (restrição/material/medida) por acabamento. Só
  // texto/número descritivo: persistido em acabamentosRicos e exibido no
  // relatório/detalhe, SEM efeito no cálculo/preço. Ver spec P16.
  restricaoNome?: string
  materialNome?: string
  medidaMm?: number
}

/**
 * Material de acabamento (R6 — orcamento-grafico-paridade-total-calcgraf) que
 * o usuário escolhe COMPUTAR no custo do item. Quando `computarCusto` é true, o
 * backend soma `valorUnitario × quantidade` ao Material Direto. A lista é
 * enviada no payload do item como `materiaisAcabamento`; itens não marcados
 * ficam com `computarCusto=false` (ou são omitidos).
 */
export interface MaterialAcabamentoItem {
  materialAcabamentoId?: string
  nome?: string
  computarCusto: boolean
  valorUnitario?: number | null
  quantidade?: number | null
  // Fase 2 (catálogo no editor): linhas criadas pela seleção de material por
  // atividade levam `origem: 'SELECAO'` e `selecaoId`. Ausentes = linha manual.
  origem?: string
  selecaoId?: string
}

export interface WizardFormData {
  // Linha de Produto — 1ª escolha do fluxo de criação (etapa inicial do Step
  // Produto). Opcional/aditivo: orçamento sem linha funciona igual (R2.9).
  linhaProdutoId?: string | null
  // Step 1 — Cliente
  clienteId: string | null
  clienteNome: string
  vendedorId: string | null
  // Modo Repetição: produto cadastrado que este orçamento reproduz (opcional)
  produtoId: string | null
  produtoNome: string
  // Step 2 — Tipo
  tipoEmbalagemId: string | null
  tipoEmbalagem: any | null
  // Step 3 — Medidas
  medidas: Record<string, number>
  // Step 4 — Papel (paridade Calcgraf: Suporte → Preço do papel/gramatura)
  suporteId: string | null
  suporteNome?: string
  /** Suporte de produção do item (só edição de item existente; opcional no wizard). */
  suporteProducaoId?: string | null
  papelId: string | null
  papelDescricao: string
  gramatura: number
  precoKg: number
  /** Preço do papel digitado pelo usuário para este item (vale sobre o cadastro). null = do cadastro. */
  precoKgManual?: number | null
  /** Papel avulso: descrição, gramatura e preço digitados, sem papel do cadastro. */
  papelAvulso?: boolean
  // Step 5 — Cores
  cores: CorItem[]
  // Step 6 — Acabamentos (legado: lista fixa; ricos: do cadastro Calcgraf)
  acabamentos: AcabamentoItem[]
  acabamentosRicos: AcabamentoRicoSelecionado[]
  // R6 — materiais de acabamento a computar no custo (soma ao Material Direto)
  materiaisAcabamento?: MaterialAcabamentoItem[]
  // Step 7 — Revisão
  quantidade: number
  /**
   * Várias tiragens do item (valem para todos os planos). `undefined` = não altera as já gravadas;
   * `[]` = remove (volta a uma tiragem só); com valores = a lista nova. `quantidade` acompanha a primeira.
   */
  tiragens?: number[] | null
  tabelaMargemId: string | null
  // Paridade Calcgraf: máquina de impressão escolhida + imposição real (peças/folha)
  maquinaId?: string | null
  aproveitamentoManual?: number | null
  // GCad: modelo de faca selecionado (o encaixe real é aplicado no backend)
  modeloFacaId: string | null
  // Fase 4 — matriz de impressão (MD), tinta cobertura/direto
  matrizQuantidade?: number | null
  matrizPrecoUnitario?: number | null
  tintaModo?: 'COBERTURA' | 'CONSUMO_DIRETO'
  tintaConsumoKg?: number | null
  tintaPrecoKg?: number | null
  // Fase 4 — itens diversos / fornecidos / campos livres
  itensDiversos?: Array<{ descricao: string; quantidade: number; valor: number; fixo: boolean }>
  itensFornecidos?: Array<{ descricao: string; quantidade: number }>
  camposLivres?: Array<{ rotulo: string; conteudo: string }>
  /** Janela Pré-Impressão (CTP, fotolito, contatos, montagem); só gravada, não altera o preço. */
  preImpressao?: PreImpressao | null
  // ──────────────────────────────────────────────────────────────────────────
  // Task 4 (spec orcamento-grafico-op-relatorio-paridade) — Dados Técnicos:
  // paridade (Req 1), geometria/formatos (Req 2) e acondicionamento (Req 3).
  // Campos de paridade são apenas persistidos/exibidos; os de geometria afetam
  // o cálculo no backend. Todos opcionais.
  // ──────────────────────────────────────────────────────────────────────────
  // Paridade (Req 1 / 3)
  siglaAcabado?: string
  tributacao?: string
  processoImpressao?: string
  coberturaTintaTexto?: string
  fabricante?: string
  microondulado?: boolean
  /** Material microondulado selecionado (cadastro) quando `microondulado` = true. */
  materialMicroonduladoId?: string | null
  /** Suporte (papel) do microondulado do item de plano Ãºnico e o nome exibido. */
  microSuporteId?: string | null
  microSuporteNome?: string | null
  fornecido?: boolean
  qtdModelos?: number | null
  arte?: string
  observacao?: string
  observacaoAreasOp?: string
  conteudoVolume?: number | null
  acondicionamento?: Array<{ descricao: string }>
  // Geometria / formatos (Req 2)
  comprimentoMm?: number | null
  larguraMm?: number | null
  alturaMm?: number | null
  abaColaMm?: number | null
  abaFechamentoMm?: number | null
  fibra?: boolean
  montagemLinhas?: number | null
  montagemColunas?: number | null
  formatoSupLarguraMm?: number | null
  formatoSupAlturaMm?: number | null
  formatoCorteLarguraMm?: number | null
  formatoCorteAlturaMm?: number | null
  ajusteCorteMicroMm?: number | null
  // Contexto para a Conferência foto × recálculo (spec
  // orcamento-repeticao-engenharia-completa). Preenchidos só na EDIÇÃO de um item
  // que veio de um cálculo da biblioteca: permitem o StepRevisao chamar
  // GET /orcamento-grafico/:orcId/itens/:itemId/conferencia. Ausentes na criação.
  _conferenciaOrcamentoId?: string | null
  _conferenciaItemId?: string | null
  _engenhariaPendentes?: string[] | null
  // Item SALVO em edição (QUALQUER origem, não só repetição). Usados para buscar
  // recursos vinculados ao item persistido — ex.: o arquivo de encaixe real
  // (P15). Ausentes na criação do zero.
  _itemSalvoOrcamentoId?: string | null
  _itemSalvoId?: string | null
  // Tiragens informadas na proposta/RFQ (texto "1000,2000"), para pré-preencher
  // o campo "Tiragens (separadas por vírgula)" da Revisão e já montar a grade de
  // comparação. Extraído das observações do orçamento. Ausente = campo vazio.
  _faixasTiragemIniciais?: string | null
  // Imagem da FACA do produto (dataURL/base64) vinda do orçamento, e foto do
  // produto (URL) — exibidas em Dados Técnicos e na Revisão (encaixe/imposição),
  // uma ao lado da outra. Só visualização; não afetam o cálculo.
  _imagemFaca?: string | null
  _imagemProdutoUrl?: string | null
  // ──────────────────────────────────────────────────────────────────────────
  // Fase 2 (orcamento-grafico-catalogo-no-editor) — Produto Gráfico do catálogo.
  // Indefinido = não enviar ao salvar (não altera); null = limpar.
  // ──────────────────────────────────────────────────────────────────────────
  produtoGraficoId?: string | null
  /** Nome do produto (exibição, inclusive de produto inativo). */
  _produtoGraficoNome?: string | null
  /** Seleções de material escolhidas antes do 1º salvamento (aplicadas no passe). */
  _selecoesPendentes?: SelecaoPendente[]
  /** Marca (ISO) de quando os defaults do catálogo foram aplicados. */
  _catalogoAplicadoEm?: string | null
}

const INITIAL_FORM: WizardFormData = {
  linhaProdutoId: null,
  clienteId: null,
  clienteNome: '',
  vendedorId: null,
  produtoId: null,
  produtoNome: '',
  tipoEmbalagemId: null,
  tipoEmbalagem: null,
  medidas: {},
  suporteId: null,
  suporteNome: '',
  papelId: null,
  papelDescricao: '',
  gramatura: 0,
  precoKg: 0,
  cores: [
    { nome: 'Ciano', tipo: 'CMYK', coberturaPercent: 30, precoKg: 45, rendimentoM2Kg: 15000 },
    { nome: 'Magenta', tipo: 'CMYK', coberturaPercent: 30, precoKg: 45, rendimentoM2Kg: 15000 },
    { nome: 'Amarelo', tipo: 'CMYK', coberturaPercent: 30, precoKg: 40, rendimentoM2Kg: 15000 },
    { nome: 'Preto', tipo: 'CMYK', coberturaPercent: 40, precoKg: 35, rendimentoM2Kg: 18000 },
  ],
  acabamentos: [
    { tipo: 'CORTE_VINCO', label: 'Corte e Vinco', ativo: true, custoHora: 180, velocidade: 4000, custoMaterialM2: 0 },
    { tipo: 'COLAGEM', label: 'Colagem', ativo: true, custoHora: 150, velocidade: 8000, custoMaterialM2: 0 },
    { tipo: 'VERNIZ_UV', label: 'Verniz UV', ativo: false, custoHora: 200, velocidade: 5000, custoMaterialM2: 0.12 },
    { tipo: 'LAMINACAO_BOPP', label: 'Laminação BOPP', ativo: false, custoHora: 220, velocidade: 3000, custoMaterialM2: 0.18 },
    { tipo: 'HOT_STAMPING', label: 'Hot Stamping', ativo: false, custoHora: 250, velocidade: 2000, custoMaterialM2: 0.25 },
  ],
  acabamentosRicos: [],
  materiaisAcabamento: [],
  quantidade: 10000,
  tabelaMargemId: null,
  maquinaId: null,
  aproveitamentoManual: null,
  modeloFacaId: null,
  matrizQuantidade: null,
  matrizPrecoUnitario: null,
  tintaModo: 'COBERTURA',
  tintaConsumoKg: null,
  tintaPrecoKg: null,
  itensDiversos: [],
  itensFornecidos: [],
  camposLivres: [],
  preImpressao: null,
  // Task 4 — Dados Técnicos (paridade / geometria / acondicionamento)
  siglaAcabado: '',
  tributacao: '',
  processoImpressao: '',
  coberturaTintaTexto: '',
  fabricante: '',
  microondulado: false,
  materialMicroonduladoId: null,
  fornecido: false,
  qtdModelos: null,
  arte: '',
  observacao: '',
  observacaoAreasOp: '',
  conteudoVolume: null,
  acondicionamento: [],
  comprimentoMm: null,
  larguraMm: null,
  alturaMm: null,
  abaColaMm: null,
  abaFechamentoMm: null,
  fibra: false,
  montagemLinhas: null,
  montagemColunas: null,
  formatoSupLarguraMm: null,
  formatoSupAlturaMm: null,
  formatoCorteLarguraMm: null,
  formatoCorteAlturaMm: null,
  ajusteCorteMicroMm: null,
}

/**
 * Extrai as tiragens da tag "Tiragens: 1000,2000" das observações do orçamento
 * (gravada no encaminhamento do RFQ). Retorna o texto cru para o campo de faixas
 * da Revisão (ex.: "1000,2000"); string vazia quando não houver.
 */
export function extrairTiragensDasObservacoes(obs: string | null | undefined): string {
  if (!obs) return ''
  for (const linha of obs.split('\n')) {
    const m = linha.match(/Tiragens?\s*:?\s*(.+)/i)
    if (m && m[1]?.trim()) return m[1].trim()
  }
  return ''
}

// Fluxo: 'Dados Técnicos' entra logo após 'Cores' (índice 5), antes dos
// acabamentos — reúne geometria/montagem/formatos que descrevem a peça depois
// de definidos papel e cores. 'Revisão' continua sendo o último step (índice 8).
// Steps do wizard. "Produto" funde Tipo + Medidas + Papel numa única tela
// (antes eram 3 steps). Revisão segue como último.
const STEP_LABELS = ['Cliente', 'Produto', 'Cores', 'Dados Técnicos', 'Acabamentos', 'Diversos', 'Revisão']

export default function NovoOrcamentoGraficoPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const editId = searchParams.get('editId')
  const isEditing = !!editId

  const [active, setActive] = useState(0)
  const [formData, setFormData] = useState<WizardFormData>(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [loadingEdit, setLoadingEdit] = useState(!!editId)

  // Carregar dados do orçamento existente quando em modo edição
  useEffect(() => {
    if (!editId) return

    const carregarOrcamento = async () => {
      setLoadingEdit(true)
      try {
        const { data } = await api.get(`/orcamento-grafico/${editId}`)

        // Mapear cores da API para CorItem[]
        const coresMapeadas: CorItem[] = (data.cores || []).map((c: any) => ({
          nome: c.nome,
          tipo: c.tipo,
          coberturaPercent: c.coberturaPercent,
          precoKg: c.precoKg ?? 45,
          rendimentoM2Kg: c.rendimentoM2Kg ?? 15000,
        }))

        // Mapear acabamentos da API para AcabamentoItem[]
        // Se a API retorna acabamentos, usa-os; senão mantém defaults do INITIAL_FORM
        const acabamentosDaApi = data.acabamentos || []
        let acabamentosMapeados: AcabamentoItem[]

        if (acabamentosDaApi.length > 0) {
          // Tem acabamentos salvos — mapear com base nos defaults
          acabamentosMapeados = INITIAL_FORM.acabamentos.map(acabDefault => {
            const encontrado = acabamentosDaApi.find((a: any) => a.tipo === acabDefault.tipo)
            if (encontrado) {
              return {
                ...acabDefault,
                ativo: true,
                custoHora: encontrado.custoHora ?? acabDefault.custoHora,
                velocidade: encontrado.velocidade ?? acabDefault.velocidade,
                custoMaterialM2: encontrado.custoMaterialM2 ?? acabDefault.custoMaterialM2,
              }
            }
            return { ...acabDefault, ativo: false }
          })

          // Acabamentos da resposta que não estão no default
          for (const acab of acabamentosDaApi) {
            const jaExiste = acabamentosMapeados.some(a => a.tipo === acab.tipo)
            if (!jaExiste) {
              acabamentosMapeados.push({
                tipo: acab.tipo,
                label: acab.tipo,
                ativo: true,
                custoHora: acab.custoHora ?? 0,
                velocidade: acab.velocidade ?? 0,
                custoMaterialM2: acab.custoMaterialM2 ?? 0,
              })
            }
          }
        } else {
          // Sem acabamentos salvos — usar defaults com os dois primeiros ativos
          acabamentosMapeados = INITIAL_FORM.acabamentos.map(a => ({ ...a }))
        }

        // Determinar gramatura e precoKg — usar os salvos se existirem
        const gramaturaCarregada = data.gramatura ? Number(data.gramatura) : 0
        // precoKg do papel não é salvo diretamente no orçamento; tentar extrair do resultadoCalculo
        // Se não encontrar, usar valor aproximado de mercado (R$ 4.50/kg para papel cartão)
        let precoKgCarregado = 0
        if (data.resultadoCalculo?.papel?.precoKg) {
          precoKgCarregado = Number(data.resultadoCalculo.papel.precoKg)
        }
        if (precoKgCarregado <= 0) {
          precoKgCarregado = 4.50 // preço fictício padrão para não bloquear edição
        }

        const formCarregado: WizardFormData = {
          linhaProdutoId: data.linhaProdutoId ?? null,
          clienteId: data.clienteId ?? null,
          clienteNome: data.clienteNome ?? '',
          vendedorId: data.vendedorId ?? null,
          produtoId: data.produtoId ?? null,
          produtoNome: '',
          tipoEmbalagemId: data.tipoEmbalagemId ?? null,
          tipoEmbalagem: data.tipoEmbalagem ?? null,
          medidas: data.medidas ?? {},
          suporteId: data.suporteId ?? null,
          suporteNome: data.suporteNome ?? '',
          papelId: data.papelId ?? null,
          papelDescricao: data.papelDescricao ?? '',
          gramatura: gramaturaCarregada,
          precoKg: precoKgCarregado,
          cores: coresMapeadas.length > 0 ? coresMapeadas : INITIAL_FORM.cores,
          acabamentos: acabamentosMapeados,
          // R6 — materiais de acabamento computados no custo (reabrir)
          materiaisAcabamento: Array.isArray(data.materiaisAcabamento)
            ? data.materiaisAcabamento.map((m: any) => ({
                materialAcabamentoId: m.materialAcabamentoId ?? undefined,
                nome: m.nome ?? undefined,
                computarCusto: m.computarCusto ?? true,
                valorUnitario: m.valorUnitario != null ? Number(m.valorUnitario) : null,
                quantidade: m.quantidade != null ? Number(m.quantidade) : null,
              }))
            : [],
          quantidade: data.quantidade ?? 10000,
          tabelaMargemId: formData.tabelaMargemId,
          maquinaId: data.maquinaId ?? null,
          modeloFacaId: data.modeloFacaId ?? null,
          matrizQuantidade: data.matrizQuantidade != null ? Number(data.matrizQuantidade) : null,
          matrizPrecoUnitario: data.matrizPrecoUnitario != null ? Number(data.matrizPrecoUnitario) : null,
          tintaModo: data.tintaModo ?? 'COBERTURA',
          tintaConsumoKg: data.tintaConsumoKg != null ? Number(data.tintaConsumoKg) : null,
          tintaPrecoKg: null,
          itensDiversos: data.itensDiversos ?? [],
          itensFornecidos: data.itensFornecidos ?? [],
          camposLivres: data.camposLivres ?? [],
          preImpressao: lerPreImpressao(data.preImpressao),
          // Task 4 — Dados Técnicos (paridade / geometria / acondicionamento)
          siglaAcabado: data.siglaAcabado ?? '',
          tributacao: data.tributacao ?? '',
          processoImpressao: data.processoImpressao ?? '',
          coberturaTintaTexto: data.coberturaTintaTexto ?? '',
          fabricante: data.fabricante ?? '',
          microondulado: data.microondulado ?? false,
          materialMicroonduladoId: data.materialMicroonduladoId ?? null,
          fornecido: data.fornecido ?? false,
          qtdModelos: data.qtdModelos != null ? Number(data.qtdModelos) : null,
          arte: data.arte ?? '',
          observacao: data.observacao ?? '',
          observacaoAreasOp: data.observacaoAreasOp ?? '',
          conteudoVolume: data.conteudoVolume != null ? Number(data.conteudoVolume) : null,
          acondicionamento: Array.isArray(data.acondicionamento)
            ? data.acondicionamento.map((a: any) => ({ descricao: a?.descricao ?? '' }))
            : [],
          comprimentoMm: data.comprimentoMm != null ? Number(data.comprimentoMm) : null,
          larguraMm: data.larguraMm != null ? Number(data.larguraMm) : null,
          alturaMm: data.alturaMm != null ? Number(data.alturaMm) : null,
          abaColaMm: data.abaColaMm != null ? Number(data.abaColaMm) : null,
          abaFechamentoMm: data.abaFechamentoMm != null ? Number(data.abaFechamentoMm) : null,
          fibra: data.fibra ?? false,
          montagemLinhas: data.montagemLinhas != null ? Number(data.montagemLinhas) : null,
          montagemColunas: data.montagemColunas != null ? Number(data.montagemColunas) : null,
          formatoSupLarguraMm: data.formatoSupLarguraMm != null ? Number(data.formatoSupLarguraMm) : null,
          formatoSupAlturaMm: data.formatoSupAlturaMm != null ? Number(data.formatoSupAlturaMm) : null,
          formatoCorteLarguraMm: data.formatoCorteLarguraMm != null ? Number(data.formatoCorteLarguraMm) : null,
          formatoCorteAlturaMm: data.formatoCorteAlturaMm != null ? Number(data.formatoCorteAlturaMm) : null,
          ajusteCorteMicroMm: data.ajusteCorteMicroMm != null ? Number(data.ajusteCorteMicroMm) : null,
          // Tiragens da proposta/RFQ (tag "Tiragens: 1000,2000" nas observações)
          // para pré-preencher a grade de comparação da Revisão.
          _faixasTiragemIniciais: extrairTiragensDasObservacoes(data.observacoes),
          // Imagem da faca do orçamento (exibida em Dados Técnicos e na Revisão).
          _imagemFaca: data.imagemFaca ?? null,
          // Foto do produto cadastrado (resolvida pelo backend) — ao lado da faca.
          _imagemProdutoUrl: data.imagemProdutoUrl ?? null,
        }

        setFormData(formCarregado)
      } catch (err: any) {
        notifications.show({
          title: 'Erro',
          message: err?.response?.data?.message || 'Erro ao carregar orçamento para edição.',
          color: 'red',
        })
      } finally {
        setLoadingEdit(false)
      }
    }

    carregarOrcamento()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId])

  const updateForm = useCallback((partial: Partial<WizardFormData>) => {
    setFormData(prev => ({ ...prev, ...partial }))
  }, [])

  // Navegação — 9 steps (0..8); Revisão é o último (índice 8)
  const nextStep = () => setActive(prev => Math.min(prev + 1, STEP_LABELS.length - 1))
  const prevStep = () => setActive(prev => Math.max(prev - 1, 0))

  // Validação simples por step
  const canAdvance = (): boolean => {
    switch (active) {
      case 0: return !!(formData.clienteId || formData.clienteNome.trim())
      case 1: {
        // Produto = Tipo + Medidas + Papel (fundidos). Exige os três.
        if (!formData.tipoEmbalagemId) return false
        const params = (formData.tipoEmbalagem?.parametros as any[]) || []
        const medidasOk = params.filter((p: any) => p.obrigatorio).every((p: any) => formData.medidas[p.nome] > 0)
        const papelOk = isEditing || papelPreenchido(formData)
        return medidasOk && papelOk
      }
      case 2: return formData.cores.length > 0
      case 3: return true // Dados Técnicos é opcional
      case 4: return true // Acabamentos
      case 5: return true // Diversos é opcional
      case 6: return formData.quantidade > 0
      default: return true
    }
  }

  // Salvar orçamento
  const salvar = async (enviar: boolean) => {
    setSaving(true)
    try {
      const acabamentosAtivos = formData.acabamentos
        .filter(a => a.ativo)
        .map(a => ({ tipo: a.tipo, custoHora: a.custoHora, velocidade: a.velocidade, custoMaterialM2: a.custoMaterialM2 }))

      const payload = {
        // Linha de Produto (1ª escolha do fluxo). Aditivo — orçamento pode
        // seguir sem linha (R2.9). Envia null quando não selecionada.
        linhaProdutoId: formData.linhaProdutoId || undefined,
        clienteId: formData.clienteId || undefined,
        clienteNome: formData.clienteNome || undefined,
        vendedorId: formData.vendedorId || undefined,
        tipoEmbalagemId: formData.tipoEmbalagemId,
        medidas: formData.medidas,
        suporteId: formData.suporteId || undefined,
        papelId: formData.papelId || undefined,
        papelDescricao: formData.papelDescricao || undefined,
        gramatura: formData.gramatura,
        cores: formData.cores.map(c => ({
          nome: c.nome,
          tipo: c.tipo,
          coberturaPercent: c.coberturaPercent,
          precoKg: c.precoKg,
          rendimentoM2Kg: c.rendimentoM2Kg,
        })),
        acabamentos: acabamentosAtivos,
        acabamentosRicos: formData.acabamentosRicos?.length ? formData.acabamentosRicos : undefined,
        // R6 — materiais de acabamento a computar no custo. Só envia os
        // efetivamente marcados (computarCusto=true); lista vazia → omite.
        materiaisAcabamento: (() => {
          const itens = (formData.materiaisAcabamento ?? [])
            .filter((m) => m.computarCusto)
            .map((m) => ({
              materialAcabamentoId: m.materialAcabamentoId,
              nome: m.nome,
              computarCusto: true,
              valorUnitario: m.valorUnitario ?? 0,
              quantidade: m.quantidade ?? 1,
            }))
          return itens.length ? itens : undefined
        })(),
        quantidade: formData.quantidade,
        tabelaMargemId: formData.tabelaMargemId || undefined,
        precoKg: formData.precoKg,
        produtoId: formData.produtoId || undefined,
        maquinaId: formData.maquinaId || undefined,
        aproveitamentoManual: formData.aproveitamentoManual || undefined,
        modeloFacaId: formData.modeloFacaId || undefined,
        // Fase 4 — matriz de impressão (entra no MD como custo fixo)
        matriz: (formData.matrizQuantidade ?? 0) > 0
          ? { quantidade: formData.matrizQuantidade as number, precoUnitario: formData.matrizPrecoUnitario ?? 0 }
          : undefined,
        // Fase 4 — tinta cobertura (default) vs consumo direto
        tinta: formData.tintaModo === 'CONSUMO_DIRETO'
          ? { modo: 'CONSUMO_DIRETO' as const, consumoKg: formData.tintaConsumoKg ?? 0, precoKg: formData.tintaPrecoKg ?? 0 }
          : { modo: 'COBERTURA' as const },
        // Fase 4 — itens complementares (normaliza quantidade/valor p/ os mínimos
        // do backend; item "fixo" não escala com a tiragem → quantidade=1).
        itensDiversos: (() => {
          const itens = (formData.itensDiversos ?? [])
            .filter((i) => i.descricao?.trim())
            .map((i) => ({
              descricao: i.descricao.trim(),
              quantidade: i.fixo ? 1 : (i.quantidade && i.quantidade >= 0.001 ? i.quantidade : 1),
              valor: i.valor && i.valor >= 0.01 ? i.valor : 0.01,
              fixo: !!i.fixo,
            }))
          return itens.length ? itens : undefined
        })(),
        itensFornecidos: (() => {
          const itens = (formData.itensFornecidos ?? [])
            .filter((i) => i.descricao?.trim())
            .map((i) => ({ descricao: i.descricao.trim(), quantidade: i.quantidade && i.quantidade >= 0.001 ? i.quantidade : 1 }))
          return itens.length ? itens : undefined
        })(),
        camposLivres: (() => {
          const campos = (formData.camposLivres ?? []).filter((c) => c.rotulo?.trim())
          return campos.length ? campos : undefined
        })(),
        // Task 4 — Dados Técnicos (paridade / geometria / acondicionamento).
        // Envia apenas os campos preenchidos (strings não-vazias, números
        // informados); acondicionamento só quando houver ao menos 1 item.
        ...montarPayloadDadosTecnicos(formData),
      }

      const { data } = isEditing
        ? await api.put(`/orcamento-grafico/${editId}`, payload)
        : await api.post('/orcamento-grafico', payload)
      const orcamentoId = data.id

      if (enviar) {
        await api.post(`/orcamento-grafico/${orcamentoId}/enviar`)
        notifications.show({ title: 'Proposta enviada', message: 'Proposta enviada com sucesso!', color: 'green' })
      } else {
        notifications.show({ title: 'Salvo', message: 'Orçamento salvo como rascunho.', color: 'blue' })
      }

      router.push(`/orcamento-grafico/${orcamentoId}`)
    } catch (err: any) {
      notifications.show({
        title: 'Erro',
        message: err?.response?.data?.message || 'Erro ao salvar orçamento.',
        color: 'red',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Container size="lg" py="md">
      <Stack gap="lg">
        <Title order={2}>{isEditing ? 'Editar Orçamento Gráfico' : 'Novo Orçamento Gráfico'}</Title>

        <Paper shadow="xs" p="md" pos="relative">
          <LoadingOverlay visible={saving || loadingEdit} />

          <Stepper active={active} onStepClick={setActive} size="sm" mb="xl">
            {STEP_LABELS.map((label, i) => (
              <Stepper.Step key={i} label={label} />
            ))}
          </Stepper>

          {active === 0 && <StepCliente formData={formData} updateForm={updateForm} mostrarRepeticaoProduto={false} />}
          {active === 1 && (
            // Step "Produto" — Tipo + Medidas + Papel numa única tela.
            <Stack gap="xl">
              <StepTipo formData={formData} updateForm={updateForm} mostrarLinhaProduto />
              <Divider label="Medidas" labelPosition="center" />
              <StepMedidas formData={formData} updateForm={updateForm} />
              <Divider label="Papel / Cartão" labelPosition="center" />
              <StepPapel formData={formData} updateForm={updateForm} />
            </Stack>
          )}
          {active === 2 && <StepCores formData={formData} updateForm={updateForm} />}
          {active === 3 && <StepDadosTecnicos formData={formData} updateForm={updateForm} />}
          {active === 4 && <StepAcabamentos formData={formData} updateForm={updateForm} />}
          {active === 5 && <StepItensDiversos formData={formData} updateForm={updateForm} />}
          {active === 6 && <StepRevisao formData={formData} updateForm={updateForm} />}
        </Paper>

        {/* Navigation */}
        <Group justify="space-between">
          <Button
            variant="default"
            leftSection={<IconArrowLeft size={16} />}
            onClick={prevStep}
            disabled={active === 0}
          >
            Anterior
          </Button>

          <Group>
            {active === STEP_LABELS.length - 1 ? (
              <>
                <Button
                  variant="outline"
                  leftSection={<IconDeviceFloppy size={16} />}
                  onClick={() => salvar(false)}
                  loading={saving}
                >
                  Salvar Rascunho
                </Button>
                <Button
                  leftSection={<IconSend size={16} />}
                  onClick={() => salvar(true)}
                  loading={saving}
                >
                  Enviar Proposta
                </Button>
              </>
            ) : (
              <Button
                rightSection={<IconArrowRight size={16} />}
                onClick={nextStep}
                disabled={!canAdvance()}
              >
                Próximo
              </Button>
            )}
          </Group>
        </Group>
      </Stack>
    </Container>
  )
}
