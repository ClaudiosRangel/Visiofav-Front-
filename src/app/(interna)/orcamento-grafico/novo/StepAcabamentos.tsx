'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  Stack, Text, Checkbox, Paper, NumberInput, SimpleGrid, Group, Collapse, Badge,
  Loader, Center, TextInput, Alert, Button, Select, ActionIcon, Tooltip, Box, SegmentedControl, Anchor, ScrollArea,
} from '@mantine/core'
import { IconSettings, IconAlertCircle, IconTrash, IconPlus, IconSearch } from '@tabler/icons-react'
import { api } from '@/lib/api'
import type { WizardFormData, AcabamentoRicoSelecionado, MaterialAcabamentoItem } from './page'
// Fase 2 (catálogo no editor): só o EditorItem passa `catalogo`/`selecao`; o wizard /novo não.
import type { CatalogoDoItem } from '../[id]/editor/catalogo/catalogo.types'
import type { ControleSelecao } from '../[id]/editor/catalogo/useSelecaoMaterial'
import SeletorMaterialAtividade from '../[id]/editor/catalogo/SeletorMaterialAtividade'
import {
  chaveSelecao,
  filtrarOrdenarAtividades,
  idsPreMarcados,
  materialPadraoDaAtividade,
  paramsPadraoMaterial,
  preMarcarAtividades,
  tipoParamDoMaterial,
  unirAtividades,
} from '../[id]/editor/catalogo/catalogo-puro'

interface Props {
  formData: WizardFormData
  updateForm: (partial: Partial<WizardFormData>) => void
  /**
   * Catálogo do Produto Gráfico do item (Fase 2). Ausente/null = comportamento
   * atual idêntico (nenhum código novo executa). O wizard /novo não passa a prop.
   */
  catalogo?: CatalogoDoItem | null
  /** Controle da seleção de material por atividade (só junto com `catalogo`). */
  selecao?: ControleSelecao
  /**
   * Qual(is) bloco(s) de JSX exibir. Puramente de APRESENTAÇÃO — todos os
   * estados/efeitos/handlers (toggle/patch/toggleMaterial/patchMaterial/
   * hidratação) continuam vivos no componente, independente do valor. Só
   * condiciona QUAL bloco é renderizado.
   *   - 'acabamentos' → só a lista de acabamentos (sem materiais).
   *   - 'materiais'   → só "Materiais de acabamento (computar no custo)".
   *   - 'ambos' (default/ausente) → comportamento ATUAL idêntico (os dois
   *     blocos empilhados; não-regressão do fluxo /novo).
   */
  mostrar?: 'acabamentos' | 'materiais' | 'ambos'
  /**
   * Lista de acabamentos já carregada pelo pai. Quando informada (mesmo vazia), a
   * carga própria do componente é ignorada. Ausente = comportamento atual idêntico.
   */
  acabamentosExternos?: ReadonlyArray<AcabamentoCadastro> | null
  /** Aviso de falha ao carregar a lista; exibe "A lista de acabamentos pode estar incompleta.". */
  avisoLista?: string | null
  /** Ação do botão "Tentar novamente" do aviso (o botão só aparece se informada). */
  onTentarNovamente?: () => void
  /** Lista simples de marcar (tela do item): sem colunas de custo, sem filtro de natureza e sem o grupo Acondicionamento. */
  compacto?: boolean
}

export interface AcabamentoCadastro {
  id: string
  codigo: string
  nome: string
  naturezaCusto: 'HORA_MAQUINA' | 'MATERIAL_KG' | 'MATERIAL_UN' | 'CUSTO_FIXO'
  precoUnitario: number | null
  custoHora: number | null
  producaoHora: number | null
  quantAcertos: number | null
  tempoPorAcertoMin: number | null
  tempoPrimeiroAcertoMin: number | null
  unidadeBase: string | null
  exigeRestricao: boolean
  // P16 — materiais informativos por atividade (lista de nomes). Só texto.
  materiais?: string[] | null
  // P16 — restrições (nomes) vindas no próprio GET do acabamento.
  restricoes?: Array<{ id: string; nome: string }> | null
}

interface Restricao {
  id: string
  nome: string
}

// R6 — catálogo de materiais de acabamento (computar no custo).
interface MaterialAcabamentoCatalogo {
  id: string
  codigo: string
  nome: string
  valorReferencia: number | null
  ativo: boolean
}

const naturezaBadge: Record<string, { label: string; color: string }> = {
  HORA_MAQUINA: { label: 'Hora-máquina', color: 'orange' },
  MATERIAL_KG: { label: 'Material/kg', color: 'blue' },
  MATERIAL_UN: { label: 'Material/un', color: 'blue' },
  CUSTO_FIXO: { label: 'Custo fixo', color: 'grape' },
}

// Os campos numéricos vêm como STRING do backend (Decimal do Prisma); o schema Zod do
// /calcular espera number — por isso convertemos aqui.
function normalizarAcabamento(a: any): AcabamentoCadastro {
  const num = (v: unknown): number | null => (v == null || v === '' ? null : Number(v))
  return {
    ...a,
    precoUnitario: num(a.precoUnitario),
    custoHora: num(a.custoHora),
    producaoHora: num(a.producaoHora),
    quantAcertos: num(a.quantAcertos),
    tempoPorAcertoMin: num(a.tempoPorAcertoMin),
    tempoPrimeiroAcertoMin: num(a.tempoPrimeiroAcertoMin),
    exigeRestricao: !!a.exigeRestricao,
    // P16 — materiais informativos (lista de nomes) e restrições (nomes).
    materiais: Array.isArray(a.materiais) ? a.materiais : [],
    restricoes: Array.isArray(a.restricoes) ? a.restricoes : [],
  }
}

export default function StepAcabamentos({
  formData, updateForm, mostrar = 'ambos', catalogo = null, selecao,
  acabamentosExternos, avisoLista, onTentarNovamente, compacto = false,
}: Props) {
  const mostrarAcabamentos = mostrar === 'ambos' || mostrar === 'acabamentos'
  // Fase 2 — "Ver lista geral" permite marcar algo fora do catálogo do produto.
  const [listaGeral, setListaGeral] = useState(false)
  const preMarcadoRef = useRef(false)
  const mostrarMateriais = mostrar === 'ambos' || mostrar === 'materiais'
  const temExternos = acabamentosExternos != null
  const [cadastroProprio, setCadastroProprio] = useState<AcabamentoCadastro[]>([])
  const [loadingProprio, setLoadingProprio] = useState(true)
  const [busca, setBusca] = useState('')
  // R6.2 — filtro por CATEGORIA (natureza de custo). Puramente de apresentação:
  // restringe o que entra em `filtrados` em conjunto com a busca de texto; não
  // toca toggle/patch/hidratação/payload nem o cálculo.
  const [filtroNatureza, setFiltroNatureza] = useState<
    'TODOS' | 'HORA_MAQUINA' | 'MATERIAL_KG' | 'MATERIAL_UN' | 'CUSTO_FIXO'
  >('TODOS')
  // Restrições (sub-opções) carregadas sob demanda, por acabamento HORA_MAQUINA.
  const [restricoesPorAcab, setRestricoesPorAcab] = useState<Record<string, Restricao[]>>({})
  // Layout em LINHA (densidade estilo planilha — pedido do usuário): os extras
  // (restrição/material/medida) ficam atrás da engrenagem, abertos por linha.
  const [extrasAbertos, setExtrasAbertos] = useState<Record<string, boolean>>({})
  const toggleExtras = (acabId: string) =>
    setExtrasAbertos((prev) => ({ ...prev, [acabId]: !prev[acabId] }))

  // R6 — catálogo de materiais de acabamento (computar no custo).
  const [materiaisCatalogo, setMateriaisCatalogo] = useState<MaterialAcabamentoCatalogo[]>([])
  const [materiaisLoading, setMateriaisLoading] = useState(true)

  useEffect(() => {
    api.get('/orcamento-grafico/materiais-acabamento', { params: { situacao: 'ativa' } })
      .then(({ data }) => {
        const num = (v: unknown): number | null => (v == null || v === '' ? null : Number(v))
        const items: MaterialAcabamentoCatalogo[] = (data.data || data || []).map((m: any) => ({
          id: m.id,
          codigo: m.codigo,
          nome: m.nome,
          valorReferencia: num(m.valorReferencia),
          ativo: !!m.ativo,
        }))
        setMateriaisCatalogo(items)
      })
      .catch(() => setMateriaisCatalogo([]))
      .finally(() => setMateriaisLoading(false))
  }, [])

  useEffect(() => {
    // Lista externa informada: a carga própria é ignorada.
    if (temExternos) return
    // limit máx do backend é 100 (Zod). 200 fazia o Zod rejeitar (400) e a lista
    // ficava vazia ("Nenhum acabamento cadastrado"). A Wega tem ~67 acabamentos,
    // então 100 cobre tudo numa página.
    api.get('/orcamento-grafico/acabamentos', { params: { page: 1, limit: 100 } })
      .then(({ data }) => {
        // Os campos numéricos vêm como STRING do backend (Decimal do Prisma).
        // O schema Zod do /calcular espera number — por isso convertemos aqui,
        // senão o cálculo falha com "Expected number, received string".
        setCadastroProprio((data.data || data || []).map(normalizarAcabamento))
      })
      .catch(() => setCadastroProprio([]))
      .finally(() => setLoadingProprio(false))
  }, [temExternos]) // eslint-disable-line react-hooks/exhaustive-deps

  // Com `acabamentosExternos`, a lista vem do pai (mesma normalização numérica).
  const externosNormalizados = useMemo(
    () => (acabamentosExternos ? acabamentosExternos.map(normalizarAcabamento) : null),
    [acabamentosExternos],
  )
  const cadastro = externosNormalizados ?? cadastroProprio
  const loading = temExternos ? false : loadingProprio

  const selecionados = formData.acabamentosRicos
  const selById = new Map(selecionados.map((s) => [s.acabamentoId, s]))
  // Fallback por NOME: acabamentos salvos sem `acabamentoId` (ex.: seed/importação
  // que gravou por nome) não casavam com o cadastro e apareciam DESMARCADOS ao
  // editar. Mapeamos também por nome normalizado para marcar o checkbox correto.
  const norm = (s: string) => s.trim().toLowerCase()
  const selByNome = new Map(
    selecionados.filter((s) => !s.acabamentoId && s.nome).map((s) => [norm(s.nome!), s]),
  )

  // Hidrata os acabamentos selecionados a partir do cadastro assim que ele
  // carrega. Faz DUAS coisas:
  //  1. Preenche o `acabamentoId` nos que vieram só por nome (ex.: cálculo puxado
  //     da biblioteca) — para o toggle/patch funcionarem e o payload sair correto.
  //  2. Completa `naturezaCusto` e os VALORES (custo/produção/tempos/preços) com
  //     os defaults do cadastro quando estão ausentes no item salvo — era por isso
  //     que, ao puxar o cálculo, o acabamento aparecia marcado mas VAZIO (só
  //     preenchia ao desmarcar/marcar, que recria o item com os defaults).
  useEffect(() => {
    if (cadastro.length === 0 || selecionados.length === 0) return
    const num = (v: unknown): number | undefined => (v == null || v === '' ? undefined : Number(v))
    let mudou = false
    const hidratados = selecionados.map((s) => {
      // Casa pelo id OU pelo nome (itens migrados podem não ter acabamentoId).
      const ac = cadastro.find((c) => c.id === s.acabamentoId) ||
        (s.nome ? cadastro.find((c) => norm(c.nome) === norm(s.nome!)) : undefined)
      if (!ac) return s

      const natureza = s.naturezaCusto ?? ac.naturezaCusto
      const prox: AcabamentoRicoSelecionado = { ...s, acabamentoId: ac.id, nome: s.nome ?? ac.nome, naturezaCusto: natureza }

      // Completa SÓ os campos ainda indefinidos (não sobrescreve o que o cálculo
      // já trouxe nem o que o usuário já ajustou).
      if (natureza === 'HORA_MAQUINA') {
        if (prox.custoHora == null) prox.custoHora = num(ac.custoHora)
        if (prox.producaoHora == null) prox.producaoHora = num(ac.producaoHora)
        if (prox.quantAcertos == null) prox.quantAcertos = num(ac.quantAcertos)
        if (prox.tempoPorAcertoMin == null) prox.tempoPorAcertoMin = num(ac.tempoPorAcertoMin)
        if (prox.tempoPrimeiroAcertoMin == null) prox.tempoPrimeiroAcertoMin = num(ac.tempoPrimeiroAcertoMin)
        if (prox.unidadeBase == null) prox.unidadeBase = (ac.unidadeBase as 'FOLHA' | 'PRODUTO') ?? 'FOLHA'
      } else if (natureza === 'MATERIAL_KG') {
        if (prox.precoKg == null) prox.precoKg = num(ac.precoUnitario)
      } else if (natureza === 'MATERIAL_UN') {
        if (prox.precoUn == null) prox.precoUn = num(ac.precoUnitario)
      } else if (natureza === 'CUSTO_FIXO') {
        if (prox.valorFixo == null) prox.valorFixo = num(ac.precoUnitario)
      }

      // Detecta se algo mudou (id, natureza ou algum valor completado).
      if (JSON.stringify(prox) !== JSON.stringify(s)) mudou = true
      return prox
    })
    if (mudou) updateForm({ acabamentosRicos: hidratados })
  }, [cadastro]) // eslint-disable-line react-hooks/exhaustive-deps

  // Carrega as restrições (sub-opções) de um acabamento sob demanda. Só busca
  // uma vez por acabamento e só para HORA_MAQUINA (os demais não têm restrição).
  const carregarRestricoes = (ac: AcabamentoCadastro) => {
    if (ac.naturezaCusto !== 'HORA_MAQUINA') return
    if (restricoesPorAcab[ac.id] !== undefined) return
    api.get(`/orcamento-grafico/acabamentos/${ac.id}/restricoes`)
      .then(({ data }) => {
        const lista: Restricao[] = (data.data || data || []).map((r: any) => ({ id: r.id, nome: r.nome }))
        setRestricoesPorAcab((prev) => ({ ...prev, [ac.id]: lista }))
      })
      .catch(() => setRestricoesPorAcab((prev) => ({ ...prev, [ac.id]: [] })))
  }

  // Ao reabrir o step (edição de item) já com acabamentos selecionados, carrega
  // as restrições dos HORA_MAQUINA já marcados para popular os Selects.
  useEffect(() => {
    selecionados.forEach((s) => {
      if (s.naturezaCusto === 'HORA_MAQUINA') {
        const ac = cadastro.find((c) => c.id === s.acabamentoId)
        if (ac) carregarRestricoes(ac)
      }
    })
  }, [cadastro]) // eslint-disable-line react-hooks/exhaustive-deps

  // O cadastro vem com Decimals serializados como STRING (ex.: custoHora "320").
  // O backend (Zod) espera number — converter com `num()` evita o erro
  // "Expected number, received string" no /calcular.
  const novoSelecionado = (ac: AcabamentoCadastro): AcabamentoRicoSelecionado => {
    const num = (v: unknown): number | undefined =>
      v == null || v === '' ? undefined : Number(v)
    return {
      acabamentoId: ac.id,
      nome: ac.nome,
      naturezaCusto: ac.naturezaCusto,
      // defaults a partir do cadastro (modo DERIVADO — tempos vêm do Calcgraf).
      // O usuário pode ajustar; se deixar como veio, o backend usa o cadastro.
      custoHora: num(ac.custoHora),
      producaoHora: num(ac.producaoHora),
      quantAcertos: num(ac.quantAcertos),
      tempoPorAcertoMin: num(ac.tempoPorAcertoMin),
      tempoPrimeiroAcertoMin: num(ac.tempoPrimeiroAcertoMin),
      unidadeBase: (ac.unidadeBase as 'FOLHA' | 'PRODUTO') ?? 'FOLHA',
    }
  }

  // ── Fase 2: atividade do plano fixo no catálogo (materiais permitidos) ──
  const atividadeDoPlano = (acabamentoId: string) =>
    catalogo?.planoFixo?.atividades.find((a) => a.id === acabamentoId) ?? null

  // Ao marcar a atividade, escolhe o material padrão (ou o único permitido).
  const escolherMaterialPadrao = (acabamentoId: string) => {
    if (!selecao) return
    const atividade = atividadeDoPlano(acabamentoId)
    const padrao = materialPadraoDaAtividade(atividade?.materiais)
    if (!padrao) return
    const tipoParam = tipoParamDoMaterial(padrao)
    const params = paramsPadraoMaterial(tipoParam, padrao as { percentualDefaultFrente?: number | string | null })
    void selecao.escolher({
      acabamentoId,
      materialId: padrao.id,
      tipoParam,
      param1: params.param1,
      param2: params.param2,
    })
  }

  const toggle = (ac: AcabamentoCadastro) => {
    const jaSelecionado = selById.has(ac.id) || selByNome.has(norm(ac.nome))
    if (jaSelecionado) {
      // Remove casando por id OU por nome (cobre itens salvos sem acabamentoId).
      updateForm({
        acabamentosRicos: selecionados.filter(
          (s) => s.acabamentoId !== ac.id && norm(s.nome ?? '') !== norm(ac.nome),
        ),
      })
      // Fase 2: desmarcar a atividade remove a escolha de material (DELETE no item salvo).
      if (selecao) void selecao.limpar(ac.id)
    } else {
      carregarRestricoes(ac)
      updateForm({ acabamentosRicos: [...selecionados, novoSelecionado(ac)] })
      escolherMaterialPadrao(ac.id)
    }
  }

  // Fase 2 — pré-marcação das atividades do catálogo: só em item NOVO (sem id salvo,
  // não puxado) e sem nenhuma marcação; roda uma única vez por editor.
  useEffect(() => {
    if (!catalogo || !mostrarAcabamentos || preMarcadoRef.current || cadastro.length === 0) return
    if (formData._itemSalvoId || formData._conferenciaItemId) {
      preMarcadoRef.current = true
      return
    }
    // Aguarda o catálogo do plano fixo quando o produto tem um.
    if (catalogo.planoFixoId && !catalogo.planoFixo) return
    preMarcadoRef.current = true
    const ids = idsPreMarcados(catalogo.planoFixo, catalogo.planoFixo?.defaultProduto)
    const marcar = preMarcarAtividades(formData.acabamentosRicos, ids, cadastro)
    if (marcar.length === 0) return
    marcar.forEach((ac) => carregarRestricoes(ac))
    updateForm({ acabamentosRicos: marcar.map(novoSelecionado) })
    marcar.forEach((ac) => escolherMaterialPadrao(ac.id))
  }, [catalogo, cadastro]) // eslint-disable-line react-hooks/exhaustive-deps

  // Atualiza o acabamento casando por `acabamentoId` OU por NOME — itens vindos
  // de cálculo puxado podem não ter `acabamentoId` (gravados por nome), e antes
  // o patch só casava por id, então digitar nos campos não surtia efeito.
  const patch = (ac: AcabamentoCadastro, campo: keyof AcabamentoRicoSelecionado, valor: any) => {
    updateForm({
      acabamentosRicos: selecionados.map((s) =>
        s.acabamentoId === ac.id || (!s.acabamentoId && norm(s.nome ?? '') === norm(ac.nome))
          ? { ...s, acabamentoId: ac.id, [campo]: valor }
          : s,
      ),
    })
  }

  // R6.2/R6.3 — lista exibida derivada PURAMENTE de apresentação (sem tocar o
  // cálculo). Combina a busca de texto já existente com o filtro de natureza e,
  // por fim, reordena colocando os JÁ SELECIONADOS primeiro — preservando a
  // ordem relativa original dentro de cada grupo (ordenação estável).
  const estaSelecionado = (a: AcabamentoCadastro) =>
    selById.has(a.id) || selByNome.has(norm(a.nome))

  // Fase 2 — com catálogo, a lista vira três grupos na ordem do catálogo:
  // Atividades, Acondicionamento e Fora do catálogo (marcadas que o catálogo não prevê).
  // Catálogo vazio ou "lista geral" ligada: lista atual, sem grupos.
  const grupos = catalogo
    ? filtrarOrdenarAtividades(
        cadastro,
        {
          atividades: unirAtividades(catalogo.planoFixo?.atividades ?? [], catalogo.produto.atividades),
          acondicionamento: catalogo.produto.acondicionamento,
        },
        selecionados.map((s) => s.acabamentoId).filter((id): id is string => !!id),
      )
    : null
  const usarCatalogo = !!grupos && !listaGeral && grupos.planoProduto.length + grupos.acondicionamento.length > 0
  const GRUPOS_ROTULO = ['Atividades', 'Acondicionamento', 'Fora do catálogo do produto'] as const
  const grupoPorId = new Map<string, number>()
  if (usarCatalogo && grupos) {
    grupos.planoProduto.forEach((a) => grupoPorId.set(a.id, 0))
    grupos.acondicionamento.forEach((a) => grupoPorId.set(a.id, 1))
    grupos.foraDoCatalogo.forEach((a) => grupoPorId.set(a.id, 2))
  }
  const baseLista = usarCatalogo && grupos
    ? [...grupos.planoProduto, ...(compacto ? [] : grupos.acondicionamento), ...grupos.foraDoCatalogo]
    : cadastro

  const porBusca = busca.trim()
    ? baseLista.filter((a) => `${a.codigo} ${a.nome}`.toLowerCase().includes(busca.toLowerCase()))
    : baseLista
  const porNatureza =
    filtroNatureza === 'TODOS'
      ? porBusca
      : porBusca.filter((a) => a.naturezaCusto === filtroNatureza)
  const filtrados = porNatureza
    .map((a, i) => ({ a, i }))
    .sort((x, y) => {
      // Sem catálogo todos ficam no grupo 0 (ordenação idêntica à atual).
      const gx = grupoPorId.get(x.a.id) ?? 0
      const gy = grupoPorId.get(y.a.id) ?? 0
      if (gx !== gy) return gx - gy
      const sx = estaSelecionado(x.a) ? 0 : 1
      const sy = estaSelecionado(y.a) ? 0 : 1
      // Selecionados primeiro; empate mantém a ordem original (índice).
      return sx - sy || x.i - y.i
    })
    .map((e) => e.a)

  // Restrições do catálogo: quando o catálogo as define para a atividade, a lista
  // carregada do cadastro é limitada a elas (cai na lista completa se nenhuma casar).
  const restricoesVisiveis = (ac: AcabamentoCadastro): Restricao[] => {
    const todas = restricoesPorAcab[ac.id] ?? []
    if (!usarCatalogo) return todas
    const permitidas = new Set((atividadeDoPlano(ac.id)?.restricoes ?? []).map((r) => r.id))
    if (permitidas.size === 0) return todas
    const filtradas = todas.filter((r) => permitidas.has(r.id))
    return filtradas.length > 0 ? filtradas : todas
  }

  const totalSelecionados = selecionados.length

  // ──────────────────────────────────────────────────────────────────────────
  // R6 — Materiais de acabamento (computar no custo)
  // ──────────────────────────────────────────────────────────────────────────
  // Fase 2: as linhas de seleção (origem 'SELECAO') são geridas pela seleção de
  // material por atividade; a lista manual abaixo só enxerga e altera as manuais.
  // Sem linhas SELECAO (wizard /novo, item sem produto) nada muda.
  const todasLinhas = formData.materiaisAcabamento ?? []
  const linhasSelecao = todasLinhas.filter((m) => m.origem === 'SELECAO')
  const materiais = todasLinhas.filter((m) => m.origem !== 'SELECAO')
  const matById = new Map(
    materiais.filter((m) => m.materialAcabamentoId).map((m) => [m.materialAcabamentoId!, m]),
  )
  const salvarManuais = (manuais: MaterialAcabamentoItem[]) =>
    updateForm({ materiaisAcabamento: linhasSelecao.length ? [...manuais, ...linhasSelecao] : manuais })

  // Marca/desmarca um material do catálogo. Ao marcar, cria a linha com valor
  // default = valorReferencia do catálogo e quantidade 1.
  const toggleMaterial = (mat: MaterialAcabamentoCatalogo) => {
    const existente = matById.get(mat.id)
    if (existente) {
      salvarManuais(materiais.filter((m) => m.materialAcabamentoId !== mat.id))
    } else {
      const novo: MaterialAcabamentoItem = {
        materialAcabamentoId: mat.id,
        nome: mat.nome,
        computarCusto: true,
        valorUnitario: mat.valorReferencia ?? 0,
        quantidade: 1,
      }
      salvarManuais([...materiais, novo])
    }
  }

  // Atualiza um campo (valorUnitario/quantidade) do material marcado.
  const patchMaterial = (
    matId: string,
    campo: 'valorUnitario' | 'quantidade',
    valor: number | undefined,
  ) => {
    salvarManuais(
      materiais.map((m) =>
        m.materialAcabamentoId === matId ? { ...m, [campo]: valor ?? null } : m,
      ),
    )
  }

  const subtotalMaterial = (m: MaterialAcabamentoItem) =>
    (Number(m.valorUnitario) || 0) * (Number(m.quantidade) || 0)

  if (loading) return <Center py="xl"><Loader /></Center>

  return (
    <Stack gap="md">
      {mostrarAcabamentos && (
        <>
      <Text fw={600} size="lg">Acabamentos</Text>
      <Text size="sm" c="dimmed">
        Selecione os acabamentos do orçamento e informe os consumos/tempos. A lista vem do cadastro de Acabamentos.
      </Text>

      {avisoLista && (
        <Alert icon={<IconAlertCircle size={16} />} color="yellow" title="A lista de acabamentos pode estar incompleta.">
          <Group gap="sm" justify="space-between" wrap="nowrap">
            <Text size="sm">{avisoLista}</Text>
            {onTentarNovamente && (
              <Button size="xs" variant="light" onClick={onTentarNovamente}>Tentar novamente</Button>
            )}
          </Group>
        </Alert>
      )}

      {cadastro.length === 0 && (
        <Alert icon={<IconAlertCircle size={16} />} color="yellow">
          Nenhum acabamento cadastrado. Cadastre em Orçamento Gráfico → Cadastros → Acabamentos.
          Você pode seguir sem acabamentos.
        </Alert>
      )}

      {cadastro.length > 0 && (
        <Stack gap="xs">
          <Group gap="xs" align="center" wrap="wrap">
            <TextInput
              leftSection={compacto ? <IconSearch size={14} /> : undefined}
              placeholder={compacto ? 'Filtrar atividades de acabamento...' : 'Buscar acabamento...'}
              value={busca}
              onChange={(e) => setBusca(e.currentTarget.value)}
              style={{ flex: 1, minWidth: 220 }}
            />
            {!compacto && totalSelecionados > 0 && (
              <Badge size="sm" variant="light" color="blue">
                {totalSelecionados} selecionado{totalSelecionados > 1 ? 's' : ''}
              </Badge>
            )}
          </Group>
          {/* R6.2 — filtro por categoria (natureza de custo). Usa os labels do
              naturezaBadge quando possível. */}
          {!compacto && (
          <SegmentedControl
            size="xs"
            value={filtroNatureza}
            onChange={(v) => setFiltroNatureza(v as typeof filtroNatureza)}
            data={[
              { value: 'TODOS', label: 'Todos' },
              { value: 'HORA_MAQUINA', label: naturezaBadge.HORA_MAQUINA.label },
              { value: 'MATERIAL_KG', label: naturezaBadge.MATERIAL_KG.label },
              { value: 'MATERIAL_UN', label: naturezaBadge.MATERIAL_UN.label },
              { value: 'CUSTO_FIXO', label: naturezaBadge.CUSTO_FIXO.label },
            ]}
          />
          )}
          {catalogo && grupos && (grupos.planoProduto.length + grupos.acondicionamento.length > 0) && (
            <Group gap={6}>
              <Text size="xs" c="dimmed">
                {listaGeral
                  ? 'Exibindo todos os acabamentos cadastrados.'
                  : 'Exibindo as atividades do produto escolhido, na ordem do roteiro.'}
              </Text>
              <Anchor size="xs" component="button" type="button" onClick={() => setListaGeral((v) => !v)}>
                {listaGeral ? 'Voltar ao catálogo do produto' : 'Ver lista geral'}
              </Anchor>
            </Group>
          )}
          {catalogo && grupos && (grupos.planoProduto.length + grupos.acondicionamento.length === 0) && (
            <Text size="xs" c="dimmed">
              Nenhuma atividade cadastrada para este produto; exibindo a lista geral de acabamentos.
            </Text>
          )}
        </Stack>
      )}

      {/* Cabeçalho de colunas (densidade tipo planilha) — só na largura md+. */}
      {!compacto && filtrados.length > 0 && (
        <Group gap="xs" px="xs" wrap="nowrap" visibleFrom="md" c="dimmed" style={{ fontSize: 11, fontWeight: 700 }}>
          <Box style={{ flex: 1, minWidth: 220 }}>Acabamento / Processo</Box>
          <Box w={110} ta="right">Custo/h</Box>
          <Box w={110} ta="right">Produção (un/h)</Box>
          <Box w={90} ta="right">Qtd. acertos</Box>
          <Box w={110} ta="right">Tempo/acerto</Box>
          <Box w={100} ta="right">1º acerto</Box>
          <Box w={32} />
        </Group>
      )}

      {compacto && filtrados.length > 0 && (
        <Text size="xs" fw={700} c="dimmed" tt="uppercase" px={4}>Atividades</Text>
      )}
      <ScrollArea.Autosize mah={compacto ? 260 : undefined} type="auto"
        style={compacto ? { border: '1px solid var(--mantine-color-default-border)', borderRadius: 'var(--mantine-radius-md)' } : undefined}>
      <Stack gap={compacto ? 0 : 4}>
        {filtrados.map((ac, indice) => {
          const sel = selById.get(ac.id) ?? selByNome.get(norm(ac.nome))
          const ativo = !!sel
          const nb = naturezaBadge[ac.naturezaCusto]
          // Fase 2: atividade do plano com materiais permitidos (seleção de material).
          const atividadeCat = usarCatalogo && selecao ? atividadeDoPlano(ac.id) : null
          const comMateriais = (atividadeCat?.materiais?.length ?? 0) > 0
          const restricoesLista = restricoesVisiveis(ac)
          const grupoAtual = grupoPorId.get(ac.id)
          const cabecalhoGrupo =
            usarCatalogo && grupoAtual !== undefined &&
            (indice === 0 || grupoPorId.get(filtrados[indice - 1].id) !== grupoAtual)
              ? GRUPOS_ROTULO[grupoAtual]
              : null
          const temExtras =
            restricoesLista.length > 0 ||
            (ac.restricoes?.length ?? 0) > 0 ||
            (ac.materiais?.length ?? 0) > 0 ||
            comMateriais ||
            ac.exigeRestricao
          const extrasAberto = !!extrasAbertos[ac.id]
          // Campos numéricos sempre visíveis; desabilitados quando não selecionado
          // (cinza), habilitam ao marcar — pedido do usuário (sempre aberto).
          const dis = !ativo
          // Props comuns dos inputs numéricos da LINHA (compactos, sem label).
          const campo = (
            key: 'custoHora' | 'producaoHora' | 'quantAcertos' | 'tempoPorAcertoMin' | 'tempoPrimeiroAcertoMin',
            width: number,
            opts?: { prefix?: string; decimalScale?: number },
          ) => (
            <NumberInput
              w={width}
              size="xs"
              min={0}
              hideControls
              disabled={dis}
              prefix={opts?.prefix}
              decimalScale={opts?.decimalScale}
              value={sel?.[key] ?? ''}
              onChange={(v) => patch(ac, key, typeof v === 'number' ? v : undefined)}
              styles={{ input: { textAlign: 'right' } }}
            />
          )

          return (
            <Fragment key={ac.id}>
            {cabecalhoGrupo && !(compacto && grupoAtual === 0) && (
              <Text size="xs" fw={700} c="dimmed" tt="uppercase" mt={indice === 0 ? 0 : 'xs'}>
                {cabecalhoGrupo}
              </Text>
            )}
            <Paper
              px={compacto ? 'sm' : 'xs'}
              py={compacto ? 8 : 6}
              withBorder={!compacto}
              radius={compacto ? 0 : undefined}
              bg={ativo ? (compacto ? 'var(--mantine-primary-color-light)' : 'var(--mantine-color-default-hover)') : undefined}
              style={compacto && indice > 0 ? { borderTop: '1px solid var(--mantine-color-default-border)' } : undefined}
            >
              {/* LINHA principal — tudo numa linha só (pedido do usuário). */}
              <Group gap="xs" wrap="nowrap" align="center">
                <Box style={{ flex: 1, minWidth: 220 }}>
                  <Checkbox
                    checked={ativo}
                    onChange={() => toggle(ac)}
                    label={
                      <Group gap={6} wrap="nowrap">
                        <Text size="sm" fw={500} lineClamp={1}>{ac.nome}</Text>
                        {!compacto && <Badge size="xs" variant="light" color={nb?.color}>{nb?.label}</Badge>}
                      </Group>
                    }
                  />
                </Box>
                {compacto && (
                  <Badge size="xs" variant="light" color={ativo ? undefined : 'gray'} radius="sm" tt="none">{nb?.label}</Badge>
                )}

                {/* HORA_MÁQUINA: os 5 campos clássicos na linha. */}
                {!compacto && ac.naturezaCusto === 'HORA_MAQUINA' && (
                  <>
                    {campo('custoHora', 110, { prefix: 'R$ ', decimalScale: 2 })}
                    {campo('producaoHora', 110, { decimalScale: 2 })}
                    {campo('quantAcertos', 90)}
                    {campo('tempoPorAcertoMin', 110, { decimalScale: 2 })}
                    {campo('tempoPrimeiroAcertoMin', 100, { decimalScale: 2 })}
                  </>
                )}

                {/* MATERIAL/kg: Consumo + Preço ocupam 2 das colunas numéricas. */}
                {!compacto && ac.naturezaCusto === 'MATERIAL_KG' && (
                  <>
                    <NumberInput w={110} size="xs" min={0} decimalScale={3} hideControls disabled={dis}
                      placeholder="Consumo kg" value={sel?.variavelKg ?? ''} styles={{ input: { textAlign: 'right' } }}
                      onChange={(v) => patch(ac, 'variavelKg', typeof v === 'number' ? v : undefined)} />
                    <NumberInput w={110} size="xs" min={0} decimalScale={4} hideControls disabled={dis} prefix="R$ "
                      placeholder="Preço/kg" value={sel?.precoKg ?? ''} styles={{ input: { textAlign: 'right' } }}
                      onChange={(v) => patch(ac, 'precoKg', typeof v === 'number' ? v : undefined)} />
                    <Box w={90} /><Box w={110} /><Box w={100} />
                  </>
                )}
                {!compacto && ac.naturezaCusto === 'MATERIAL_UN' && (
                  <>
                    <NumberInput w={110} size="xs" min={0} decimalScale={2} hideControls disabled={dis}
                      placeholder="Consumo un" value={sel?.variavelUn ?? ''} styles={{ input: { textAlign: 'right' } }}
                      onChange={(v) => patch(ac, 'variavelUn', typeof v === 'number' ? v : undefined)} />
                    <NumberInput w={110} size="xs" min={0} decimalScale={4} hideControls disabled={dis} prefix="R$ "
                      placeholder="Preço/un" value={sel?.precoUn ?? ''} styles={{ input: { textAlign: 'right' } }}
                      onChange={(v) => patch(ac, 'precoUn', typeof v === 'number' ? v : undefined)} />
                    <Box w={90} /><Box w={110} /><Box w={100} />
                  </>
                )}
                {!compacto && ac.naturezaCusto === 'CUSTO_FIXO' && (
                  <>
                    <NumberInput w={110} size="xs" min={0} decimalScale={2} hideControls disabled={dis} prefix="R$ "
                      placeholder="Valor fixo" value={sel?.valorFixo ?? ''} styles={{ input: { textAlign: 'right' } }}
                      onChange={(v) => patch(ac, 'valorFixo', typeof v === 'number' ? v : undefined)} />
                    <Box w={110} /><Box w={90} /><Box w={110} /><Box w={100} />
                  </>
                )}

                {/* Engrenagem — abre os extras (restrição/material/medida). Só
                    aparece quando a atividade tem extras; senão, espaço vazio
                    para manter o alinhamento das colunas. */}
                <Box w={compacto ? 28 : 32} ta="center">
                  {temExtras ? (
                    <Tooltip label="Restrição / material / medida" withinPortal>
                      <ActionIcon variant="subtle" color="gray" onClick={() => toggleExtras(ac.id)} aria-label="Mais opções">
                        <IconSettings size={16} />
                      </ActionIcon>
                    </Tooltip>
                  ) : null}
                </Box>
              </Group>

              {/* EXTRAS (restrição efetiva + descritivos informativos). Só quando
                  a engrenagem é aberta. Mantém TODO o comportamento anterior. */}
              {temExtras && (
                <Collapse in={extrasAberto}>
                  <Box mt={8} pt={8} style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
                    <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
                      {/* Restrição EFETIVA (ajusta o cálculo) — só HORA_MÁQUINA. */}
                      {ac.naturezaCusto === 'HORA_MAQUINA' && restricoesLista.length > 0 && (
                        <Select
                          label="Restrição (sub-opção)"
                          description="Ajusta o acerto/operação"
                          placeholder="Selecione..."
                          size="xs"
                          clearable
                          disabled={dis}
                          data={restricoesLista.map((r) => ({ value: r.id, label: r.nome }))}
                          value={sel?.restricaoAcabamentoId ?? null}
                          onChange={(v) => patch(ac, 'restricaoAcabamentoId', v || undefined)}
                        />
                      )}
                      {/* Restrição/Material INFORMATIVOS (só descrição). */}
                      {(ac.restricoes?.length ?? 0) > 0 && (
                        <Select
                          label="Restrição (descrição)"
                          placeholder="Selecione..."
                          size="xs"
                          clearable
                          disabled={dis}
                          data={(ac.restricoes || []).map((r) => ({ value: r.nome, label: r.nome }))}
                          value={sel?.restricaoNome ?? null}
                          onChange={(v) => patch(ac, 'restricaoNome', v || undefined)}
                        />
                      )}
                      {(ac.materiais?.length ?? 0) > 0 && (
                        <Select
                          label="Material (descrição)"
                          placeholder="Selecione..."
                          size="xs"
                          clearable
                          disabled={dis}
                          data={(ac.materiais || []).map((m) => ({ value: m, label: m }))}
                          value={sel?.materialNome ?? null}
                          onChange={(v) => patch(ac, 'materialNome', v || undefined)}
                        />
                      )}
                      <NumberInput
                        label="Medida (mm)"
                        placeholder="Opcional"
                        size="xs"
                        min={0}
                        decimalScale={2}
                        disabled={dis}
                        value={sel?.medidaMm ?? ''}
                        onChange={(v) => patch(ac, 'medidaMm', typeof v === 'number' ? v : undefined)}
                      />
                      {/* Fase 2: material permitido da atividade (catálogo do produto). */}
                      {comMateriais && selecao && atividadeCat && (
                        <SeletorMaterialAtividade
                          atividade={atividadeCat}
                          selecao={selecao.selecoes.find((s) => s.acabamentoId === ac.id && !s.planoId)}
                          pendente={selecao.pendentes.find((p) => p.acabamentoId === ac.id && !p.planoId)}
                          erro={selecao.erros[chaveSelecao(ac.id)] ?? null}
                          itemPuxado={selecao.itemPuxado}
                          ocupado={!!selecao.ocupados[chaveSelecao(ac.id)]}
                          disabled={dis}
                          onEscolher={(escolha) => void selecao.escolher({ ...escolha, acabamentoId: ac.id })}
                          onLimpar={() => void selecao.limpar(ac.id)}
                        />
                      )}
                    </SimpleGrid>

                    {sel && ac.exigeRestricao && !sel.restricaoAcabamentoId && (
                      <Alert icon={<IconAlertCircle size={16} />} color="red" mt="xs" p="xs">
                        <Text size="xs" fw={500}>Restrição obrigatória não escolhida</Text>
                        <Text size="xs">Este acabamento exige a escolha de uma sub-opção (restrição).</Text>
                      </Alert>
                    )}
                  </Box>
                </Collapse>
              )}
            </Paper>
            </Fragment>
          )
        })}
      </Stack>
      </ScrollArea.Autosize>
        </>
      )}

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* R6 — Materiais de acabamento (computar no custo). Soma ao Material  */}
      {/* Direto os itens marcados (valorUnitario × quantidade) no backend.   */}
      {/* ───────────────────────────────────────────────────────────────── */}
      {mostrarMateriais && (
      <Stack gap="xs" mt="md">
        <div>
          <Text fw={600} size="lg">Materiais de acabamento (computar no custo)</Text>
          <Text size="sm" c="dimmed">
            Marque os materiais que devem ser somados ao Material Direto do item. O valor
            computado é valor unitário × quantidade.
          </Text>
        </div>

        {materiaisLoading ? (
          <Center py="md"><Loader size="sm" /></Center>
        ) : materiaisCatalogo.length === 0 ? (
          <MiniEditorMateriais
            materiais={materiais}
            updateForm={(parcial) =>
              salvarManuais(parcial.materiaisAcabamento ?? materiais)
            }
          />
        ) : (
          <Stack gap={4}>
            {materiaisCatalogo.map((mat) => {
              const sel = matById.get(mat.id)
              const marcado = !!sel
              return (
                <Paper
                  key={mat.id}
                  px="xs"
                  py={6}
                  withBorder
                  bg={marcado ? 'var(--mantine-color-default-hover)' : undefined}
                >
                  <Group gap="xs" wrap="nowrap" align="center">
                    <Box style={{ flex: 1, minWidth: 220 }}>
                      <Checkbox
                        checked={marcado}
                        onChange={() => toggleMaterial(mat)}
                        label={
                          <Group gap={6} wrap="nowrap">
                            <Text size="sm" fw={500} lineClamp={1}>{mat.nome}</Text>
                            {mat.valorReferencia != null && (
                              <Badge size="xs" variant="light" color="teal">
                                ref. R$ {Number(mat.valorReferencia).toFixed(2)}
                              </Badge>
                            )}
                          </Group>
                        }
                      />
                    </Box>
                    <NumberInput
                      w={130}
                      size="xs"
                      min={0}
                      max={9999999.99}
                      decimalScale={2}
                      hideControls
                      disabled={!marcado}
                      prefix="R$ "
                      placeholder="Valor unit."
                      value={sel?.valorUnitario ?? ''}
                      onChange={(v) => patchMaterial(mat.id, 'valorUnitario', typeof v === 'number' ? v : undefined)}
                      styles={{ input: { textAlign: 'right' } }}
                    />
                    <NumberInput
                      w={100}
                      size="xs"
                      min={0}
                      decimalScale={2}
                      hideControls
                      disabled={!marcado}
                      placeholder="Qtd."
                      value={sel?.quantidade ?? ''}
                      onChange={(v) => patchMaterial(mat.id, 'quantidade', typeof v === 'number' ? v : undefined)}
                      styles={{ input: { textAlign: 'right' } }}
                    />
                    <Box w={120} ta="right">
                      {marcado && (
                        <Text size="sm" fw={600}>
                          R$ {subtotalMaterial(sel!).toFixed(2)}
                        </Text>
                      )}
                    </Box>
                  </Group>
                </Paper>
              )
            })}
          </Stack>
        )}
      </Stack>
      )}
    </Stack>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// R6 — Mini-editor de linhas (fallback quando o catálogo está vazio). Permite
// adicionar/remover materiais manualmente (nome + computar + valor + qtd).
// ────────────────────────────────────────────────────────────────────────────
function MiniEditorMateriais({
  materiais,
  updateForm,
}: {
  materiais: MaterialAcabamentoItem[]
  updateForm: (partial: Partial<WizardFormData>) => void
}) {
  const setLinhas = (linhas: MaterialAcabamentoItem[]) => updateForm({ materiaisAcabamento: linhas })

  const adicionar = () =>
    setLinhas([...materiais, { nome: '', computarCusto: true, valorUnitario: 0, quantidade: 1 }])

  const remover = (idx: number) => setLinhas(materiais.filter((_, i) => i !== idx))

  const patch = (idx: number, partial: Partial<MaterialAcabamentoItem>) =>
    setLinhas(materiais.map((m, i) => (i === idx ? { ...m, ...partial } : m)))

  return (
    <Stack gap={4}>
      <Alert icon={<IconAlertCircle size={16} />} color="blue" p="xs">
        <Text size="xs">
          Nenhum material de acabamento cadastrado. Informe as linhas manualmente abaixo,
          ou cadastre em Orçamento Gráfico → Cadastros → Materiais de Acabamento.
        </Text>
      </Alert>

      {materiais.map((m, idx) => (
        <Paper key={idx} px="xs" py={6} withBorder>
          <Group gap="xs" wrap="nowrap" align="center">
            <Checkbox
              checked={m.computarCusto}
              onChange={(e) => patch(idx, { computarCusto: e.currentTarget.checked })}
              aria-label="Computar no custo"
            />
            <TextInput
              size="xs"
              style={{ flex: 1, minWidth: 180 }}
              placeholder="Nome do material"
              value={m.nome ?? ''}
              onChange={(e) => patch(idx, { nome: e.currentTarget.value })}
            />
            <NumberInput
              w={130}
              size="xs"
              min={0}
              max={9999999.99}
              decimalScale={2}
              hideControls
              disabled={!m.computarCusto}
              prefix="R$ "
              placeholder="Valor unit."
              value={m.valorUnitario ?? ''}
              onChange={(v) => patch(idx, { valorUnitario: typeof v === 'number' ? v : null })}
              styles={{ input: { textAlign: 'right' } }}
            />
            <NumberInput
              w={100}
              size="xs"
              min={0}
              decimalScale={2}
              hideControls
              disabled={!m.computarCusto}
              placeholder="Qtd."
              value={m.quantidade ?? ''}
              onChange={(v) => patch(idx, { quantidade: typeof v === 'number' ? v : null })}
              styles={{ input: { textAlign: 'right' } }}
            />
            <Box w={110} ta="right">
              <Text size="sm" fw={600}>
                R$ {((Number(m.valorUnitario) || 0) * (Number(m.quantidade) || 0)).toFixed(2)}
              </Text>
            </Box>
            <ActionIcon variant="subtle" color="red" onClick={() => remover(idx)} aria-label="Remover">
              <IconTrash size={16} />
            </ActionIcon>
          </Group>
        </Paper>
      ))}

      <Group>
        <ActionIcon variant="light" onClick={adicionar} aria-label="Adicionar material">
          <IconPlus size={16} />
        </ActionIcon>
        <Text size="xs" c="dimmed">Adicionar material</Text>
      </Group>
    </Stack>
  )
}
