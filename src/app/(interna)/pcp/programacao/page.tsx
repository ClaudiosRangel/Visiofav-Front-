'use client'

import OrigemOpBadge from '@/components/pcp/OrigemOpBadge'
import { useEffect, useState } from 'react'
import { Title, Stack, Table, Group, Badge, Text, Loader, Center, Collapse, UnstyledButton, Card, ScrollArea, Button, Modal, NumberInput, Select, Textarea, Progress, ActionIcon, Tabs, TextInput, SegmentedControl, Autocomplete, Box, FileButton, Image, Checkbox, Menu, Divider, Alert } from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { IconChevronDown, IconChevronRight, IconPlayerPlay, IconPlayerPause, IconCheck, IconClipboardCheck, IconAlertTriangle, IconCut, IconGripVertical, IconSearch, IconFileText, IconPlus, IconArrowRight, IconX, IconPrinter, IconRefresh, IconCamera, IconSettings, IconPalette, IconCircleHalf2, IconAlertCircle } from '@tabler/icons-react'
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { api } from '@/lib/api'
import { notifications } from '@mantine/notifications'
import { rotuloPlano } from '@/lib/plano-rotulo'
import { chaveDesagrupar, aplicarToggle } from './desagrupar-planos'
import { SortableCentroItem } from '@/components/pcp/SortableCentroItem'
import VisaoDetalhadaProgramacao from '@/components/pcp/VisaoDetalhadaProgramacao'
import { useCentrosOrdenacao } from '@/hooks/useCentrosOrdenacao'
import { IconLayoutGrid, IconListDetails } from '@tabler/icons-react'
import { getUserPerfil, getEmpresaId } from '@/hooks/usePerfilGuard'
import ModalMaquinasTempos from '@/components/pcp/ModalMaquinasTempos'
import ModalApontamentoCompleto from '@/components/pcp/ModalApontamentoCompleto'
import HistoricoEtapaModal from './HistoricoEtapaModal'

const PRIORIDADE_COLORS: Record<string, string> = { BAIXA: 'gray', NORMAL: 'blue', ALTA: 'orange', URGENTE: 'red' }
const STATUS_COLORS: Record<string, string> = { PENDENTE: 'gray', EM_ANDAMENTO: 'blue', PAUSADA: 'orange', CONCLUIDA: 'green' }

/**
 * Retorna a aba de um centro com base no código do Tipo de Processo
 * cadastrado (cadastro dinâmico em PCP → Cadastros → Tipo de Processo,
 * substitui o antigo enum fixo tipoMaquina). Cada Tipo de Processo ativo
 * gera sua própria aba — o código do tipo (ex: "CORTADEIRA") é usado como
 * chave da aba. Centro sem tipo de processo (não deveria ocorrer, já que o
 * campo é obrigatório) cai em 'outros' como salvaguarda.
 */
function getCategoriaCentro(tipoProcessoCodigo: string | null | undefined): string {
  return tipoProcessoCodigo?.toLowerCase() || 'outros'
}

/**
 * Rótulo do campo de quantidade no modal de Apontar/Finalizar Etapa conforme a
 * BASE DE CONTAGEM do processo (spec base-contagem-por-tipo-processo). A base é
 * resolvida no backend (fonte única, campo `etapa.contagem.base`) e passada
 * para o modal; só caímos no código do tipo de processo como fallback quando a
 * base ainda não vier no payload (COLAGEM → Unidade/embalagem; demais → Tiragem/
 * folhas — mesma regra única do backend).
 */
function unidadeContagem(
  base: 'UNIDADE' | 'TIRAGEM' | null | undefined,
  tipoProcessoCodigo?: string | null,
): { label: string; placeholder: string } {
  const efetiva = base ?? (tipoProcessoCodigo === 'COLAGEM' ? 'UNIDADE' : 'TIRAGEM')
  if (efetiva === 'UNIDADE') return { label: 'Quantidade Produzida (embalagem)', placeholder: 'Un. de embalagem' }
  return { label: 'Quantidade Produzida (folhas)', placeholder: 'Tiragem em folhas' }
}

function getRowBackground(etapa: any, usaCoresStatus: boolean = true): string | undefined {
  // OP avulsa tem prioridade visual sobre as cores de status — precisa ser
  // reconhecida de imediato, independente do estágio da produção, e NÃO é
  // afetada pela flag "usaCoresStatusProgramacao" (Configuração PCP).
  if (etapa.isAvulsa) return 'var(--mantine-color-pink-light)'
  if (!usaCoresStatus) return undefined
  // Usa os tokens "-light" (overlay semi-transparente) em vez dos swatches
  // sólidos "-0": os swatches são fixos independente do tema, o que deixava
  // as linhas claras demais no tema escuro. Os tokens "-light" se adaptam
  // automaticamente entre claro/escuro.
  if (etapa.status === 'CONCLUIDA') return 'var(--mantine-color-green-light)'
  if (etapa.status === 'EM_ANDAMENTO') return 'var(--mantine-color-yellow-light)'
  if (etapa.status === 'PAUSADA') return 'var(--mantine-color-orange-light)'
  // Atrasada: entrega < hoje e não concluída
  if (etapa.dataEntrega && new Date(etapa.dataEntrega) < new Date() && etapa.status !== 'CONCLUIDA') {
    return 'var(--mantine-color-red-light)'
  }
  if (etapa.status === 'PENDENTE') return 'var(--mantine-color-gray-light)'
  return undefined
}

function SortableRow({ etapa, children, background, highlighted, selected, onToggleSelect, onContextMenu, ehFilhoPlano }: { etapa: { id: string }; children: React.ReactNode; background?: string; highlighted?: boolean; selected?: boolean; onToggleSelect?: () => void; onContextMenu?: (e: React.MouseEvent) => void; ehFilhoPlano?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: etapa.id })
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition: transition || undefined,
    opacity: isDragging ? 0.5 : 1,
    background: highlighted ? 'var(--mantine-color-yellow-light-hover)' : (background || undefined),
    animation: highlighted ? 'flash-highlight 2s ease-out' : undefined,
    // Borda azul à esquerda reforça que a linha faz parte da seleção — ao
    // arrastar uma linha selecionada, todas as selecionadas se movem juntas.
    boxShadow: selected ? 'inset 3px 0 0 0 #228be6' : undefined,
  }

  return (
    <Table.Tr ref={setNodeRef} style={style} {...attributes} data-etapa-id={etapa.id} onContextMenu={onContextMenu}>
      {ehFilhoPlano ? (
        // FILHO de plano (detalhe da árvore): NÃO é arrastável — sem grip e sem
        // listeners de drag. O arraste é só na linha-PAI, que leva todos os
        // filhos juntos. Mostra o conector de árvore (└) indentado.
        <Table.Td style={{ width: 30, textAlign: 'center', color: 'var(--mantine-color-dimmed)' }}>
          <span style={{ fontSize: 13, lineHeight: 1 }}>└</span>
        </Table.Td>
      ) : (
        <Table.Td style={{ width: 30, cursor: 'grab' }} {...listeners}>
          <IconGripVertical size={14} color="gray" />
        </Table.Td>
      )}
      <Table.Td style={{ width: 30, padding: '0 4px' }} onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
        <div onClick={() => onToggleSelect?.()} style={{ cursor: 'pointer', width: 20, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #adb5bd', borderRadius: 3, background: selected ? '#228be6' : 'transparent' }}>
          {selected && <span style={{ color: '#fff', fontSize: 12, fontWeight: 'bold' }}>✓</span>}
        </div>
      </Table.Td>
      {children}
    </Table.Tr>
  )
}

// Linha-PAI de uma OP com planos. É arrastável (grip próprio): ao mover o
// pai, TODOS os filhos (etapas por plano) daquela OP vão juntos, preservando
// a ordem relativa entre eles (lógica no handleDragEnd/handleDragEndCortadeira).
// O clique na linha (fora do grip) recolhe/expande os filhos.
function SortableParentRow({ dndId, children, onToggle }: { dndId: string; children: React.ReactNode; onToggle?: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: dndId })
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition: transition || undefined,
    opacity: isDragging ? 0.5 : 1,
    background: 'var(--mantine-color-default-hover)',
    cursor: 'pointer',
  }
  return (
    <Table.Tr ref={setNodeRef} style={style} {...attributes} onClick={onToggle}>
      <Table.Td style={{ width: 30, cursor: 'grab' }} {...listeners} onClick={(e) => e.stopPropagation()}>
        <IconGripVertical size={14} color="gray" />
      </Table.Td>
      {children}
    </Table.Tr>
  )
}

// Rótulo de exibição do plano: padroniza "VERSO" (nunca "COSTA"). Usa o helper
// compartilhado `src/lib/plano-rotulo.ts` (spec pcp-visualizacao-planos-gantt,
// Req 1) — regra única para todo o PCP. OPs antigas podem ter "(COSTA)"
// gravado; a exibição mostra "(VERSO)" sem tocar o dado.

export default function ProgramacaoPage() {
  useEffect(() => { document.title = 'PCP - Painel Operacional' }, [])

  const perfilUsuario = getUserPerfil()
  const isAdmin = perfilUsuario === 'SUPER_ADMIN' || perfilUsuario === 'ADMIN'

  /**
   * Verifica se o usuário tem permissão para executar uma ação no painel,
   * considerando as permissões granulares por tipo de processo.
   * ADMIN/SUPER_ADMIN sempre retornam true.
   */
  function podeExecutar(acao: string, tipoProcessoId?: string | null, permissoes?: any): boolean {
    const perms = permissoes || minhasPermissoes
    if (perms.isAdmin || isAdmin) return true
    // Se há configuração específica para este tipo de processo, usa ela
    if (tipoProcessoId && perms.permissoesPorProcesso?.[tipoProcessoId]) {
      const permsProcesso = perms.permissoesPorProcesso[tipoProcessoId]
      if (acao in permsProcesso && permsProcesso[acao] !== undefined) {
        return permsProcesso[acao]
      }
    }
    // Fallback: permissão global
    return perms[acao] ?? true
  }

  const [painel, setPainel] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [abertos, setAbertos] = useState<Record<string, boolean>>({})
  // Aba ativa no Modelo 1 (Grid) — chave é o código do Tipo de Processo em
  // minúsculas (ex: 'cortadeira'), gerado dinamicamente a partir do cadastro
  // (ver tiposProcesso). Valor inicial ajustado para o primeiro tipo
  // cadastrado assim que a lista carrega (useEffect abaixo).
  const [activeTab, setActiveTab] = useState<string>('')
  // Linhas-pai de plano RECOLHIDAS (chave `${centroId}:${opId}`). Vazio =
  // todos expandidos (padrão). Spec pcp-planos-frente-costa-rc.
  const [planosRecolhidos, setPlanosRecolhidos] = useState<Set<string>>(new Set())
  function togglePlanoRecolhido(centroId: string, opId: string) {
    const chave = `${centroId}:${opId}`
    setPlanosRecolhidos((prev) => {
      const novo = new Set(prev)
      if (novo.has(chave)) novo.delete(chave); else novo.add(chave)
      return novo
    })
  }
  // OPs de planos DESAGRUPADAS (chave `${centroId}:${opId}`). Quando uma OP está
  // aqui, suas etapas de plano (CAIXA/TAMPA) deixam de ser bloco pai/filho e
  // viram linhas independentes e arrastáveis — para sequenciar os planos
  // separadamente (ex.: todas as caixas antes das tampas na Mazola). Vazio =
  // comportamento padrão (agrupado). Spec pcp-desagrupar-planos-fila.
  const [planosDesagrupados, setPlanosDesagrupados] = useState<Set<string>>(new Set())
  function toggleDesagrupado(centroId: string, opId: string) {
    setPlanosDesagrupados((prev) => aplicarToggle(prev, chaveDesagrupar(centroId, opId)))
  }
  // Layout da tela: "grid" (tabelas por centro, padrão atual) ou "detalhado"
  // (lista mestre + painel de detalhe único, evita repetir a mesma OP em
  // várias linhas/abas). Persistido para lembrar a preferência do usuário.
  // Chave inclui empresaId para que cada empresa tenha configuração independente.
  const empresaIdLocal = getEmpresaId() || ''
  const lsKey = (suffix: string) => empresaIdLocal ? `pcp-${empresaIdLocal}-${suffix}` : `pcp-${suffix}`

  const [layoutView, setLayoutView] = useState<'grid' | 'detalhado'>(() => {
    if (typeof window === 'undefined') return 'grid'
    return (localStorage.getItem(lsKey('programacao-layout')) as 'grid' | 'detalhado') || 'grid'
  })
  function alterarLayoutView(valor: 'grid' | 'detalhado') {
    setLayoutView(valor)
    localStorage.setItem(lsKey('programacao-layout'), valor)
  }

  // Configurador de colunas de impressão por tipo de processo.
  // Cada tipo de processo pode ter um subconjunto de colunas selecionadas
  // para aparecer na impressão. Salvo em localStorage por empresa.
  const COLUNAS_DISPONIVEIS = [
    { id: 'os', label: 'OS' },
    { id: 'cliente', label: 'Cliente' },
    { id: 'produto', label: 'Produto' },
    { id: 'tipoOp', label: 'Tipo OP' },
    { id: 'quantidade', label: 'Qtd' },
    { id: 'tiragem', label: 'Tiragem' },
    { id: 'entrega', label: 'Entrega' },
    { id: 'material', label: 'Material/Cartão' },
    { id: 'gramatura', label: 'Gramatura' },
    { id: 'formato', label: 'Formato' },
    { id: 'matriz', label: 'Matriz' },
    { id: 'cores', label: 'Cores' },
    { id: 'pantone01', label: 'Pantone 1' },
    { id: 'pantone02', label: 'Pantone 2' },
    { id: 'pantone03', label: 'Pantone 3' },
    { id: 'kg', label: 'KG' },
    { id: 'produzida', label: 'Produzida' },
    { id: 'prioridade', label: 'Prioridade' },
    { id: 'observacao', label: 'Acompanhamento' },
    { id: 'previsaoConclusao', label: 'Prev. Conclusão' },
    { id: 'tipoColagem', label: 'Tipo Colagem' },
    { id: 'enviado', label: 'Enviado' },
  ]
  const COLUNAS_DEFAULT_CORTADEIRA = ['os', 'cliente', 'produto', 'quantidade', 'tiragem', 'produzida', 'entrega', 'material', 'gramatura', 'formato', 'kg', 'enviado']
  const COLUNAS_DEFAULT_OUTROS = ['os', 'cliente', 'produto', 'tipoOp', 'quantidade', 'tiragem', 'produzida', 'entrega', 'previsaoConclusao', 'material', 'gramatura', 'formato', 'matriz', 'cores', 'pantone01', 'pantone02', 'pantone03', 'kg']

  const [colunasImpressao, setColunasImpressao] = useState<Record<string, string[]>>(() => {
    if (typeof window === 'undefined') return {}
    try {
      const salvo = localStorage.getItem(lsKey('colunas-impressao'))
      return salvo ? JSON.parse(salvo) : {}
    } catch { return {} }
  })
  const [colunasGrid, setColunasGrid] = useState<Record<string, string[]>>(() => {
    if (typeof window === 'undefined') return {}
    try {
      const salvo = localStorage.getItem(lsKey('colunas-grid'))
      return salvo ? JSON.parse(salvo) : {}
    } catch { return {} }
  })
  const [modalColunasImpressao, setModalColunasImpressao] = useState(false)
  const [colunasEditando, setColunasEditando] = useState<Record<string, string[]>>({})
  const [colunasGridEditando, setColunasGridEditando] = useState<Record<string, string[]>>({})

  function getColunasParaProcesso(tipoProcessoCodigo: string): string[] {
    const key = tipoProcessoCodigo.toLowerCase()
    if (colunasImpressao[key]) return colunasImpressao[key]
    return key === 'cortadeira' ? COLUNAS_DEFAULT_CORTADEIRA : COLUNAS_DEFAULT_OUTROS
  }

  function getColunasGridParaProcesso(tipoProcessoCodigo: string): string[] | null {
    const key = tipoProcessoCodigo.toLowerCase()
    return colunasGrid[key] || null // null = mostrar todas (padrão)
  }

  function abrirConfigColunas() {
    // Inicializa o estado de edição com as colunas atuais de cada tipo de processo
    const edit: Record<string, string[]> = {}
    const editGrid: Record<string, string[]> = {}
    for (const tp of tiposProcesso) {
      const key = tp.codigo.toLowerCase()
      edit[key] = colunasImpressao[key] || (key === 'cortadeira' ? COLUNAS_DEFAULT_CORTADEIRA : COLUNAS_DEFAULT_OUTROS)
      editGrid[key] = colunasGrid[key] || COLUNAS_DISPONIVEIS.map(c => c.id) // default: todas visíveis
    }
    setColunasEditando(edit)
    setColunasGridEditando(editGrid)
    setModalColunasImpressao(true)
  }

  function salvarConfigColunas() {
    setColunasImpressao(colunasEditando)
    setColunasGrid(colunasGridEditando)
    localStorage.setItem(lsKey('colunas-impressao'), JSON.stringify(colunasEditando))
    localStorage.setItem(lsKey('colunas-grid'), JSON.stringify(colunasGridEditando))
    setModalColunasImpressao(false)
    notifications.show({ title: 'Colunas salvas', message: 'Configuração atualizada', color: 'green' })
  }

  function toggleColunaEditando(tipoKey: string, colunaId: string) {
    setColunasEditando(prev => {
      const atual = prev[tipoKey] || []
      const nova = atual.includes(colunaId) ? atual.filter(c => c !== colunaId) : [...atual, colunaId]
      return { ...prev, [tipoKey]: nova }
    })
  }

  function toggleColunaGridEditando(tipoKey: string, colunaId: string) {
    setColunasGridEditando(prev => {
      const atual = prev[tipoKey] || []
      const nova = atual.includes(colunaId) ? atual.filter(c => c !== colunaId) : [...atual, colunaId]
      return { ...prev, [tipoKey]: nova }
    })
  }
  // Filtros
  const [busca, setBusca] = useState('')
  // Quando false (padrão), a busca considera apenas o processo (aba) ativo.
  // Quando true, busca em todos os Tipos de Processo (todas as abas).
  const [buscarTodosProcessos, setBuscarTodosProcessos] = useState(false)
  const [filtroStatus, setFiltroStatus] = useState<string | null>(null)
  const [filtroPrioridade, setFiltroPrioridade] = useState<string | null>(null)
  const [filtroGrupo, setFiltroGrupo] = useState<string | null>(null)
  const [filtroDataRange, setFiltroDataRange] = useState<[Date | null, Date | null]>([null, null])
  // Modais
  // `finalizando`: quando true, o modal foi aberto pelo botão "Finalizar" —
  // ao salvar, registra o apontamento E conclui a etapa em seguida (a etapa
  // sai da fila do grupo), em vez de só registrar produção parcial.
  // tipoProcessoCodigo do centro da etapa — define a unidade de contagem
  // exibida no modal: máquinas de Colagem/Coladeira contam em "embalagem"
  // (unitário), as demais em "folhas/tiragem" (regra de negócio confirmada
  // pelo usuário).
  const [modalApontar, setModalApontar] = useState<{ etapaId: string; opNumero: number; descricao: string; finalizando?: boolean; quantidadeEtapa?: number; jaProduzido?: number; tipoProcessoCodigo?: string | null; baseContagem?: 'UNIDADE' | 'TIRAGEM' | null } | null>(null)
  // Foto anexada pelo operador como evidência da contagem produzida (opcional)
  const [fotoApontar, setFotoApontar] = useState<File | null>(null)
  // Histórico de apontamentos exibido ao CONCLUIR a etapa (R2 — pedido do Caio).
  const [historicoModal, setHistoricoModal] = useState<{ etapaId: string; opNumero?: string } | null>(null)
  const [modalPausar, setModalPausar] = useState<{ etapaId: string; opNumero: number } | null>(null)
  const [modalDesmembrar, setModalDesmembrar] = useState<{ etapaId: string; opNumero: number; quantidade: number; tiragem: number; descricao: string } | null>(null)
  // Base da divisão do desmembramento: QUANTIDADE (unidades), TIRAGEM (folhas)
  // ou QTD_TIRAGEM (cada parte com quantidade E tiragem próprias — spec
  // pcp-desmembrar-qtd-e-tiragem).
  const [baseDesmembrar, setBaseDesmembrar] = useState<'QUANTIDADE' | 'TIRAGEM' | 'QTD_TIRAGEM'>('QUANTIDADE')
  const [formApontar, setFormApontar] = useState({ quantidadeProduzida: 0, quantidadePerda: 0, motivoPerda: '', observacao: '' })
  const [formPausar, setFormPausar] = useState({ motivoParada: 'ACERTO_MAQUINA', observacao: '', codigoParadaId: null as string | null })
  const [codigosParada, setCodigosParada] = useState<{ value: string; label: string }[]>([])
  useEffect(() => {
    api.get('/pcp/gerencial/codigos-parada').then(({ data }) => {
      setCodigosParada((Array.isArray(data) ? data : []).filter((c: any) => c.status !== false).map((c: any) => ({ value: c.id, label: `${c.codigo} - ${c.descricao}` })))
    }).catch(() => setCodigosParada([]))
  }, [])
  const [formDesmembrar, setFormDesmembrar] = useState<Array<{ centroProducaoId: string; quantidade: number; tiragem?: number }>>([{ centroProducaoId: '', quantidade: 0 }, { centroProducaoId: '', quantidade: 0 }])
  const [centrosDisponiveis, setCentrosDisponiveis] = useState<any[]>([])
  // Quebra de etapa JÁ INICIADA: lança a produção até agora, encerra a etapa e o saldo
  // vai para o final da fila da máquina (a mesma, por padrão).
  const [modalQuebra, setModalQuebra] = useState<{ etapaId: string; opNumero: number; descricao: string; centroId: string; base: string; planejado: number; produzido: number } | null>(null)
  const [formQuebra, setFormQuebra] = useState<{ quantidadeProduzida: number; quantidadePerda: number; centroProducaoId: string; observacao: string }>({ quantidadeProduzida: 0, quantidadePerda: 0, centroProducaoId: '', observacao: '' })
  const [enviandoQuebra, setEnviandoQuebra] = useState(false)
  function abrirQuebra(etapa: any, centroId: string) {
    const contagem = etapa.contagem || {}
    setModalQuebra({
      etapaId: etapa.id,
      opNumero: etapa.opNumero,
      descricao: etapa.descricao || etapa.produtoNome || '',
      centroId,
      base: contagem.base === 'UNIDADE' ? 'un' : 'folhas',
      planejado: Number(contagem.planejado ?? etapa.tiragem ?? etapa.quantidade ?? 0),
      produzido: Number(contagem.apontado ?? etapa.quantidadeProduzida ?? 0),
    })
    setFormQuebra({ quantidadeProduzida: 0, quantidadePerda: 0, centroProducaoId: centroId, observacao: '' })
  }
  const [editingObs, setEditingObs] = useState<{ id: string; value: string } | null>(null)
  const [editingQtd, setEditingQtd] = useState<{ opId: string; etapaId: string; value: string } | null>(null)
  const [editingProd, setEditingProd] = useState<{ etapaId: string; value: string } | null>(null)
  // Modal de envio da Cortadeira para depósito do WMS (coluna "Enviado")
  const [modalEnviar, setModalEnviar] = useState<{ etapaId: string; opNumero: string; depositoId: string | null; quantidade: string } | null>(null)
  const [depositos, setDepositos] = useState<Array<{ value: string; label: string; codigo: string }>>([])
  const [enviarLoading, setEnviarLoading] = useState(false)
  const [editingGrupo, setEditingGrupo] = useState<string | null>(null) // centroId being renamed
  // Mover OS para outro grupo
  const [modalMover, setModalMover] = useState<{ etapaId: string; opNumero: number; centroAtualId: string; centroDescricao: string } | null>(null)
  // Postergar data de entrega
  const [modalPostData, setModalPostData] = useState<{ opId: string; opNumero: number; dataAtual: string } | null>(null)
  const [novaDataEntrega, setNovaDataEntrega] = useState<Date | null>(null)
  // Feature 4: Localizar OS
  const [highlightedEtapa, setHighlightedEtapa] = useState<string | null>(null)
  // Feature 5a: Novo Grupo (Centro)
  const [modalNovoGrupo, setModalNovoGrupo] = useState(false)
  const [formNovoGrupo, setFormNovoGrupo] = useState({ descricao: '', tipo: '' })
  // Feature 5b: Adicionar OS manual
  const [modalAdicionarOS, setModalAdicionarOS] = useState<{ centroId: string; centroDescricao: string } | null>(null)
  // Menu de contexto (botão direito) do card do centro — admin desliga um centro
  // VAZIO para tirá-lo do painel de Programação (disponivelProgramacao=false).
  const [menuCentro, setMenuCentro] = useState<{ x: number; y: number; centroId: string; centroDescricao: string } | null>(null)
  const [formAdicionarOS, setFormAdicionarOS] = useState({ opNumero: 0, descricao: '' })
  // Trava de duplo clique/duplo submit no botão "Adicionar à Fila"
  const [salvandoAdicionarOS, setSalvandoAdicionarOS] = useState(false)
  const [opEncontrada, setOpEncontrada] = useState<any>(null)
  const [buscandoOp, setBuscandoOp] = useState(false)
  // Requisição de Corte (RC) — modal aberto a partir de um card de grupo.
  // Guarda o centro onde foi criada (a RC aparece só nesse grupo).
  // Formulário FO-002/PCP. Spec pcp-planos-frente-costa-rc (Fase A).
  const [modalRc, setModalRc] = useState<{ centroId: string; centroDescricao: string } | null>(null)
  const [salvandoRc, setSalvandoRc] = useState(false)

  const formRcInicial = {
    dataSolicitacao: new Date().toISOString().slice(0, 10),
    dataCorte: '',
    requisitante: '',
    fabricanteCartao: '',
    fornecedor: '',
    larguraBobinaCm: '',
    gramaturaG: '',
    tamanhoCorteCm: '',
    formatoCorte: '',
    qtdFolhasCortadeira: '',
    textoGuilhotina: '',
    qtdFolhasGuilhotina: '',
    nomeProduto: '',
    nomeServico: '',
    pesoKg: '',
    instrucoesRefile: '',
  }
  const [formRc, setFormRc] = useState<Record<string, string>>(formRcInicial)
  // Guilhotina destino escolhida no FORMULÁRIO de nova RC (default = a
  // "Guilhotina Tigger", se existir). Para onde a RC segue ao concluir o corte.
  const [formRcGuilhotinaId, setFormRcGuilhotinaId] = useState<string | null>(null)
  // OP Avulsa: aba do modal (existente vs avulsa) e, dentro de avulsa, o modo
  // (herdar de uma OP já cadastrada vs escolher produto/cliente livremente)
  const [tabAdicionarOS, setTabAdicionarOS] = useState<'existente' | 'avulsa'>('existente')
  const [modoAvulsa, setModoAvulsa] = useState<'herdar' | 'livre'>('herdar')
  const [formAvulsaOrigem, setFormAvulsaOrigem] = useState({ opNumero: 0, quantidade: 0, descricao: '' })
  const [opOrigemEncontrada, setOpOrigemEncontrada] = useState<any>(null)
  const [buscandoOpOrigem, setBuscandoOpOrigem] = useState(false)
  // clienteNome guarda o texto digitado/selecionado; clienteId só é preenchido
  // quando o nome bate com um cliente cadastrado formalmente (ver handler do Select)
  const [formAvulsaLivre, setFormAvulsaLivre] = useState<{ produtoId: string | null; produtoNome: string | null; clienteId: string | null; clienteNome: string | null; quantidade: number; descricao: string }>({ produtoId: null, produtoNome: null, clienteId: null, clienteNome: null, quantidade: 0, descricao: '' })
  const [produtosDisponiveis, setProdutosDisponiveis] = useState<any[]>([])
  const [clientesDisponiveis, setClientesDisponiveis] = useState<any[]>([])
  const [salvandoAvulsa, setSalvandoAvulsa] = useState(false)
  // Configuração de empresa (Configuração PCP) que habilita/desabilita as
  // cores de status na fila, nos dois layouts (Grid e Detalhado). A cor de
  // OP Avulsa nunca é afetada por essa flag — ver getRowBackground. Default
  // Default false — se a empresa habilitou cores, a API corrige ao carregar.
  // Antes era true (mostrava cores brevemente mesmo desabilitado). Agora
  // respeita: se a API não responder, fica sem cores (seguro).
  const [usaCoresStatus, setUsaCoresStatus] = useState(false)
  // Tipos de Processo ATIVOS cadastrados (PCP → Cadastros → Tipo de
  // Processo), ordenados por posição — cada um gera uma aba no painel,
  // substituindo a lista fixa (Cortadeira/Impressão/Acabamento/Outros) que
  // existia antes no código.
  const [tiposProcesso, setTiposProcesso] = useState<any[]>([])

  // Etapas concluídas (visualização por processo com opção de retornar)
  const [mostrarConcluidas, setMostrarConcluidas] = useState(false)
  const [etapasConcluidas, setEtapasConcluidas] = useState<any[]>([])
  const [loadingConcluidas, setLoadingConcluidas] = useState(false)
  const [modalRetornar, setModalRetornar] = useState<{ etapaId: string; opNumero: string } | null>(null)
  const [formRetornar, setFormRetornar] = useState({ emailAdmin: '', senhaAdmin: '' })
  const [salvandoRetornar, setSalvandoRetornar] = useState(false)

  // Seleção múltipla de etapas para ações em lote
  const [selectedEtapas, setSelectedEtapas] = useState<Set<string>>(new Set())
  const [acaoLoteLoading, setAcaoLoteLoading] = useState(false)
  const [modalMoverLote, setModalMoverLote] = useState(false)
  const [centroDestinoLote, setCentroDestinoLote] = useState<string | null>(null)
  // Mover selecionadas para uma posição específica na fila (dentro do mesmo centro)
  const [modalMoverPosicao, setModalMoverPosicao] = useState(false)
  const [posicaoDestinoLote, setPosicaoDestinoLote] = useState<number | ''>('')

  // Feature: Modal Máquinas e Tempos (context menu)
  const [modalMaquinasTempos, setModalMaquinasTempos] = useState<{ opId: string } | null>(null)
  // Feature: Modal Apontamento Completo (context menu)
  const [modalApontamentoCompleto, setModalApontamentoCompleto] = useState<any>(null)
  // Context menu position
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; etapa: any; centro: any } | null>(null)

  // Close context menu on click-away
  useEffect(() => {
    if (!contextMenu) return
    const handler = () => setContextMenu(null)
    window.addEventListener('click', handler)
    window.addEventListener('scroll', handler, true)
    return () => {
      window.removeEventListener('click', handler)
      window.removeEventListener('scroll', handler, true)
    }
  }, [contextMenu])

  function toggleSelectEtapa(etapaId: string) {
    setSelectedEtapas(prev => {
      const next = new Set(prev)
      if (next.has(etapaId)) next.delete(etapaId)
      else next.add(etapaId)
      return next
    })
  }

  function toggleSelectAllCentro(centroId: string) {
    const centro = painel?.centros?.find((c: any) => c.centro.id === centroId)
    if (!centro) return
    const etapaIds = centro.etapas.map((e: any) => e.id)
    setSelectedEtapas(prev => {
      const next = new Set(prev)
      const allSelected = etapaIds.every((id: string) => next.has(id))
      if (allSelected) {
        etapaIds.forEach((id: string) => next.delete(id))
      } else {
        etapaIds.forEach((id: string) => next.add(id))
      }
      return next
    })
  }

  function limparSelecao() { setSelectedEtapas(new Set()) }

  async function acaoLoteIniciar() {
    setAcaoLoteLoading(true)
    let sucesso = 0
    const falhas: string[] = []
    const etapasDoPainel = new Map<string, any>()
    for (const c of (painel?.centros || [])) for (const e of (c.etapas || [])) etapasDoPainel.set(e.id, e)
    for (const etapaId of selectedEtapas) {
      try {
        await api.patch(`/pcp/etapas/${etapaId}/iniciar`, {})
        sucesso++
      } catch (err: any) {
        const e = etapasDoPainel.get(etapaId)
        falhas.push(`OS ${e?.opNumero ?? '?'}: ${err?.response?.data?.message || 'falha ao iniciar'}`)
      }
    }
    if (falhas.length === 0) {
      notifications.show({ title: 'Lote concluído', message: `${sucesso} etapa(s) iniciada(s)`, color: 'green' })
    } else {
      notifications.show({
        title: `${sucesso} iniciada(s), ${falhas.length} não iniciada(s)`,
        message: falhas.slice(0, 6).join('\n') + (falhas.length > 6 ? `\n… e mais ${falhas.length - 6}` : ''),
        color: sucesso > 0 ? 'orange' : 'red',
        autoClose: false,
        style: { whiteSpace: 'pre-line' },
      })
    }
    // Mantém a seleção para permitir ações encadeadas — usuário limpa com "Limpar".
    setAcaoLoteLoading(false)
    // Recarrega silenciosamente
    try { const { data } = await api.get('/pcp/programacao/painel'); setPainel(data) } catch {}
  }

  async function acaoLoteFinalizar() {
    // Só etapas em andamento ou pausadas podem ser finalizadas (regra do servidor).
    // Antes, as pendentes eram recusadas em silêncio e o aviso verde dava a entender
    // que tinham sido finalizadas; no dia seguinte a etapa "voltava".
    const etapasDoPainel = new Map<string, any>()
    for (const c of (painel?.centros || [])) for (const e of (c.etapas || [])) etapasDoPainel.set(e.id, e)
    const rotulo = (e: any) => `OS ${e?.opNumero ?? '?'}${e?.descricao ? ` — ${String(e.descricao).slice(0, 40)}` : ''}`
    const selecionadas = Array.from(selectedEtapas)
    const finalizaveis = selecionadas.filter((id) => ['EM_ANDAMENTO', 'PAUSADA'].includes(etapasDoPainel.get(id)?.status))
    const naoIniciadas = selecionadas.filter((id) => !finalizaveis.includes(id))

    if (finalizaveis.length === 0) {
      notifications.show({
        title: 'Nada foi finalizado',
        message: `As ${selecionadas.length} etapa(s) selecionada(s) não foram iniciadas. Inicie a etapa antes de finalizar.`,
        color: 'orange',
        autoClose: 8000,
      })
      return
    }
    const avisoPendentes = naoIniciadas.length
      ? `\n\n${naoIniciadas.length} etapa(s) NÃO serão finalizadas porque ainda não foram iniciadas.`
      : ''
    if (!confirm(`Finalizar ${finalizaveis.length} etapa(s)?${avisoPendentes}`)) return
    setAcaoLoteLoading(true)
    let sucesso = 0
    const falhas: string[] = []
    for (const etapaId of finalizaveis) {
      try {
        await api.patch(`/pcp/etapas/${etapaId}/concluir`, {})
        sucesso++
      } catch (err: any) {
        falhas.push(`${rotulo(etapasDoPainel.get(etapaId))}: ${err?.response?.data?.message || 'falha ao finalizar'}`)
      }
    }
    for (const id of naoIniciadas) falhas.push(`${rotulo(etapasDoPainel.get(id))}: não iniciada`)
    if (falhas.length === 0) {
      notifications.show({ title: 'Lote concluído', message: `${sucesso} etapa(s) finalizada(s)`, color: 'green' })
    } else {
      notifications.show({
        title: `${sucesso} finalizada(s), ${falhas.length} não finalizada(s)`,
        message: falhas.slice(0, 6).join('\n') + (falhas.length > 6 ? `\n… e mais ${falhas.length - 6}` : ''),
        color: sucesso > 0 ? 'orange' : 'red',
        autoClose: false,
        style: { whiteSpace: 'pre-line' },
      })
    }
    // Mantém a seleção para permitir ações encadeadas — usuário limpa com "Limpar".
    setAcaoLoteLoading(false)
    try { const { data } = await api.get('/pcp/programacao/painel'); setPainel(data) } catch {}
  }

  async function acaoLoteMover() {
    if (!centroDestinoLote) return
    const destino = centrosDisponiveis.find((c: any) => c.value === centroDestinoLote)
    if (!confirm(`Confirma mover ${selectedEtapas.size} etapa(s) para ${destino?.label ?? 'o grupo escolhido'}?`)) return
    setAcaoLoteLoading(true)
    let sucesso = 0
    const falhas: string[] = []
    const etapasDoPainel = new Map<string, any>()
    for (const c of (painel?.centros || [])) for (const e of (c.etapas || [])) etapasDoPainel.set(e.id, e)
    const total = selectedEtapas.size
    for (const etapaId of selectedEtapas) {
      try {
        await api.patch(`/pcp/etapas/${etapaId}/mover`, { centroProducaoId: centroDestinoLote, loteTotal: total })
        sucesso++
      } catch (err: any) {
        falhas.push(`OS ${etapasDoPainel.get(etapaId)?.opNumero ?? '?'}: ${err?.response?.data?.message || 'falha ao mover'}`)
      }
    }
    if (falhas.length === 0) {
      notifications.show({ title: 'Lote concluído', message: `${sucesso} etapa(s) movida(s)`, color: 'green' })
    } else {
      notifications.show({
        title: `${sucesso} movida(s), ${falhas.length} não movida(s)`,
        message: falhas.slice(0, 6).join('\n') + (falhas.length > 6 ? `\n… e mais ${falhas.length - 6}` : ''),
        color: sucesso > 0 ? 'orange' : 'red',
        autoClose: false,
        style: { whiteSpace: 'pre-line' },
      })
    }
    // Limpa a seleção: manter etapas marcadas depois de mover levava a mover de novo sem querer.
    setSelectedEtapas(new Set())
    setModalMoverLote(false)
    setCentroDestinoLote(null)
    setAcaoLoteLoading(false)
    try { const { data } = await api.get('/pcp/programacao/painel'); setPainel(data) } catch {}
  }

  // Retorna o centro que contém TODAS as etapas selecionadas, ou null se elas
  // estão espalhadas em centros diferentes (mover posição só vale dentro de
  // uma mesma fila).
  function centroUnicoDasSelecionadas(): any | null {
    const centrosComSelecao = (painel?.centros || []).filter((c: any) =>
      c.etapas.some((e: any) => selectedEtapas.has(e.id)),
    )
    if (centrosComSelecao.length !== 1) return null
    return centrosComSelecao[0]
  }

  // Move as etapas selecionadas EM BLOCO para uma posição-alvo na fila do
  // centro, preservando a ordem relativa entre elas. Reaproveita a rota
  // /pcp/etapas/reordenar (renumera posicaoFila 1..N a partir do array).
  async function acaoLoteMoverPosicao() {
    const centro = centroUnicoDasSelecionadas()
    if (!centro) {
      notifications.show({ title: 'Seleção inválida', message: 'Selecione etapas de um único grupo para reordenar a posição.', color: 'orange' })
      return
    }
    const posDestino = typeof posicaoDestinoLote === 'number' ? posicaoDestinoLote : parseInt(String(posicaoDestinoLote))
    if (!posDestino || posDestino < 1) {
      notifications.show({ title: 'Posição inválida', message: 'Informe uma posição válida (1 ou maior).', color: 'orange' })
      return
    }

    setAcaoLoteLoading(true)

    // Ordem atual da fila do centro
    const filaAtual: any[] = centro.etapas
    const selecionadas = filaAtual.filter((e) => selectedEtapas.has(e.id))
    const naoSelecionadas = filaAtual.filter((e) => !selectedEtapas.has(e.id))

    // Insere o bloco de selecionadas na posição-alvo (1-based) entre as não
    // selecionadas. Clamp para não estourar os limites.
    const alvoIdx = Math.min(Math.max(posDestino - 1, 0), naoSelecionadas.length)
    const novaOrdem = [
      ...naoSelecionadas.slice(0, alvoIdx),
      ...selecionadas,
      ...naoSelecionadas.slice(alvoIdx),
    ]

    try {
      await api.patch('/pcp/etapas/reordenar', {
        centroProducaoId: centro.centro.id,
        etapaIds: novaOrdem.map((e) => e.id),
      })
      notifications.show({ title: 'Reordenado', message: `${selecionadas.length} etapa(s) movida(s) para a posição ${posDestino}`, color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro ao reordenar', message: err?.response?.data?.message || 'Falha ao salvar ordem', color: 'red' })
    }

    // Mantém a seleção para permitir ações encadeadas.
    setModalMoverPosicao(false)
    setPosicaoDestinoLote('')
    setAcaoLoteLoading(false)
    try { const { data } = await api.get('/pcp/programacao/painel'); setPainel(data) } catch {}
  }

  async function acaoLoteReextrair() {
    if (!confirm(`Re-extrair PDF de ${selectedEtapas.size} OP(s) selecionada(s)?`)) return
    setAcaoLoteLoading(true)
    // Coletar opIds únicos das etapas selecionadas
    const opIds = new Set<string>()
    for (const centro of (painel?.centros || [])) {
      for (const etapa of centro.etapas) {
        if (selectedEtapas.has(etapa.id) && etapa.opId) opIds.add(etapa.opId)
      }
    }
    let sucesso = 0
    for (const opId of opIds) {
      try {
        await api.post('/pcp/programacao/reextrair-pdf', { opId })
        sucesso++
      } catch { /* ignora falhas individuais */ }
    }
    notifications.show({ title: 'Lote concluído', message: `${sucesso} OP(s) re-extraída(s)`, color: 'green' })
    // Mantém a seleção para permitir ações encadeadas — usuário limpa com "Limpar".
    setAcaoLoteLoading(false)
    try { const { data } = await api.get('/pcp/programacao/painel'); setPainel(data) } catch {}
  }

  async function carregarConcluidas(tipoProcessoId?: string) {
    setLoadingConcluidas(true)
    try {
      const params: any = { limite: 50 }
      // Buscar o tipoProcessoId a partir da aba ativa
      if (tipoProcessoId) {
        params.tipoProcessoId = tipoProcessoId
      } else if (activeTab && tiposProcesso.length > 0) {
        const tp = tiposProcesso.find((t: any) => t.codigo.toLowerCase() === activeTab)
        if (tp) params.tipoProcessoId = tp.id
      }
      const { data } = await api.get('/pcp/programacao/concluidas', { params })
      setEtapasConcluidas(data)
    } catch {
      notifications.show({ title: 'Erro', message: 'Falha ao carregar concluídas', color: 'red' })
    } finally {
      setLoadingConcluidas(false)
    }
  }

  // Recarrega concluídas ao trocar de aba, se o painel de concluídas estiver aberto
  useEffect(() => {
    if (mostrarConcluidas && activeTab) carregarConcluidas()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  // Decide o caminho de retornar uma etapa concluída: se o usuário tem a
  // permissão `podeRetornarEtapa` (global/por processo), chama DIRETO (sem
  // credencial de admin); senão, abre o modal de credencial (fluxo legado).
  function solicitarRetorno(ec: { id: string; opNumero: string; centroTipoProcessoId?: string | null }) {
    if (podeExecutar('podeRetornarEtapa', ec.centroTipoProcessoId)) {
      executarRetorno(ec.id, ec.opNumero)
    } else {
      setModalRetornar({ etapaId: ec.id, opNumero: ec.opNumero })
    }
  }

  // Executa a chamada de retorno. `credenciais` vazio quando o usuário tem a
  // permissão própria (o backend aceita corpo sem email/senha nesse caso).
  async function executarRetorno(
    etapaId: string,
    opNumero: string,
    credenciais?: { emailAdmin: string; senhaAdmin: string },
  ) {
    setSalvandoRetornar(true)
    try {
      await api.patch(`/pcp/etapas/${etapaId}/retornar`, credenciais ?? {})
      notifications.show({ title: 'Sucesso', message: `OS ${opNumero} retornada à fila`, color: 'green' })
      setModalRetornar(null)
      setFormRetornar({ emailAdmin: '', senhaAdmin: '' })
      // Remove da lista de concluídas
      setEtapasConcluidas(prev => prev.filter((e: any) => e.id !== etapaId))
      // Recarrega o painel completo silenciosamente (sem mostrar loading)
      // para que a etapa retornada apareça com todos os dados corretos
      try {
        const { data } = await api.get('/pcp/programacao/painel')
        setPainel(data)
      } catch { /* silencioso — dados aparecem na próxima recarga manual */ }
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao retornar etapa', color: 'red' })
    } finally {
      setSalvandoRetornar(false)
    }
  }

  // Wrapper do modal (fluxo legado com credencial de admin).
  async function retornarEtapa() {
    if (!modalRetornar) return
    await executarRetorno(modalRetornar.etapaId, modalRetornar.opNumero, formRetornar)
  }

  async function carregar() {
    setLoading(true)
    try {
      const [painelRes, centrosRes, tiposRes, depositosRes] = await Promise.all([
        api.get('/pcp/programacao/painel'),
        api.get('/centros-producao', { params: { limit: 100, status: 'true' } }),
        api.get('/tipos-processo', { params: { status: 'true' } }),
        api.get('/depositos', { params: { limit: 100 } }).catch(() => ({ data: { data: [] } })),
      ])
      setPainel(painelRes.data)
      setCentrosDisponiveis((centrosRes.data.data || []).map((c: any) => ({ value: c.id, label: `${c.codigo} - ${c.descricao}`, tipoProcessoCodigo: c.tipoProcesso?.codigo ?? null, disponivelProgramacao: c.disponivelProgramacao })))
      setTiposProcesso(tiposRes.data.data || [])
      // Depósitos ativos para a coluna "Enviado" — mostra o código (DEP-001) e a descrição
      setDepositos((depositosRes.data.data || [])
        .filter((d: any) => d.status !== false)
        .map((d: any) => ({ value: d.id, label: `${d.codigo} — ${d.descricao}`, codigo: d.codigo })))
      const ab: Record<string, boolean> = {}
      for (const c of (painelRes.data.centros || [])) { if (c.resumo.total > 0) ab[c.centro.id] = true }
      setAbertos(ab)
    } catch (err) { console.error(err) }
    finally { setLoading(false) }
  }

  // Permissões PCP do usuário logado (carregadas uma vez)
  const [minhasPermissoes, setMinhasPermissoes] = useState<any>({ isAdmin: true })

  useEffect(() => { carregar() }, [])

  useEffect(() => {
    Promise.all([
      api.get('/pcp/configuracao').catch(() => ({ data: { configuracao: {} } })),
      api.get('/pcp/permissoes/minha').catch(() => ({ data: { isAdmin: true } })),
    ]).then(([configRes, permRes]) => {
      setUsaCoresStatus(configRes.data?.configuracao?.usaCoresStatusProgramacao ?? true)
      setMinhasPermissoes(permRes.data || { isAdmin: true })
    }).catch(() => {})
  }, [])

  // Define a aba inicial como o primeiro Tipo de Processo cadastrado, assim
  // que a lista carrega — só na primeira carga (activeTab ainda vazio), para
  // não sobrescrever a escolha do usuário em cargas subsequentes (carregar()
  // é chamado novamente após ações como criar/mover/reordenar).
  useEffect(() => {
    if (!activeTab && tiposProcesso.length > 0) {
      setActiveTab(tiposProcesso[0].codigo.toLowerCase())
    }
  }, [tiposProcesso, activeTab])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor)
  )

  // Centros reordering mutation
  const ordenacaoMutation = useCentrosOrdenacao()

  function handleCentroDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    // Verificar permissão de reordenar grupos
    if (!minhasPermissoes.isAdmin && !isAdmin && !minhasPermissoes.podeReordenarGrupos) {
      notifications.show({ title: 'Sem permissão', message: 'Você não tem permissão para reordenar grupos', color: 'red' })
      return
    }

    const oldIndex = centrosFiltrados.findIndex((c: any) => c.centro.id === active.id)
    const newIndex = centrosFiltrados.findIndex((c: any) => c.centro.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    // Calculate new order
    const novaOrdem = arrayMove(centrosFiltrados, oldIndex, newIndex)

    // Build mutation payload with sequential positions
    const itens = novaOrdem.map((c: any, index: number) => ({
      id: c.centro.id,
      posicao: index,
    }))

    // Optimistic local update on painel.centros
    setPainel((prev: any) => {
      if (!prev) return prev
      const centrosAtualizados = prev.centros.map((c: any) => {
        const item = itens.find((i: any) => i.id === c.centro.id)
        if (item) return { ...c, centro: { ...c.centro, posicao: item.posicao } }
        return c
      })
      // Re-sort centros by posicao
      centrosAtualizados.sort((a: any, b: any) => {
        const posA = a.centro.posicao ?? 0
        const posB = b.centro.posicao ?? 0
        if (posA !== posB) return posA - posB
        return (a.centro.codigo || '').localeCompare(b.centro.codigo || '')
      })
      return { ...prev, centros: centrosAtualizados }
    })

    // Persist via API
    ordenacaoMutation.mutate(itens, {
      onError: () => {
        // Rollback: reload from server
        carregar()
      },
    })
  }

  // Reordena a fila de um centro via API — usada pelo drag-and-drop da lista
  // mestre do layout Detalhado (VisaoDetalhadaProgramacao). O estado otimista
  // e o rollback em caso de erro são tratados dentro do próprio componente;
  // aqui só persiste no backend e recarrega o painel ao final para manter
  // `painel.centros` (fonte de verdade de ambos os layouts) sincronizado.
  async function reordenarFilaCentro(centroId: string, etapaIds: string[], etapaMovidaId?: string) {
    await api.patch('/pcp/etapas/reordenar', { centroProducaoId: centroId, etapaIds, etapaMovidaId })
    await carregar()
  }

  /**
   * Desliga um centro no painel (disponivelProgramacao=false) via o menu de
   * contexto. Só admin, e só para centro VAZIO (o backend ainda revalida a fila
   * e responde 409 se houver etapas). Após desligar, o centro some do painel.
   */
  async function desligarCentroDaProgramacao(centroId: string, centroDescricao: string) {
    try {
      await api.patch(`/centros-producao/${centroId}/disponibilidade-programacao`, { disponivel: false })
      notifications.show({
        title: 'Centro desligado',
        message: `"${centroDescricao}" não aparece mais no painel. Reative no cadastro de Centros (toggle "Disponível na Programação").`,
        color: 'green',
        autoClose: 7000,
      })
      await carregar()
    } catch (err: any) {
      notifications.show({
        title: 'Não foi possível desligar',
        message: err?.response?.data?.message || 'Erro ao desligar o centro.',
        color: 'red',
      })
    } finally {
      setMenuCentro(null)
    }
  }

  // Cicla a prioridade da OP (BAIXA→NORMAL→ALTA→URGENTE→BAIXA) — mesma lógica
  // já usada inline no clique da célula "Prio." do modelo Impressão/Acabamento
  // do Grid, extraída aqui para ser reaproveitada pelo layout Detalhado.
  function alterarPrioridade(opId: string, prioridadeAtual: string) {
    const opcoes = ['BAIXA', 'NORMAL', 'ALTA', 'URGENTE']
    const atual = opcoes.indexOf(prioridadeAtual)
    const nova = opcoes[(atual + 1) % opcoes.length]
    api.patch(`/ordens-producao/${opId}`, { prioridade: nova }).then(() => {
      // Atualização otimista: atualiza a prioridade de todas as etapas
      // dessa OP no painel local, sem recarregar tudo (preserva ordem da fila)
      setPainel((prev: any) => {
        if (!prev) return prev
        return {
          ...prev,
          centros: prev.centros.map((c: any) => ({
            ...c,
            etapas: c.etapas.map((e: any) =>
              e.opId === opId ? { ...e, prioridade: nova } : e
            ),
          })),
        }
      })
    }).catch(() => {
      notifications.show({ title: 'Erro', message: 'Falha ao alterar prioridade', color: 'red' })
    })
  }

  // Move o BLOCO de uma OP (todos os itens cujo opId === opId) para a posição
  // de destino `overId`, preservando a ordem relativa entre os itens do bloco.
  // `overId` pode ser o id de um item solto (`<id>`), de uma RC (`rc:<id>`) ou
  // de outra linha-pai (`pai:<opId>`). Retorna a nova fila ou null se nada muda.
  // Trabalha sobre a fila bruta (sem as linhas-pai sintéticas).
  function reordenarComBlocoPai(fila: any[], opId: string, overId: string): any[] | null {
    const dndIdDe = (it: any) => it.dndId || it.id
    const bloco = fila.filter((e: any) => e.opId === opId)
    if (bloco.length === 0) return null
    const resto = fila.filter((e: any) => e.opId !== opId)

    // Índice do item-alvo (o item sobre o qual soltou) dentro do RESTO.
    let alvoIdx: number
    if (overId.startsWith('pai:')) {
      const overOpId = overId.slice(4)
      alvoIdx = resto.findIndex((e: any) => e.opId === overOpId)
    } else {
      alvoIdx = resto.findIndex((e: any) => dndIdDe(e) === overId || e.id === overId)
    }
    if (alvoIdx === -1) {
      // Alvo não encontrado no resto → joga o bloco para o FIM.
      return [...resto, ...bloco]
    }

    // DIREÇÃO do arrasto: se o bloco (pai) está ATUALMENTE acima do alvo na
    // fila completa e foi arrastado para baixo, inserimos DEPOIS do alvo —
    // senão nunca é possível soltar na ÚLTIMA posição (só antes do alvo).
    // Comparamos a posição do 1º item do bloco com a do alvo na fila original.
    const idxBlocoNaFila = fila.findIndex((e: any) => e.opId === opId)
    const idxAlvoNaFila = fila.findIndex((e: any) =>
      overId.startsWith('pai:') ? e.opId === overId.slice(4) : (dndIdDe(e) === overId || e.id === overId),
    )
    const arrastandoParaBaixo = idxBlocoNaFila !== -1 && idxAlvoNaFila !== -1 && idxBlocoNaFila < idxAlvoNaFila
    if (arrastandoParaBaixo) alvoIdx += 1

    const novaOrdem = [...resto.slice(0, alvoIdx), ...bloco, ...resto.slice(alvoIdx)]
    return novaOrdem
  }

  async function handleDragEnd(centroId: string, event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    // Verificar permissão de reordenar fila
    if (!minhasPermissoes.isAdmin && !isAdmin && !minhasPermissoes.podeReordenarFila) {
      notifications.show({ title: 'Sem permissão', message: 'Você não tem permissão para reordenar a fila', color: 'red' })
      return
    }

    // Find the centro's etapas in current state
    const centroData = painel.centros.find((c: any) => c.centro.id === centroId)
    if (!centroData) return

    const fila: any[] = centroData.etapas

    // ── Arrasto de LINHA-PAI (OP com planos): leva todos os filhos juntos ──
    // O id arrastado é `pai:<opId>`; movemos o bloco inteiro de etapas daquela
    // OP para a posição de destino, preservando a ordem relativa entre eles.
    if (String(active.id).startsWith('pai:')) {
      const opId = String(active.id).slice(4)
      const novaOrdemPai = reordenarComBlocoPai(fila, opId, String(over.id))
      if (!novaOrdemPai) return
      setPainel((prev: any) => {
        if (!prev) return prev
        const centros = prev.centros.map((c: any) =>
          c.centro.id === centroId ? { ...c, etapas: novaOrdemPai } : c
        )
        return { ...prev, centros }
      })
      try {
        await api.patch('/pcp/etapas/reordenar', {
          centroProducaoId: centroId,
          etapaIds: novaOrdemPai.map((e: any) => e.id),
        })
      } catch (err: any) {
        notifications.show({ title: 'Erro ao reordenar', message: err?.response?.data?.message || 'Falha ao salvar ordem', color: 'red' })
        carregar()
      }
      return
    }

    const oldIndex = fila.findIndex((e: any) => e.id === active.id)
    // over pode ser uma LINHA-PAI sintética (`pai:<opId>`) — resolve p/ o 1º
    // filho daquela OP na fila (senão newIndex=-1 e o item não fixa).
    let overIdClassico = String(over.id)
    if (overIdClassico.startsWith('pai:')) {
      const opId = overIdClassico.slice(4)
      const filho = fila.find((e: any) => e.opId === opId)
      if (filho) overIdClassico = filho.id
    }
    const newIndex = fila.findIndex((e: any) => e.id === overIdClassico)
    if (oldIndex === -1 || newIndex === -1) return

    // ── Arrasto de MÚLTIPLAS selecionadas ──
    // Se a etapa arrastada está entre as selecionadas E há mais de uma
    // selecionada NESTE centro, movemos o bloco inteiro de selecionadas para
    // a posição de destino, preservando a ordem relativa entre elas. Caso
    // contrário, cai no comportamento clássico (arrasta só a linha).
    const idsSelecionadasNoCentro = fila.filter((e: any) => selectedEtapas.has(e.id)).map((e: any) => e.id)
    const arrastandoBloco = selectedEtapas.has(String(active.id)) && idsSelecionadasNoCentro.length > 1

    let novaOrdem: any[]

    if (arrastandoBloco) {
      const selecionadas = fila.filter((e: any) => selectedEtapas.has(e.id))
      const naoSelecionadas = fila.filter((e: any) => !selectedEtapas.has(e.id))

      // Posição-alvo: índice do item sobre o qual soltou, medido entre as
      // NÃO selecionadas (o bloco é inserido antes desse item de referência).
      const overEstaSelecionada = selectedEtapas.has(String(over.id))
      let alvoIdx: number
      if (overEstaSelecionada) {
        // Soltou sobre outra selecionada — usa a posição da primeira
        // selecionada entre as não selecionadas como referência de destino.
        const primeiraSelIdxNaFila = fila.findIndex((e: any) => selectedEtapas.has(e.id))
        alvoIdx = naoSelecionadas.filter((e: any) => fila.indexOf(e) < primeiraSelIdxNaFila).length
      } else {
        const refId = String(over.id)
        alvoIdx = naoSelecionadas.findIndex((e: any) => e.id === refId)
        if (alvoIdx === -1) alvoIdx = naoSelecionadas.length
        // Se arrastou para baixo (bloco estava acima do alvo), insere depois do alvo
        if (oldIndex < newIndex) alvoIdx += 1
      }

      novaOrdem = [
        ...naoSelecionadas.slice(0, alvoIdx),
        ...selecionadas,
        ...naoSelecionadas.slice(alvoIdx),
      ]
    } else {
      novaOrdem = arrayMove(fila, oldIndex, newIndex)
    }

    // Optimistic update
    setPainel((prev: any) => {
      if (!prev) return prev
      const centros = prev.centros.map((c: any) =>
        c.centro.id === centroId ? { ...c, etapas: novaOrdem } : c
      )
      return { ...prev, centros }
    })

    // Persist — a rota reordenar renumera posicaoFila 1..N na ordem recebida.
    // No arrasto de bloco não enviamos etapaMovidaId (todas as selecionadas
    // foram posicionadas de forma intencional pelo usuário — o backend marca
    // a fila inteira como ordemManual).
    try {
      await api.patch('/pcp/etapas/reordenar', {
        centroProducaoId: centroId,
        etapaIds: novaOrdem.map((e: any) => e.id),
        ...(arrastandoBloco ? {} : { etapaMovidaId: String(active.id) }),
      })
      if (arrastandoBloco) {
        notifications.show({ title: 'Reordenado', message: `${idsSelecionadasNoCentro.length} etapas movidas em conjunto`, color: 'green' })
      }
    } catch (err: any) {
      notifications.show({ title: 'Erro ao reordenar', message: err?.response?.data?.message || 'Falha ao salvar ordem', color: 'red' })
      carregar() // Revert on error
    }
  }

  // Agrupa as etapas de uma fila por OP, inserindo uma LINHA-PAI sintética
  // (isPaiPlano) antes do 1º filho de cada OP que tenha planos. A linha-pai
  // mostra a OP + totais (soma dos filhos) e tem ações desabilitadas; os
  // filhos (etapas por plano) ficam logo abaixo, indentados. OPs sem plano
  // (legado) passam direto, sem pai. Spec pcp-planos-frente-costa-rc.
  function agruparFilaPorOp(itens: any[], centroId?: string): any[] {
    const resultado: any[] = []
    const paisInseridos = new Set<string>()
    // Conta quantas etapas COM plano cada OP tem nesta fila (para só agrupar
    // quando faz sentido — OP com 2+ planos vira pai/filho).
    const planosPorOp = new Map<string, Set<string>>()
    for (const it of itens) {
      if (it.tipoFila === 'rc') continue
      if (it.plano?.nome && it.opId) {
        if (!planosPorOp.has(it.opId)) planosPorOp.set(it.opId, new Set())
        planosPorOp.get(it.opId)!.add(it.plano.nome)
      }
    }
    for (const it of itens) {
      // OP desagrupada (menu de contexto) → NÃO vira pai/filho: as etapas de
      // plano passam direto, como linhas independentes e arrastáveis, para o
      // usuário sequenciar os planos separadamente (Spec pcp-desagrupar-planos-fila).
      const desagrupada = !!(centroId && it.opId && planosDesagrupados.has(`${centroId}:${it.opId}`))
      const temPai = !desagrupada && it.tipoFila !== 'rc' && it.plano?.nome && it.opId && (planosPorOp.get(it.opId)?.size || 0) >= 1
      if (temPai && !paisInseridos.has(it.opId)) {
        paisInseridos.add(it.opId)
        // Filhos desta OP nesta fila (etapas com plano da mesma OP).
        const filhos = itens.filter((x) => x.opId === it.opId && x.plano?.nome && x.tipoFila !== 'rc')
        const somaQtd = filhos.reduce((s, f) => s + (f.plano?.tiragem || f.quantidade || 0), 0)
        resultado.push({
          isPaiPlano: true,
          dndId: `pai:${it.opId}`,
          opId: it.opId,
          opNumero: it.opNumero,
          produtoNome: it.produtoNome,
          clienteNome: it.clienteNome,
          observacoes: it.observacoes,
          totalQtd: somaQtd,
          nFilhos: filhos.length,
          recolhido: !!(centroId && planosRecolhidos.has(`${centroId}:${it.opId}`)),
        })
      }
      // Oculta os filhos quando o pai está recolhido.
      if (temPai && centroId && planosRecolhidos.has(`${centroId}:${it.opId}`)) continue
      // Marca a etapa como FILHA de plano (detalhe da árvore): sem grip/drag
      // próprio — o arraste é só na linha-pai, que leva todos os filhos juntos
      // (spec/pedido Carton Wega). Só o PRINCIPAL arrasta.
      resultado.push(temPai ? { ...it, ehFilhoPlano: true } : it)
    }
    return resultado
  }

  // Monta a fila COMBINADA de um centro CORTADEIRA: etapas de OP + Requisições
  // de Corte (RC), ordenadas pelo posicaoFila compartilhado. Cada item carrega
  // um `dndId` único (`rc:<id>` para RC, o próprio id para etapa) e `tipoFila`.
  function filaCombinadaCortadeira(centro: any): any[] {
    const etapas = (centro.etapas || []).map((e: any) => ({ ...e, tipoFila: 'etapa', dndId: e.id, _pos: e.posicaoFila ?? 999999 }))
    const rcs = (centro.requisicoesCorte || []).map((rc: any) => ({ ...rc, tipoFila: 'rc', dndId: `rc:${rc.id}`, _pos: rc.posicaoFila ?? 999999 }))
    return [...etapas, ...rcs].sort((a, b) => (a._pos - b._pos))
  }

  // handleDragEnd dedicado para cards CORTADEIRA com fila combinada (etapa+RC).
  // Persiste a nova ordem no endpoint combinado, que grava posicaoFila
  // sequencial nos dois models. Mantém o handleDragEnd clássico intacto para
  // os demais centros.
  async function handleDragEndCortadeira(centro: any, event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    if (!minhasPermissoes.isAdmin && !isAdmin && !minhasPermissoes.podeReordenarFila) {
      notifications.show({ title: 'Sem permissão', message: 'Você não tem permissão para reordenar a fila', color: 'red' })
      return
    }

    const fila = filaCombinadaCortadeira(centro)

    // ── Arrasto de LINHA-PAI (OP com planos): leva os filhos juntos ──
    let novaOrdem: any[]
    if (String(active.id).startsWith('pai:')) {
      const opId = String(active.id).slice(4)
      const reord = reordenarComBlocoPai(fila, opId, String(over.id))
      if (!reord) return
      novaOrdem = reord
    } else {
      const oldIndex = fila.findIndex((i: any) => i.dndId === active.id)
      // over pode ser uma LINHA-PAI sintética (`pai:<opId>`), que NÃO existe
      // na fila combinada. Resolvemos para o 1º filho (etapa) daquela OP —
      // sem isso, soltar perto de uma OP com planos dava newIndex=-1 e o item
      // (RC ou etapa) "não fixava" (bug relatado com RC + OP com filhos).
      let overId = String(over.id)
      if (overId.startsWith('pai:')) {
        const opId = overId.slice(4)
        const filho = fila.find((i: any) => i.opId === opId)
        if (filho) overId = filho.dndId
      }
      const newIndex = fila.findIndex((i: any) => i.dndId === overId)
      if (oldIndex === -1 || newIndex === -1) return
      novaOrdem = arrayMove(fila, oldIndex, newIndex)
    }

    // Optimistic update: regrava posicaoFila local nos dois arrays do centro.
    setPainel((prev: any) => {
      if (!prev) return prev
      const centros = prev.centros.map((c: any) => {
        if (c.centro.id !== centro.centro.id) return c
        const posById = new Map<string, number>()
        novaOrdem.forEach((item: any, idx: number) => posById.set(item.dndId, idx + 1))
        const etapas = (c.etapas || []).map((e: any) => ({ ...e, posicaoFila: posById.get(e.id) ?? e.posicaoFila }))
        const requisicoesCorte = (c.requisicoesCorte || []).map((rc: any) => ({ ...rc, posicaoFila: posById.get(`rc:${rc.id}`) ?? rc.posicaoFila }))
        return { ...c, etapas, requisicoesCorte }
      })
      return { ...prev, centros }
    })

    try {
      await api.patch('/pcp/programacao/reordenar-fila-cortadeira', {
        centroProducaoId: centro.centro.id,
        itens: novaOrdem.map((i: any) => ({ tipo: i.tipoFila, id: i.tipoFila === 'rc' ? i.id : i.id })),
      })
    } catch (err: any) {
      notifications.show({ title: 'Erro ao reordenar', message: err?.response?.data?.message || 'Falha ao salvar ordem', color: 'red' })
      carregar()
    }
  }

  // Exclui uma RC. Sem refresh.
  async function excluirRc(rcId: string, numero: string) {
    if (!confirm(`Excluir a Requisição de Corte ${numero}?`)) return
    try {
      await api.delete(`/pcp/requisicoes-corte/${rcId}`)
      notifications.show({ title: 'RC excluída', message: `Requisição ${numero} removida.`, color: 'green' })
      atualizarRcLocal(rcId, null)
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao excluir a RC', color: 'red' })
    }
  }

  // Inicia o corte de uma RC DIRETO (sem modal): a guilhotina destino já foi
  // definida no formulário da RC (default "Guilhotina Tigger"). Spec RC→Guilhotina.
  async function iniciarRc(rcId: string, numero: string) {
    try {
      await api.patch(`/pcp/requisicoes-corte/${rcId}/iniciar`, {})
      notifications.show({ title: 'Corte iniciado', message: `Requisição ${numero} em corte.`, color: 'blue' })
      atualizarRcLocal(rcId, { status: 'EM_PRODUCAO', estagio: 'CORTE', dataInicioCorte: new Date().toISOString() })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao iniciar o corte', color: 'red' })
    }
  }

  function toggleCentro(id: string) { setAbertos(prev => ({ ...prev, [id]: !prev[id] })) }

  // Atualiza campos de UMA etapa específica dentro de `painel.centros`, sem
  // recarregar o painel inteiro do backend — usado por ações rápidas
  // (iniciar/pausar) que não devem causar loading global, recolapsar grupos
  // que o usuário abriu/fechou manualmente, nem reordenar a fila (a busca
  // completa do painel pode vir em ordem levemente diferente a cada chamada).
  // `carregar()` continua sendo usado só onde a ação de fato precisa de dados
  // recalculados no servidor (nova etapa, conclusão que afeta a fila, etc.).
  function atualizarEtapaLocal(etapaId: string, patch: Record<string, any>) {
    setPainel((prev: any) => {
      if (!prev) return prev
      return {
        ...prev,
        centros: prev.centros.map((c: any) => {
          const etapas = c.etapas.map((e: any) => (e.id === etapaId ? { ...e, ...patch } : e))
          if (etapas === c.etapas) return c // etapa não pertence a este centro — nada mudou
          // Recalcula o resumo (badges "X em andamento"/"X pausadas"/"X pendentes"
          // no cabeçalho do grupo) para refletir a mudança de status, com a
          // mesma regra usada no backend (GET /programacao/painel).
          const resumo = {
            emAndamento: etapas.filter((e: any) => e.status === 'EM_ANDAMENTO').length,
            pausadas: etapas.filter((e: any) => e.status === 'PAUSADA').length,
            pendentes: etapas.filter((e: any) => e.status === 'PENDENTE').length,
            total: etapas.length,
          }
          return { ...c, etapas, resumo }
        }),
      }
    })
  }

  async function iniciarEtapa(etapaId: string) {
    try {
      await api.patch(`/pcp/etapas/${etapaId}/iniciar`, {})
      notifications.show({ title: 'Etapa iniciada', message: '', color: 'green' })
      atualizarEtapaLocal(etapaId, { status: 'EM_ANDAMENTO' })
    } catch (err: any) { notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha', color: 'red' }) }
  }

  // Abre o modal de apontamento em modo "finalizar": o usuário registra a
  // quantidade produzida final e, ao confirmar, a etapa é apontada e
  // concluída na sequência (continua saindo da fila do grupo, como antes).
  function abrirFinalizarEtapa(etapa: any, tipoProcessoCodigo?: string | null) {
    // Finaliza direto sem pedir apontamento — a quantidade produzida é
    // registrada como o saldo restante automaticamente (produção completa).
    concluirEtapaDireta(etapa.id, etapa.opNumero)
  }

  async function concluirEtapaDireta(etapaId: string, opNumero?: number) {
    try {
      await api.patch(`/pcp/etapas/${etapaId}/concluir`, {})
      notifications.show({ title: 'Etapa finalizada', message: `OS ${opNumero || ''} concluída`, color: 'green' })
      // Histórico de apontamentos ao concluir (R2 — pedido do Caio).
      setHistoricoModal({ etapaId, opNumero: opNumero != null ? String(opNumero) : undefined })
      // Remove a etapa concluída da fila imediatamente (feedback visual rápido)
      setPainel((prev: any) => {
        if (!prev) return prev
        const centros = prev.centros.map((c: any) => {
          const novasEtapas = c.etapas.filter((e: any) => e.id !== etapaId)
          if (novasEtapas.length === c.etapas.length) return c
          return {
            ...c,
            etapas: novasEtapas,
            resumo: {
              emAndamento: novasEtapas.filter((e: any) => e.status === 'EM_ANDAMENTO').length,
              pausadas: novasEtapas.filter((e: any) => e.status === 'PAUSADA').length,
              pendentes: novasEtapas.filter((e: any) => e.status === 'PENDENTE').length,
              total: novasEtapas.length,
            },
          }
        })
        return { ...prev, centros }
      })
      // Recarrega o painel silenciosamente para atualizar ✓ de etapaAnterior
      // em todos os centros (o backend calcula por Tipo de Processo corretamente)
      try {
        const { data } = await api.get('/pcp/programacao/painel')
        setPainel(data)
      } catch { /* silencioso */ }
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao concluir', color: 'red' })
    }
  }

  async function enviarApontamento() {
    if (!modalApontar) return
    try {
      if (formApontar.quantidadeProduzida > 0 || formApontar.quantidadePerda > 0) {
        if (fotoApontar) {
          // Com foto: envia multipart/form-data (arquivo + campos juntos).
          const formData = new FormData()
          formData.append('quantidadeProduzida', String(formApontar.quantidadeProduzida))
          formData.append('quantidadePerda', String(formApontar.quantidadePerda))
          if (formApontar.motivoPerda) formData.append('motivoPerda', formApontar.motivoPerda)
          if (formApontar.observacao) formData.append('observacao', formApontar.observacao)
          formData.append('foto', fotoApontar)
          await api.post(`/pcp/etapas/${modalApontar.etapaId}/apontar`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
        } else {
          await api.post(`/pcp/etapas/${modalApontar.etapaId}/apontar`, {
            quantidadeProduzida: formApontar.quantidadeProduzida,
            quantidadePerda: formApontar.quantidadePerda,
            motivoPerda: formApontar.motivoPerda || undefined,
            observacao: formApontar.observacao || undefined,
          })
        }
      }

      if (modalApontar.finalizando) {
        await api.patch(`/pcp/etapas/${modalApontar.etapaId}/concluir`, {})
        notifications.show({ title: 'Etapa finalizada', message: `Quantidade produzida registrada: ${(modalApontar.jaProduzido || 0) + formApontar.quantidadeProduzida}`, color: 'green' })
        // Histórico de apontamentos ao concluir (R2 — pedido do Caio).
        setHistoricoModal({ etapaId: modalApontar.etapaId, opNumero: String(modalApontar.opNumero) })
      } else {
        notifications.show({ title: 'Apontamento registrado', message: `+${formApontar.quantidadeProduzida} produzidas`, color: 'green' })
      }

      setModalApontar(null)
      setFormApontar({ quantidadeProduzida: 0, quantidadePerda: 0, motivoPerda: '', observacao: '' })
      setFotoApontar(null)

      if (modalApontar.finalizando) {
        // Atualização otimista: remove a etapa concluída da fila sem
        // recarregar o painel inteiro (evita loading/spinner e reordenação).
        const etapaId = modalApontar.etapaId
        setPainel((prev: any) => {
          if (!prev) return prev
          const centros = prev.centros.map((c: any) => {
            const novasEtapas = c.etapas.filter((e: any) => e.id !== etapaId)
            if (novasEtapas.length === c.etapas.length) return c
            return {
              ...c,
              etapas: novasEtapas,
              resumo: {
                emAndamento: novasEtapas.filter((e: any) => e.status === 'EM_ANDAMENTO').length,
                pausadas: novasEtapas.filter((e: any) => e.status === 'PAUSADA').length,
                pendentes: novasEtapas.filter((e: any) => e.status === 'PENDENTE').length,
                total: novasEtapas.length,
              },
            }
          })
          return { ...prev, centros }
        })
      } else {
        // Apontamento parcial (não finalizou): atualiza quantidade local
        atualizarEtapaLocal(modalApontar.etapaId, {
          quantidadeProduzida: (modalApontar.jaProduzido || 0) + formApontar.quantidadeProduzida,
        })
      }
    } catch (err: any) { notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha', color: 'red' }) }
  }

  async function enviarPausa() {
    if (!modalPausar) return
    try {
      await api.patch(`/pcp/etapas/${modalPausar.etapaId}/pausar`, {
        motivoParada: formPausar.motivoParada,
        ...(formPausar.codigoParadaId ? { codigoParadaId: formPausar.codigoParadaId } : {}),
        observacao: formPausar.observacao || undefined,
      })
      notifications.show({ title: 'Etapa pausada', message: formPausar.motivoParada, color: 'orange' })
      atualizarEtapaLocal(modalPausar.etapaId, { status: 'PAUSADA' })
      setModalPausar(null)
      setFormPausar({ motivoParada: 'ACERTO_MAQUINA', observacao: '', codigoParadaId: null })
    } catch (err: any) { notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha', color: 'red' }) }
  }

  async function enviarDesmembramento() {
    if (!modalDesmembrar) return
    if (baseDesmembrar === 'QTD_TIRAGEM') {
      // Cada parte precisa de centro + quantidade (un) + tiragem (folhas).
      const partesValidas = formDesmembrar.filter(p => p.centroProducaoId && p.quantidade > 0 && (p.tiragem ?? 0) > 0)
      if (partesValidas.length < 2) {
        notifications.show({ title: 'Erro', message: 'Informe pelo menos 2 partes com centro, quantidade e tiragem', color: 'red' })
        return
      }
      try {
        await api.post(`/pcp/etapas/${modalDesmembrar.etapaId}/desmembrar`, {
          base: 'QTD_TIRAGEM',
          partes: partesValidas.map(p => ({ centroProducaoId: p.centroProducaoId, quantidade: p.quantidade, tiragem: p.tiragem })),
        })
        notifications.show({ title: 'Etapa desmembrada', message: `Dividida em ${partesValidas.length} partes (quantidade + tiragem)`, color: 'green' })
        setModalDesmembrar(null)
        setFormDesmembrar([{ centroProducaoId: '', quantidade: 0 }, { centroProducaoId: '', quantidade: 0 }])
        // Recarrega o painel (silencioso): as partes aparecem já nas máquinas escolhidas, sem atualizar a página.
        try { const { data } = await api.get('/pcp/programacao/painel'); setPainel(data) } catch { /* próxima atualização */ }
      } catch (err: any) { notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha', color: 'red' }) }
      return
    }
    const partesValidas = formDesmembrar.filter(p => p.centroProducaoId && p.quantidade > 0)
    if (partesValidas.length < 2) {
      notifications.show({ title: 'Erro', message: 'Informe pelo menos 2 partes com centro e quantidade', color: 'red' })
      return
    }
    try {
      await api.post(`/pcp/etapas/${modalDesmembrar.etapaId}/desmembrar`, { partes: partesValidas.map(p => ({ centroProducaoId: p.centroProducaoId, quantidade: p.quantidade })), base: baseDesmembrar })
      notifications.show({ title: 'Etapa desmembrada', message: `Dividida em ${partesValidas.length} partes (${baseDesmembrar === 'TIRAGEM' ? 'tiragem' : 'quantidade'})`, color: 'green' })
      setModalDesmembrar(null)
      setFormDesmembrar([{ centroProducaoId: '', quantidade: 0 }, { centroProducaoId: '', quantidade: 0 }])
      // Recarrega o painel (silencioso): as partes aparecem já nas máquinas escolhidas, sem atualizar a página.
      try { const { data } = await api.get('/pcp/programacao/painel'); setPainel(data) } catch { /* próxima atualização */ }
    } catch (err: any) { notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha', color: 'red' }) }
  }

  async function enviarQuebra() {
    if (!modalQuebra || enviandoQuebra) return
    setEnviandoQuebra(true)
    try {
      const { data } = await api.post(`/pcp/etapas/${modalQuebra.etapaId}/quebrar-em-producao`, {
        quantidadeProduzida: formQuebra.quantidadeProduzida || 0,
        quantidadePerda: formQuebra.quantidadePerda || 0,
        centroProducaoId: formQuebra.centroProducaoId || undefined,
        observacao: formQuebra.observacao || undefined,
      })
      notifications.show({ title: 'Etapa quebrada', message: data?.message || 'Saldo enviado para o final da fila', color: 'green' })
      setModalQuebra(null)
      try { const { data: painelNovo } = await api.get('/pcp/programacao/painel'); setPainel(painelNovo) } catch { /* próxima atualização */ }
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao quebrar a etapa', color: 'red' })
    } finally {
      setEnviandoQuebra(false)
    }
  }

  async function salvarObservacao(etapaId: string, valor: string) {
    try {
      await api.patch(`/pcp/etapas/${etapaId}/observacao`, { observacaoOperador: valor })
      setPainel((prev: any) => {
        if (!prev) return prev
        const centros = prev.centros.map((c: any) => ({
          ...c,
          etapas: c.etapas.map((e: any) => e.id === etapaId ? { ...e, observacaoOperador: valor } : e)
        }))
        const aguardandoCartao = (prev.aguardandoCartao || []).map((item: any) =>
          item.id === etapaId ? { ...item, observacaoOperador: valor } : item
        )
        return { ...prev, centros, aguardandoCartao }
      })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: 'Falha ao salvar observação', color: 'red' })
    }
    setEditingObs(null)
  }

  async function salvarQuantidade(opId: string, novaQuantidade: number) {
    if (!novaQuantidade || novaQuantidade <= 0) {
      setEditingQtd(null)
      return
    }
    try {
      await api.patch(`/ordens-producao/${opId}`, { quantidade: novaQuantidade })
      // Atualização otimista no painel
      setPainel((prev: any) => {
        if (!prev) return prev
        const centros = prev.centros.map((c: any) => ({
          ...c,
          etapas: c.etapas.map((e: any) => e.opId === opId ? { ...e, quantidade: novaQuantidade } : e)
        }))
        return { ...prev, centros }
      })
      notifications.show({ title: 'Quantidade atualizada', message: `Nova quantidade: ${novaQuantidade.toLocaleString('pt-BR')}`, color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar quantidade', color: 'red' })
    }
    setEditingQtd(null)
  }

  // Salva o envio da Cortadeira para um depósito do WMS (coluna "Enviado").
  // depositoId=null limpa o envio. Exibe o resultado como "DEP-001 1500".
  async function salvarEnvio() {
    if (!modalEnviar) return
    setEnviarLoading(true)
    try {
      const quantidade = modalEnviar.quantidade
        ? parseFloat(modalEnviar.quantidade.replace(/\./g, '').replace(',', '.'))
        : null
      const { data } = await api.patch(`/pcp/etapas/${modalEnviar.etapaId}/enviar`, {
        depositoId: modalEnviar.depositoId,
        quantidade,
      })
      // Atualização otimista no painel
      setPainel((prev: any) => {
        if (!prev) return prev
        const centros = prev.centros.map((c: any) => ({
          ...c,
          etapas: c.etapas.map((e: any) => e.id === modalEnviar.etapaId ? { ...e, enviado: data.enviado } : e),
        }))
        return { ...prev, centros }
      })
      notifications.show({
        title: 'Envio registrado',
        message: data.enviado?.display || 'Envio removido',
        color: 'green',
      })
      setModalEnviar(null)
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao registrar envio', color: 'red' })
    } finally {
      setEnviarLoading(false)
    }
  }

  async function salvarProduzida(etapaId: string, valor: number) {
    if (!valor || valor <= 0) {
      setEditingProd(null)
      return
    }
    try {
      // Buscar a quantidade já produzida para calcular o delta
      let produzidaAtual = 0
      for (const c of (painel?.centros || [])) {
        const et = c.etapas.find((e: any) => e.id === etapaId)
        if (et) { produzidaAtual = et.quantidadeProduzida || 0; break }
      }
      const delta = valor - produzidaAtual
      if (delta > 0) {
        await api.post(`/pcp/etapas/${etapaId}/apontar`, { quantidadeProduzida: delta, quantidadePerda: 0 })
      } else if (delta < 0) {
        // Se diminuiu, faz um ajuste (apontamento com o novo valor total)
        // Na prática, set direto — usa o endpoint de quantidade-produzida
        await api.patch(`/ordens-producao/${etapaId}/quantidade-produzida-etapa`, { quantidadeProduzida: valor }).catch(() => {
          // Fallback: registrar como delta positivo de 0 (não altera)
        })
      }
      // Atualização otimista
      setPainel((prev: any) => {
        if (!prev) return prev
        const centros = prev.centros.map((c: any) => ({
          ...c,
          etapas: c.etapas.map((e: any) => e.id === etapaId ? { ...e, quantidadeProduzida: valor } : e)
        }))
        return { ...prev, centros }
      })
      notifications.show({ title: 'Produção registrada', message: `${valor.toLocaleString('pt-BR')} produzidas`, color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao registrar produção', color: 'red' })
    }
    setEditingProd(null)
  }

  async function setPreImpressaoStatus(etapaId: string, status: 'FINALIZADO' | 'METADE' | 'PROBLEMA' | null) {
    try {
      await api.post('/pcp/programacao/pintar-matriz', { etapaId, status })
      // Atualização otimista
      setPainel((prev: any) => {
        if (!prev) return prev
        return { ...prev, centros: prev.centros.map((c: any) => ({
          ...c, etapas: c.etapas.map((e: any) => e.id === etapaId ? { ...e, preImpressaoStatus: status } : e)
        }))}
      })
    } catch {
      notifications.show({ title: 'Erro', message: 'Falha ao definir status de pré-impressão', color: 'red' })
    }
  }

  async function postergarEntrega(opId: string, novaData: string) {
    try {
      // Adiciona horário meio-dia para evitar problema de timezone
      await api.patch('/pcp/programacao/postergar-entrega', { opId, novaDataEntrega: `${novaData}T12:00:00` })
      notifications.show({ title: 'Entrega postergada', message: `Nova data: ${novaData.split('-').reverse().join('/')}`, color: 'orange' })
      // Atualização otimista: atualiza a data de entrega e incrementa vezesPostergada
      // de todas as etapas dessa OP no painel local, sem recarregar tudo (preserva ordem da fila)
      setPainel((prev: any) => {
        if (!prev) return prev
        return {
          ...prev,
          centros: prev.centros.map((c: any) => ({
            ...c,
            etapas: c.etapas.map((e: any) =>
              e.opId === opId ? { ...e, dataEntrega: `${novaData}T12:00:00`, vezesPostergada: (e.vezesPostergada || 0) + 1 } : e
            ),
          })),
        }
      })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha', color: 'red' })
    }
  }

  async function excluirEtapa(etapaId: string, isDesmembramento: boolean) {
    const msg = isDesmembramento
      ? 'Reverter desmembramento? A quantidade será somada na etapa irmã.'
      : 'Excluir este lançamento manual da fila?'
    if (!confirm(msg)) return
    try {
      if (isDesmembramento) {
        await api.delete(`/pcp/etapas/${etapaId}/reverter-desmembramento`)
        notifications.show({ title: 'Desmembramento revertido', message: 'Quantidade devolvida', color: 'green' })
      } else {
        await api.delete(`/pcp/etapas/${etapaId}`)
        notifications.show({ title: 'Lançamento excluído', message: 'Etapa removida da fila', color: 'green' })
      }
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao excluir', color: 'red' })
    }
  }

  async function reverterDesmembramento(etapaId: string) {
    if (!confirm('Reverter desmembramento? A quantidade será somada de volta na etapa irmã.')) return
    try {
      await api.delete(`/pcp/etapas/${etapaId}/reverter-desmembramento`)
      notifications.show({ title: 'Desmembramento revertido', message: 'Quantidade devolvida à etapa restante', color: 'green' })
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao reverter', color: 'red' })
    }
  }

  async function moverEtapaParaGrupo(etapaId: string, novoCentroId: string) {
    try {
      await api.patch(`/pcp/etapas/${etapaId}/mover`, { centroProducaoId: novoCentroId })
      notifications.show({ title: 'OS movida', message: 'OS transferida para o novo grupo', color: 'green' })
      setModalMover(null)
      // Atualização otimista: move a etapa do centro antigo para o novo sem
      // recarregar o painel inteiro (evita loading/spinner e reordenação).
      setPainel((prev: any) => {
        if (!prev) return prev
        let etapaMovida: any = null
        const centros = prev.centros.map((c: any) => {
          const idx = c.etapas.findIndex((e: any) => e.id === etapaId)
          if (idx === -1) return c
          etapaMovida = c.etapas[idx]
          const novasEtapas = c.etapas.filter((_: any, i: number) => i !== idx)
          return {
            ...c,
            etapas: novasEtapas,
            resumo: {
              emAndamento: novasEtapas.filter((e: any) => e.status === 'EM_ANDAMENTO').length,
              pausadas: novasEtapas.filter((e: any) => e.status === 'PAUSADA').length,
              pendentes: novasEtapas.filter((e: any) => e.status === 'PENDENTE').length,
              total: novasEtapas.length,
            },
          }
        })
        if (etapaMovida) {
          const centrosComNovo = centros.map((c: any) => {
            if (c.centro.id !== novoCentroId) return c
            const novasEtapas = [...c.etapas, etapaMovida]
            return {
              ...c,
              etapas: novasEtapas,
              resumo: {
                emAndamento: novasEtapas.filter((e: any) => e.status === 'EM_ANDAMENTO').length,
                pausadas: novasEtapas.filter((e: any) => e.status === 'PAUSADA').length,
                pendentes: novasEtapas.filter((e: any) => e.status === 'PENDENTE').length,
                total: novasEtapas.length,
              },
            }
          })
          return { ...prev, centros: centrosComNovo }
        }
        return { ...prev, centros }
      })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao mover', color: 'red' })
    }
  }

  async function renomearGrupo(centroId: string, novaDescricao: string) {
    try {
      // Busca dados atuais do centro para enviar todos os campos obrigatórios
      const centroAtual = painel.centros.find((c: any) => c.centro.id === centroId)?.centro
      await api.put(`/centros-producao/${centroId}`, {
        codigo: centroAtual?.codigo || novaDescricao.substring(0, 20).toUpperCase().replace(/\s+/g, '_'),
        descricao: novaDescricao,
        tipo: centroAtual?.tipo || 'MAQUINA',
      })
      notifications.show({ title: 'Grupo renomeado', message: `Renomeado para "${novaDescricao}"`, color: 'green' })
      setEditingGrupo(null)
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao renomear', color: 'red' })
    }
  }

  async function verPdfOp(opId: string) {
    try {
      const res = await api.get(`/ordens-producao/${opId}/pdf`, { responseType: 'blob' })
      const blob = new Blob([res.data], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank')
    } catch (err: any) {
      notifications.show({ title: 'PDF não disponível', message: 'PDF não encontrado para esta OP', color: 'orange' })
    }
  }

  async function reextrairPdf(opId: string, opNumero: string | number) {
    try {
      const res = await api.post('/pcp/programacao/reextrair-pdf', { opId })
      const { matriz, formato, tipoOp, materiaisAtualizados, totalMateriais, avisos, aguardandoCartao } = res.data
      const partes = [
        aguardandoCartao && 'Material encomendado: OS enviada para Aguardando Cartão (aba Cortadeira)',
        tipoOp && `Tipo: ${tipoOp}`,
        matriz && `Matriz: ${matriz}`,
        formato && `Formato: ${formato}`,
        materiaisAtualizados && `${totalMateriais} material(is) atualizado(s)`,
      ].filter(Boolean)
      notifications.show({
        title: `OP #${opNumero} atualizada`,
        message: partes.length > 0 ? partes.join(' | ') : 'Nenhuma informação nova encontrada no PDF',
        color: partes.length > 0 ? 'green' : 'orange',
      })
      if (avisos?.length > 0) {
        notifications.show({ title: 'Atenção', message: avisos.join(' '), color: 'yellow' })
      }
      // Normalmente não faz carregar() — mantém a ordem das OPs na tela. Exceção:
      // quando o PDF revelou material ENCOMENDADO, a OS muda de lugar (vai para
      // "Aguardando Cartão"), então recarrega o painel em segundo plano.
      // Atualização SILENCIOSA e cirúrgica: NÃO substitui o painel (isso
      // remontava a tela e podia mudar a ordem das OPs). Só (1) tira as etapas
      // desta OP dos centros e (2) acrescenta o item em "Aguardando Cartão".
      // Ordem dos centros e das demais OPs permanece exatamente como está.
      if (aguardandoCartao) {
        try {
          const { data } = await api.get('/pcp/programacao/painel')
          const item = (data?.aguardandoCartao || []).find((i: any) => i.opId === opId)
          if (item) {
            setPainel((prev: any) => {
              if (!prev) return prev
              // Retenção total → a OP some dos centros. Liberação parcial → continua
              // produzindo no centro, só aparece também em "Aguardando Cartão".
              const retencaoTotal = !item.liberacaoParcial
              const centros = retencaoTotal
                ? (prev.centros || []).map((c: any) => {
                    const etapas = (c.etapas || []).filter((e: any) => e.opId !== opId)
                    const removidas = (c.etapas || []).length - etapas.length
                    if (removidas === 0) return c
                    return {
                      ...c,
                      etapas,
                      resumo: c.resumo && typeof c.resumo.total === 'number'
                        ? { ...c.resumo, total: Math.max(0, c.resumo.total - removidas) }
                        : c.resumo,
                    }
                  })
                : prev.centros
              return {
                ...prev,
                centros,
                aguardandoCartao: [...(prev.aguardandoCartao || []).filter((i: any) => i.opId !== opId), item],
              }
            })
          }
        } catch { /* aparece na próxima atualização */ }
      }
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao re-extrair PDF', color: 'red' })
    }
  }

  // Botão direito → "Enviar para Aguardando Cartão" (só quem tem a permissão).
  // A OP sai das filas e vai para o quadro "Aguardando Cartão"; "Cartão Recebido" desfaz.
  async function enviarParaAguardandoCartao(opId: string, opNumero?: string | number) {
    const motivo = window.prompt(
      `Enviar a OS ${opNumero ?? ''} para Aguardando Cartão?\n\nMotivo (opcional):`,
      '',
    )
    if (motivo === null) return
    try {
      await api.post(`/pcp/programacao/aguardar-cartao/${opId}`, motivo.trim() ? { motivo: motivo.trim() } : {})
      notifications.show({ title: 'Aguardando Cartão', message: `OS ${opNumero ?? ''} enviada para Aguardando Cartão`, color: 'orange' })
      try { const { data } = await api.get('/pcp/programacao/painel'); setPainel(data) } catch { /* silencioso */ }
    } catch (err: any) {
      notifications.show({ title: 'Não foi possível', message: err?.response?.data?.message || 'Falha ao enviar para Aguardando Cartão', color: 'red' })
    }
  }

  async function liberarProducao(opId: string) {
    try {
      // Marca material como recebido — remove "encomendado" das observações da OP
      // e grava a marca [CartaoRecebido], para o Re-extrair do PDF não reabrir
      // o "Aguardando Cartão" desta OP depois.
      const obsSemEncomenda = painel.aguardandoCartao
        ?.find((i: any) => i.opId === opId)
        ?.observacoes?.replace(/\[Bobina\].*encomendad[oa].*\n?/gi, '')
      await api.patch(`/ordens-producao/${opId}`, {
        observacoes: obsSemEncomenda != null
          ? (/\[CartaoRecebido\]/i.test(obsSemEncomenda) ? obsSemEncomenda : `${obsSemEncomenda.trim()}\n[CartaoRecebido]`)
          : undefined,
      })
      notifications.show({ title: 'Material recebido', message: 'Cartão recebido — OS liberada do aguardo', color: 'green' })
      // Atualização otimista: remove do quadro "Aguardando Cartão" sem
      // recarregar o painel inteiro (evita loading/spinner e reordenação).
      setPainel((prev: any) => {
        if (!prev) return prev
        return {
          ...prev,
          aguardandoCartao: (prev.aguardandoCartao || []).filter((i: any) => i.opId !== opId),
        }
      })
      // Recarrega em background (sem loading) para que a OP apareça nos
      // centros normais com dados corretos do servidor.
      api.get('/pcp/programacao/painel').then((res) => {
        setPainel((prev: any) => {
          if (!prev) return prev
          // Preserva a ordem local dos centros, apenas atualiza etapas e aguardandoCartao
          const centrosMap = new Map(res.data.centros.map((c: any) => [c.centro.id, c]))
          const centros = prev.centros.map((c: any) => {
            const atualizado = centrosMap.get(c.centro.id)
            return atualizado || c
          })
          return { ...prev, centros, aguardandoCartao: res.data.aguardandoCartao || [] }
        })
      }).catch(() => {})
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao liberar', color: 'red' })
    }
  }

  // R8 (apontamentos-melhorias-caio) — liberação do CARTÃO por GESTÃO. Marca a
  // OP como liberada para corte (auditável) via rota restrita a ADMIN/
  // SUPERVISOR. Atualização otimista do estado do item.
  async function liberarCartaoGestao(opId: string) {
    try {
      const { data } = await api.post(`/pcp/programacao/liberar-cartao/${opId}`)
      notifications.show({ title: 'Cartão liberado', message: 'OS liberada para corte pela gestão', color: 'green' })
      setPainel((prev: any) => {
        if (!prev) return prev
        return {
          ...prev,
          aguardandoCartao: (prev.aguardandoCartao || []).map((i: any) =>
            i.opId === opId ? { ...i, cartaoLiberadoEm: data?.cartaoLiberadoEm ?? new Date().toISOString() } : i,
          ),
        }
      })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao liberar cartão', color: 'red' })
    }
  }

  // Feature 4: Localizar OS — when busca is a pure number and user presses Enter
  function localizarOS() {
    if (!painel || !busca.trim()) return
    const numero = busca.trim()
    // Por padrão, procura apenas nos centros do processo (aba) ativo. Quando
    // "Buscar em todos os processos" está marcado, varre todos os centros e
    // troca automaticamente para a aba onde a OS foi encontrada.
    const centrosParaBuscar = (buscarTodosProcessos || layoutView === 'detalhado')
      ? painel.centros
      : painel.centros.filter((c: any) => getCategoriaCentro(c.centro.tipoProcesso?.codigo) === activeTab)
    for (const centro of centrosParaBuscar) {
      const etapa = centro.etapas.find((e: any) => String(e.opNumero) === numero)
      if (etapa) {
        // Expand this centro
        setAbertos(prev => ({ ...prev, [centro.centro.id]: true }))
        // Switch to the correct tab (só quando busca é em todos os processos)
        const categoriaCentro = getCategoriaCentro(centro.centro.tipoProcesso?.codigo)
        if (buscarTodosProcessos && layoutView === 'grid' && activeTab !== categoriaCentro) {
          setActiveTab(categoriaCentro)
        }
        // Highlight the row
        setHighlightedEtapa(etapa.id)
        // Scroll to the row after a brief delay to allow expansion
        setTimeout(() => {
          const row = document.querySelector(`[data-etapa-id="${etapa.id}"]`)
          if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 200)
        // Clear highlight after 2.5 seconds
        setTimeout(() => setHighlightedEtapa(null), 2500)
        return
      }
    }
    notifications.show({
      title: 'OS não encontrada',
      message: buscarTodosProcessos
        ? `Nenhuma OS #${numero} encontrada no painel`
        : `Nenhuma OS #${numero} neste processo. Marque "Buscar em todos os processos" para procurar nas demais abas.`,
      color: 'orange',
    })
  }

  // Feature 5a: Criar novo grupo (centro de produção)
  async function criarNovoGrupo() {
    if (!formNovoGrupo.descricao.trim()) {
      notifications.show({ title: 'Erro', message: 'Informe o nome do grupo', color: 'red' })
      return
    }
    if (!formNovoGrupo.tipo) {
      notifications.show({ title: 'Erro', message: 'Selecione o Tipo de Processo', color: 'red' })
      return
    }
    const descricao = formNovoGrupo.descricao.trim()
    // Verificar se já existe grupo com mesma descrição
    const grupoExistente = painel?.centros?.find((c: any) =>
      c.centro.descricao.toLowerCase() === descricao.toLowerCase()
    )
    if (grupoExistente) {
      notifications.show({ title: 'Grupo já existe', message: `Já existe um grupo "${descricao}"`, color: 'orange' })
      return
    }
    try {
      await api.post('/centros-producao', {
        codigo: descricao.substring(0, 20).toUpperCase().replace(/\s+/g, '_'),
        descricao,
        tipo: 'MAQUINA',
        tipoProcessoId: formNovoGrupo.tipo,
        status: true,
      })
      notifications.show({ title: 'Grupo criado', message: `"${descricao}" criado com sucesso`, color: 'green' })
      setModalNovoGrupo(false)
      setFormNovoGrupo({ descricao: '', tipo: '' })
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao criar grupo', color: 'red' })
    }
  }

  // Requisição de Corte (RC) — cria e, opcionalmente, abre o PDF da 1ª via.
  // Converte os campos numéricos (string do form) para número; vazio = omitido.
  async function salvarRc(imprimir: boolean) {
    if (!formRc.requisitante.trim() || !formRc.fabricanteCartao.trim() || !formRc.nomeProduto.trim() || !formRc.nomeServico.trim()) {
      notifications.show({ title: 'Campos obrigatórios', message: 'Preencha Requisitante, Fabricante/Cartão, Nome do Produto e Nome do Serviço.', color: 'orange' })
      return
    }
    setSalvandoRc(true)
    try {
      const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')))
      const int = (v: string) => (v.trim() === '' ? undefined : Math.round(Number(v.replace(/\./g, '').replace(',', '.'))))
      const payload = {
        centroProducaoId: modalRc?.centroId,
        dataSolicitacao: formRc.dataSolicitacao || undefined,
        dataCorte: formRc.dataCorte || undefined,
        requisitante: formRc.requisitante.trim(),
        fabricanteCartao: formRc.fabricanteCartao.trim(),
        fornecedor: formRc.fornecedor.trim() || undefined,
        larguraBobinaCm: num(formRc.larguraBobinaCm),
        gramaturaG: num(formRc.gramaturaG),
        tamanhoCorteCm: num(formRc.tamanhoCorteCm),
        formatoCorte: formRc.formatoCorte.trim() || undefined,
        qtdFolhasCortadeira: int(formRc.qtdFolhasCortadeira),
        textoGuilhotina: formRc.textoGuilhotina.trim() || undefined,
        qtdFolhasGuilhotina: int(formRc.qtdFolhasGuilhotina),
        nomeProduto: formRc.nomeProduto.trim(),
        nomeServico: formRc.nomeServico.trim(),
        pesoKg: num(formRc.pesoKg),
        instrucoesRefile: formRc.instrucoesRefile.trim() || undefined,
        guilhotinaDestinoId: formRcGuilhotinaId || undefined,
      }
      const res = await api.post('/pcp/requisicoes-corte', payload)
      const rc = res.data
      const centroDaRc = modalRc?.centroId
      notifications.show({ title: 'RC criada', message: `Requisição de corte Nº ${rc.numero} salva.`, color: 'green' })
      setModalRc(null)
      setFormRc(formRcInicial)
      // Aparece imediatamente (sem refresh): adiciona a RC ao FIM da fila
      // SÓ do grupo onde foi criada, no mesmo formato do painel.
      const rcPainel = {
        id: rc.id, numero: rc.numero, status: rc.status, centroProducaoId: rc.centroProducaoId, posicaoFila: rc.posicaoFila,
        requisitante: rc.requisitante, fabricanteCartao: rc.fabricanteCartao,
        nomeProduto: rc.nomeProduto, nomeServico: rc.nomeServico, formatoCorte: rc.formatoCorte,
        gramaturaG: rc.gramaturaG != null ? Number(rc.gramaturaG) : null,
        larguraBobinaCm: rc.larguraBobinaCm != null ? Number(rc.larguraBobinaCm) : null,
        tamanhoCorteCm: rc.tamanhoCorteCm != null ? Number(rc.tamanhoCorteCm) : null,
        qtdFolhasCortadeira: rc.qtdFolhasCortadeira,
        pesoKg: rc.pesoKg != null ? Number(rc.pesoKg) : null,
        dataSolicitacao: rc.dataSolicitacao,
        guilhotinaDestinoId: rc.guilhotinaDestinoId ?? null,
      }
      setPainel((prev: any) => {
        if (!prev) return prev
        return { ...prev, centros: prev.centros.map((c: any) =>
          c.centro.id === centroDaRc
            ? { ...c, requisicoesCorte: [...(c.requisicoesCorte || []), rcPainel] }
            : c
        ) }
      })
      if (imprimir) {
        try {
          const pdf = await api.get(`/pcp/requisicoes-corte/${rc.id}/pdf`, { responseType: 'blob' })
          const url = URL.createObjectURL(new Blob([pdf.data], { type: 'application/pdf' }))
          window.open(url, '_blank')
        } catch {
          notifications.show({ title: 'PDF', message: 'RC salva, mas falhou ao gerar o PDF.', color: 'orange' })
        }
      }
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar a RC', color: 'red' })
    } finally {
      setSalvandoRc(false)
    }
  }

  // Reimprime o PDF de uma RC já criada (abre em nova aba).
  async function reimprimirRc(rcId: string) {
    try {
      const pdf = await api.get(`/pcp/requisicoes-corte/${rcId}/pdf`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([pdf.data], { type: 'application/pdf' }))
      window.open(url, '_blank')
    } catch {
      notifications.show({ title: 'PDF', message: 'Falha ao gerar o PDF da RC.', color: 'orange' })
    }
  }

  // Atualiza/remove uma RC no estado local (todos os cards CORTADEIRA), sem
  // recarregar o painel inteiro. `patch=null` remove a RC da fila.
  function atualizarRcLocal(rcId: string, patch: Record<string, any> | null) {
    setPainel((prev: any) => {
      if (!prev) return prev
      return { ...prev, centros: prev.centros.map((c: any) => {
        if (!c.requisicoesCorte?.length) return c
        const requisicoesCorte = patch === null
          ? c.requisicoesCorte.filter((rc: any) => rc.id !== rcId)
          : c.requisicoesCorte.map((rc: any) => rc.id === rcId ? { ...rc, ...patch } : rc)
        return { ...c, requisicoesCorte }
      }) }
    })
  }

  // Renderiza os botões de ação de uma RC conforme a FASE:
  // - ABERTA/EM_CORTE (na Cortadeira): iniciar corte / reimprimir / concluir
  //   corte (vai p/ guilhotina) / excluir.
  // - EM_GUILHOTINA (na Guilhotina destino): iniciar refile / concluir refile
  //   / reimprimir. (Não exclui da guilhotina — volta pela cortadeira.)
  function acoesRc(etapa: any) {
    // Estágio (CORTE|GUILHOTINA) agora vem do backend derivado das datas — o
    // status é EM_PRODUCAO em ambos. Fallback para o status antigo (compat.).
    const estagio = etapa.estagio ?? (etapa.status === 'EM_GUILHOTINA' ? 'GUILHOTINA' : 'CORTE')
    const corteIniciado = !!etapa.dataInicioCorte || etapa.status === 'EM_CORTE'
    if (estagio === 'GUILHOTINA') {
      return (
        <Group gap={4} wrap="nowrap">
          {!etapa.dataInicioGuilhotina && (
            <ActionIcon size="sm" variant="light" color="blue" onClick={() => iniciarGuilhotinaRc(etapa.id, etapa.numero)} title="Iniciar refile (guilhotina)">
              <IconPlayerPlay size={14} />
            </ActionIcon>
          )}
          {etapa.dataInicioGuilhotina && <Badge color="orange" size="xs">EM REFILE</Badge>}
          <ActionIcon size="sm" variant="light" color="teal" onClick={() => reimprimirRc(etapa.id)} title="Reimprimir">
            <IconPrinter size={14} />
          </ActionIcon>
          <ActionIcon size="sm" variant="light" color="green" onClick={() => concluirGuilhotinaRc(etapa.id, etapa.numero)} title="Concluir refile (finaliza a RC)">
            <IconCheck size={14} />
          </ActionIcon>
        </Group>
      )
    }
    // CORTE (na Cortadeira)
    return (
      <Group gap={4} wrap="nowrap">
        {!corteIniciado && (
          <ActionIcon size="sm" variant="light" color="blue" onClick={() => iniciarRc(etapa.id, etapa.numero)} title="Iniciar corte">
            <IconPlayerPlay size={14} />
          </ActionIcon>
        )}
        <ActionIcon size="sm" variant="light" color="teal" onClick={() => reimprimirRc(etapa.id)} title="Reimprimir">
          <IconPrinter size={14} />
        </ActionIcon>
        <ActionIcon size="sm" variant="light" color="green" onClick={() => concluirRc(etapa.id, etapa.numero, !!etapa.guilhotinaDestinoId)} title="Concluir corte">
          <IconCheck size={14} />
        </ActionIcon>
        <ActionIcon size="sm" variant="light" color="red" onClick={() => excluirRc(etapa.id, etapa.numero)} title="Excluir">
          <IconX size={14} />
        </ActionIcon>
      </Group>
    )
  }

  // Carrega o painel SILENCIOSAMENTE (sem loading global) — usado quando uma
  // RC muda de card (ex.: sai da Cortadeira e aparece na Guilhotina destino).
  async function recarregarPainelSilencioso() {
    try { const { data } = await api.get('/pcp/programacao/painel'); setPainel(data) } catch {}
  }

  // Lista de centros do tipo GUILHOTINA (para escolher o destino da RC).
  function centrosGuilhotina(): Array<{ value: string; label: string }> {
    const centros = (painel?.centros || []).filter((c: any) =>
      /guilhotina/i.test(c.centro.tipoProcesso?.codigo || '') || /guilhotina/i.test(c.centro.descricao || ''),
    )
    return centros.map((c: any) => ({ value: c.centro.id, label: c.centro.descricao }))
  }

  // Guilhotina DEFAULT da RC = "Guilhotina Tigger" (ou Trigger), se existir no
  // cadastro. Usada como valor inicial no formulário de nova RC.
  function guilhotinaDefaultId(): string | null {
    const g = (painel?.centros || []).find((c: any) => /tigger|trigger/i.test(c.centro.descricao || ''))
    return g?.centro.id ?? null
  }

  // Conclui o CORTE de uma RC. Se a RC tem guilhotina destino, ela PASSA para
  // a fila dessa guilhotina (recarrega silencioso para reposicionar o card).
  // Sem guilhotina destino, sai da fila (fluxo legado). Sem refresh global.
  async function concluirRc(rcId: string, numero: string, temGuilhotina: boolean) {
    try {
      await api.patch(`/pcp/requisicoes-corte/${rcId}/concluir`)
      if (temGuilhotina) {
        notifications.show({ title: 'Corte concluído', message: `RC ${numero} enviada para a guilhotina.`, color: 'green' })
        await recarregarPainelSilencioso()
      } else {
        notifications.show({ title: 'RC concluída', message: `Requisição ${numero} marcada como cortada.`, color: 'green' })
        atualizarRcLocal(rcId, null)
      }
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao concluir a RC', color: 'red' })
    }
  }

  // Inicia o REFILE na guilhotina (registra início). RC continua no card.
  async function iniciarGuilhotinaRc(rcId: string, numero: string) {
    try {
      await api.patch(`/pcp/requisicoes-corte/${rcId}/iniciar-guilhotina`)
      notifications.show({ title: 'Refile iniciado', message: `RC ${numero} em guilhotina.`, color: 'blue' })
      atualizarRcLocal(rcId, { dataInicioGuilhotina: new Date().toISOString() })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao iniciar o refile', color: 'red' })
    }
  }

  // Conclui o REFILE na guilhotina — RC vira CONCLUIDA e sai da fila.
  async function concluirGuilhotinaRc(rcId: string, numero: string) {
    try {
      await api.patch(`/pcp/requisicoes-corte/${rcId}/concluir-guilhotina`)
      notifications.show({ title: 'RC finalizada', message: `Requisição ${numero} concluída na guilhotina.`, color: 'green' })
      atualizarRcLocal(rcId, null)
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao concluir o refile', color: 'red' })
    }
  }

  // Feature 5b: Buscar OP para adicionar manualmente
  async function buscarOpParaAdicionar() {
    if (!formAdicionarOS.opNumero) return
    setBuscandoOp(true)
    setOpEncontrada(null)
    try {
      const res = await api.get('/ordens-producao', { params: { search: String(formAdicionarOS.opNumero), limit: 1 } })
      const ops = res.data.data || res.data || []
      if (ops.length > 0) {
        setOpEncontrada(ops[0])
      } else {
        notifications.show({ title: 'OP não encontrada', message: `Nenhuma OP #${formAdicionarOS.opNumero}`, color: 'orange' })
      }
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: 'Falha ao buscar OP', color: 'red' })
    } finally { setBuscandoOp(false) }
  }

  async function confirmarAdicionarOS() {
    // Guarda contra duplo clique/duplo submit — sem isso, cliques rápidos
    // repetidos no botão (ou double-submit de rede) criavam duas etapas
    // idênticas para a mesma OP no mesmo centro (bug real encontrado na
    // OP 2898, grupo "Serviços Manuais - Produção").
    if (!modalAdicionarOS || !formAdicionarOS.opNumero || salvandoAdicionarOS) return
    setSalvandoAdicionarOS(true)
    try {
      await api.post('/pcp/etapas/adicionar-manual', {
        opNumero: formAdicionarOS.opNumero,
        centroProducaoId: modalAdicionarOS.centroId,
        descricao: formAdicionarOS.descricao || undefined,
      })
      notifications.show({ title: 'OS adicionada', message: `OP #${formAdicionarOS.opNumero} adicionada à fila`, color: 'green' })
      setModalAdicionarOS(null)
      setFormAdicionarOS({ opNumero: 0, descricao: '' })
      setOpEncontrada(null)
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao adicionar OS', color: 'red' })
    } finally {
      setSalvandoAdicionarOS(false)
    }
  }

  // OP Avulsa — carrega produtos/clientes disponíveis para o modo "livre"
  function carregarProdutosEClientes() {
    if (produtosDisponiveis.length === 0) {
      api.get('/produtos', { params: { limit: 200, status: 'true' } })
        .then((res) => setProdutosDisponiveis((res.data.data || res.data || []).map((p: any) => ({ value: p.id, label: `${p.codigo} - ${p.nome}` }))))
        .catch(() => {})
    }
    if (clientesDisponiveis.length === 0) {
      // Combina cadastro formal + nomes extraídos de OPs (a maioria não tem
      // cliente cadastrado, só o nome em texto vindo do PDF importado)
      api.get('/ordens-producao/clientes-distintos')
        .then((res) => setClientesDisponiveis((res.data.data || []).map((c: any) => ({ value: c.nome, label: c.nome, clienteId: c.clienteId }))))
        .catch(() => {})
    }
  }

  // OP Avulsa — modo "herdar": busca a OP de origem pelo número, para copiar produto/cliente
  async function buscarOpOrigemAvulsa() {
    if (!formAvulsaOrigem.opNumero) return
    setBuscandoOpOrigem(true)
    setOpOrigemEncontrada(null)
    try {
      const res = await api.get('/ordens-producao', { params: { numero: formAvulsaOrigem.opNumero, limit: 1 } })
      const ops = res.data.data || res.data || []
      if (ops.length > 0) {
        setOpOrigemEncontrada(ops[0])
      } else {
        notifications.show({ title: 'OP não encontrada', message: `Nenhuma OP #${formAvulsaOrigem.opNumero}`, color: 'orange' })
      }
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: 'Falha ao buscar OP', color: 'red' })
    } finally { setBuscandoOpOrigem(false) }
  }

  function fecharModalAdicionarOS() {
    setModalAdicionarOS(null)
    setTabAdicionarOS('existente')
    setModoAvulsa('herdar')
    setFormAdicionarOS({ opNumero: 0, descricao: '' })
    setOpEncontrada(null)
    setFormAvulsaOrigem({ opNumero: 0, quantidade: 0, descricao: '' })
    setOpOrigemEncontrada(null)
    setFormAvulsaLivre({ produtoId: null, produtoNome: null, clienteId: null, clienteNome: null, quantidade: 0, descricao: '' })
  }

  // OP Avulsa — cria a OP (AV-1, AV-2...) já na fila do centro, herdando de
  // uma OP existente ou com produto/cliente escolhidos livremente
  async function confirmarAdicionarAvulsa() {
    if (!modalAdicionarOS) return

    const quantidade = modoAvulsa === 'herdar' ? formAvulsaOrigem.quantidade : formAvulsaLivre.quantidade
    if (!quantidade || quantidade <= 0) {
      notifications.show({ title: 'Informe a quantidade', message: 'Quantidade deve ser maior que zero', color: 'orange' })
      return
    }
    if (modoAvulsa === 'herdar' && !opOrigemEncontrada) {
      notifications.show({ title: 'Busque a OP de origem', message: 'Informe o número e clique em Buscar', color: 'orange' })
      return
    }

    const produtoId = modoAvulsa === 'herdar' ? opOrigemEncontrada?.produtoId : formAvulsaLivre.produtoId
    const clienteId = modoAvulsa === 'herdar' ? opOrigemEncontrada?.clienteId : formAvulsaLivre.clienteId
    // Nome livre do cliente: no modo "herdar", a OP de origem pode não ter
    // clienteId real, só o nome extraído do PDF (clienteNome computado pelo
    // backend); no modo "livre", vem do Autocomplete digitado.
    const clienteNomeLivre = modoAvulsa === 'herdar'
      ? (!clienteId ? opOrigemEncontrada?.clienteNome : undefined)
      : (!clienteId ? formAvulsaLivre.clienteNome : undefined)
    // Nome livre do produto: só existe no modo "livre" quando o usuário
    // digitou um texto que não corresponde a nenhum produto cadastrado.
    const produtoNomeLivre = modoAvulsa === 'livre' && !produtoId ? formAvulsaLivre.produtoNome : undefined
    const descricao = modoAvulsa === 'herdar' ? formAvulsaOrigem.descricao : formAvulsaLivre.descricao

    setSalvandoAvulsa(true)
    try {
      const res = await api.post('/pcp/etapas/adicionar-avulsa', {
        centroProducaoId: modalAdicionarOS.centroId,
        produtoId: produtoId || undefined,
        produtoNomeLivre: produtoNomeLivre || undefined,
        clienteId: clienteId || undefined,
        clienteNomeLivre: clienteNomeLivre || undefined,
        quantidade,
        descricao: descricao || undefined,
      })
      notifications.show({ title: 'OP avulsa criada', message: `${res.data.referenciaAvulsa} adicionada à fila`, color: 'green' })
      fecharModalAdicionarOS()
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao criar OP avulsa', color: 'red' })
    } finally { setSalvandoAvulsa(false) }
  }

  // OP Avulsa — exclui a qualquer momento (sem as restrições de OP normal)
  async function excluirOpAvulsa(opId: string, referencia: string) {
    if (!confirm(`Excluir a OP avulsa ${referencia}? Esta ação não pode ser desfeita.`)) return
    try {
      await api.delete(`/pcp/ordens-avulsas/${opId}`)
      notifications.show({ title: 'OP avulsa excluída', message: referencia, color: 'green' })
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao excluir', color: 'red' })
    }
  }

  function imprimirRelatorio() {
    if (!painel) return
    const centrosParaImprimir = centrosFiltrados.filter((c: any) => c.etapas.length > 0)
    if (centrosParaImprimir.length === 0) {
      notifications.show({ title: 'Nada para imprimir', message: 'Nenhuma OS encontrada nos filtros atuais', color: 'orange' })
      return
    }

    // Mapa de coluna → { header, align, render }
    const colDefs: Record<string, { header: string; align?: string; render: (e: any) => string }> = {
      os: { header: 'OS', render: (e) => `<td class="bold">${e.opNumero}</td>` },
      cliente: { header: 'Cliente', render: (e) => `<td>${e.clienteNome || '—'}</td>` },
      produto: { header: 'Produto', render: (e) => `<td>${e.produtoNome || '—'}</td>` },
      tipoOp: { header: 'Tipo OP', render: (e) => `<td>${e.tipoOp || '—'}</td>` },
      quantidade: { header: 'Qtd', align: 'right', render: (e) => `<td class="right">${e.quantidade?.toLocaleString('pt-BR') || '—'}</td>` },
      // Mesma regra da tela: o plano (frente/costa, componente) tem prioridade.
      tiragem: { header: 'Tiragem', align: 'right', render: (e) => { const t = e.plano?.tiragem ?? e.tiragem; return `<td class="right">${t ? t.toLocaleString('pt-BR') : '—'}</td>` } },
      produzida: { header: 'Produzida', align: 'right', render: (e) => `<td class="right">${e.quantidadeProduzida > 0 ? e.quantidadeProduzida.toLocaleString('pt-BR') : '—'}</td>` },
      previsaoConclusao: { header: 'Prev. Conclusão', render: (e) => `<td>${e.dataPrevisaoConclusao ? new Date(e.dataPrevisaoConclusao).toLocaleDateString('pt-BR') : '—'}</td>` },
      tipoColagem: { header: 'Tipo Colagem', render: (e) => `<td>${e.tipoColagem || '—'}</td>` },
      enviado: { header: 'Enviado', render: (e) => `<td>${e.enviado?.display || '—'}</td>` },
      entrega: { header: 'Entrega', render: (e) => `<td>${e.dataEntrega ? new Date(e.dataEntrega).toLocaleDateString('pt-BR') : '—'}</td>` },
      // ACOPLAGEM: exibe o MICRO (material/formato/gramatura do microondulado),
      // não o cartão — pedido do Caio. `_acoplagem` é marcado por etapa abaixo.
      // Fallback ao cartão quando a OP não tem item de micro.
      material: { header: 'Material/Cartão', render: (e) => `<td>${(e._acoplagem && e.materialMicro) || e.plano?.material || e.materialPrincipal || '—'}</td>` },
      gramatura: { header: 'Gramatura', render: (e) => `<td>${(e._acoplagem && e.gramaturaMicro) || e.plano?.gramatura || e.gramatura || '—'}</td>` },
      formato: { header: 'Formato', render: (e) => `<td>${(e._acoplagem && e.formatoMicro) || e.plano?.formato || e.formato || '—'}</td>` },
      matriz: { header: 'Matriz', render: (e) => `<td>${e.matriz || '—'}</td>` },
      cores: { header: 'Cores', align: 'center', render: (e) => `<td class="center">${e.qtdCores || '—'}</td>` },
      pantone01: { header: 'Pantone 1', render: (e) => `<td>${e.pantone01 || '—'}</td>` },
      pantone02: { header: 'Pantone 2', render: (e) => `<td>${e.pantone02 || '—'}</td>` },
      pantone03: { header: 'Pantone 3', render: (e) => `<td>${e.pantone03 || '—'}</td>` },
      kg: { header: 'KG', align: 'right', render: (e) => { const k = e.plano?.pesoKg ?? e.pesoKg; return `<td class="right">${k ? k.toLocaleString('pt-BR') : '—'}</td>` } },
      prioridade: { header: 'Prioridade', render: (e) => `<td>${e.prioridade || '—'}</td>` },
      observacao: { header: 'Acompanhamento', render: (e) => `<td>${e.observacaoOperador || '—'}</td>` },
    }

    let html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Programação de Produção</title>
    <style>
      body { font-family: Arial, sans-serif; font-size: 11px; margin: 10mm; }
      h1 { text-align: center; font-size: 16px; margin: 0 0 5px; text-transform: uppercase; }
      h2 { text-align: center; font-size: 14px; margin: 20px 0 8px; font-weight: bold; border-bottom: 2px solid #000; padding-bottom: 4px; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
      th { background: #f0f0f0; border: 1px solid #ccc; padding: 3px 5px; font-size: 10px; text-align: left; white-space: nowrap; }
      td { border: 1px solid #ddd; padding: 3px 5px; font-size: 10px; vertical-align: top; }
      .total-row { font-weight: bold; background: #ffffcc; }
      .total-row td { border-top: 2px solid #000; }
      .right { text-align: right; }
      .center { text-align: center; }
      .bold { font-weight: bold; }
      @media print { @page { size: landscape; margin: 8mm; } }
    </style></head><body>`

    centrosParaImprimir.forEach((centro: any) => {
      const tipoProcessoCodigo = centro.centro.tipoProcesso?.codigo || 'outros'
      const colunas = getColunasParaProcesso(tipoProcessoCodigo)
      // Marca cada etapa com a flag de ACOPLAGEM para as colunas material/
      // gramatura/formato usarem o MICRO em vez do cartão (pedido do Caio).
      const isAcoplagem = String(tipoProcessoCodigo).toUpperCase() === 'ACOPLAGEM'
      for (const e of centro.etapas) e._acoplagem = isAcoplagem

      html += `<h2>${centro.centro.descricao.toUpperCase()}</h2>`
      html += `<table><thead><tr>`
      for (const colId of colunas) {
        const def = colDefs[colId]
        if (!def) continue
        const alignClass = def.align === 'right' ? ' class="right"' : def.align === 'center' ? ' class="center"' : ''
        html += `<th${alignClass}>${def.header}</th>`
      }
      html += `</tr></thead><tbody>`

      let totalTiragem = 0
      for (const e of centro.etapas) {
        totalTiragem += (e.plano?.tiragem ?? e.tiragem ?? 0)
        html += `<tr>`
        for (const colId of colunas) {
          const def = colDefs[colId]
          if (!def) continue
          html += def.render(e)
        }
        html += `</tr>`
      }

      // Linha de total (tiragem, se a coluna estiver ativa)
      const idxTiragem = colunas.indexOf('tiragem')
      if (idxTiragem >= 0) {
        html += `<tr class="total-row">`
        for (let i = 0; i < colunas.length; i++) {
          if (i === idxTiragem) {
            html += `<td class="right">${totalTiragem.toLocaleString('pt-BR')}</td>`
          } else if (i === idxTiragem - 1) {
            html += `<td class="right">Total:</td>`
          } else {
            html += `<td></td>`
          }
        }
        html += `</tr>`
      }

      html += `</tbody></table>`
      html += `<div style="font-size:9px;color:#666;margin-top:2px;">${centro.etapas.length} OS(s) pendentes</div>`
    })

    html += `<div style="margin-top:20px;font-size:9px;color:#999;text-align:center;">Impresso em ${new Date().toLocaleString('pt-BR')}</div>`
    html += '</body></html>'

    const printWindow = window.open('', '_blank')
    if (printWindow) {
      printWindow.document.write(html)
      printWindow.document.close()
      setTimeout(() => {
        printWindow.print()
        printWindow.close()
      }, 500)
    }
  }

  if (loading) return <Center py="xl"><Loader /></Center>
  if (!painel) return <Text c="red" ta="center">Erro ao carregar painel</Text>

  // Filtra itens aguardandoCartao pelo tipoMaquina da primeira etapa conforme
  // aba ativa. No layout Detalhado, activeTab fica travado em 'todos' (a
  // categorização por aba passa a ser feita dentro do próprio painel de
  // detalhe, por OP selecionada) — mantido aqui só para esse caso.
  const aguardandoCartaoFiltrado = (painel.aguardandoCartao || []).filter((item: any) => {
    if (layoutView === 'detalhado') return true
    return getCategoriaCentro(item.tipoProcessoCodigo) === activeTab
  })
  const mostrarAguardandoCartao = aguardandoCartaoFiltrado.length > 0

  // No layout grid, normalmente só os centros da aba (processo) ativa são
  // exibidos. Mas quando há uma busca ativa E o usuário marcou "Buscar em
  // todos os processos", ignoramos o filtro de aba para procurar em todos os
  // Tipos de Processo.
  const buscarEmTodos = buscarTodosProcessos && !!busca
  const centrosFiltrados = (layoutView === 'detalhado' || buscarEmTodos
    ? painel.centros
    : painel.centros.filter((c: any) => getCategoriaCentro(c.centro.tipoProcesso?.codigo) === activeTab)
  ).filter((c: any) => {
    if (filtroGrupo) return c.centro.id === filtroGrupo
    return true
  }).map((c: any) => {
    let etapas = c.etapas
    if (busca) {
      const buscaLower = busca.toLowerCase()
      etapas = etapas.filter((e: any) =>
        String(e.opNumero).includes(busca) ||
        e.descricao?.toLowerCase().includes(buscaLower) ||
        e.observacoes?.toLowerCase().includes(buscaLower) ||
        e.materialPrincipal?.toLowerCase().includes(buscaLower) ||
        e.clienteNome?.toLowerCase().includes(buscaLower) ||
        e.produtoNome?.toLowerCase().includes(buscaLower)
      )
    }
    if (filtroStatus) {
      etapas = etapas.filter((e: any) => e.status === filtroStatus)
    }
    if (filtroPrioridade) {
      etapas = etapas.filter((e: any) => e.prioridade === filtroPrioridade)
    }
    if (filtroDataRange[0]) {
      etapas = etapas.filter((e: any) => e.dataEntrega && new Date(e.dataEntrega) >= filtroDataRange[0]!)
    }
    if (filtroDataRange[1]) {
      etapas = etapas.filter((e: any) => e.dataEntrega && new Date(e.dataEntrega) <= filtroDataRange[1]!)
    }
    return { ...c, etapas }
  }).filter((c: any) => {
    // Só ocultar grupos vazios quando há filtro de busca/status/prioridade/data ativo
    if (busca || filtroStatus || filtroPrioridade || filtroGrupo || filtroDataRange[0] || filtroDataRange[1]) {
      return c.etapas.length > 0
    }
    return true // Sem filtro: mostrar todos os grupos (inclusive vazios)
  })

  // Nome do processo (aba) atualmente selecionado, exibido no título. No
  // layout Detalhado não há aba única, então fica vazio.
  const processoAtivoNome = layoutView === 'detalhado'
    ? ''
    : (tiposProcesso.find((t: any) => t.codigo.toLowerCase() === activeTab)?.descricao || '')

  return (
    <Stack gap="md">
      <Title order={3}>
        {processoAtivoNome || 'Painel Operacional — Programação por Centro'}
        {busca.trim() && (
          <Text component="span" c="blue" inherit>
            {' '}(Filtrado por "{busca.trim()}"{buscarEmTodos ? ' — todos os processos' : ''})
          </Text>
        )}
      </Title>
      <Text size="sm" c="dimmed">Controle em tempo real: inicie, aponte produção, registre paradas e conclua etapas.</Text>

      {/* Legenda de cores — mesmo código de cores usado em getRowBackground,
          válido para os dois layouts (Grid e Detalhado). As cores de status
          podem ser desabilitadas em Configuração PCP (usaCoresStatus) — a de
          OP Avulsa é sempre exibida, independente dessa flag. */}
      <Group gap="md" wrap="wrap">
        {usaCoresStatus && (
          <>
            <Group gap={6} wrap="nowrap"><Box style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--mantine-color-gray-light)', border: '1px solid var(--mantine-color-gray-5)' }} /><Text size="xs" c="dimmed">Pendente</Text></Group>
            <Group gap={6} wrap="nowrap"><Box style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--mantine-color-yellow-light)', border: '1px solid var(--mantine-color-yellow-6)' }} /><Text size="xs" c="dimmed">Em andamento</Text></Group>
            <Group gap={6} wrap="nowrap"><Box style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--mantine-color-orange-light)', border: '1px solid var(--mantine-color-orange-6)' }} /><Text size="xs" c="dimmed">Pausada</Text></Group>
            <Group gap={6} wrap="nowrap"><Box style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--mantine-color-green-light)', border: '1px solid var(--mantine-color-green-6)' }} /><Text size="xs" c="dimmed">Concluída</Text></Group>
            <Group gap={6} wrap="nowrap"><Box style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--mantine-color-red-light)', border: '1px solid var(--mantine-color-red-6)' }} /><Text size="xs" c="dimmed">Atrasada</Text></Group>
          </>
        )}
        <Group gap={6} wrap="nowrap"><Box style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--mantine-color-pink-light)', border: '1px solid var(--mantine-color-pink-6)' }} /><Text size="xs" c="dimmed">OP Avulsa</Text></Group>
      </Group>

      <Group justify="space-between" align="flex-end">
        {/* No layout Detalhado, o filtro por estágio passa a ser feito DENTRO
            do painel de detalhe (abas Cortadeira/Impressão/Acabamento por OP
            selecionada) — as abas do topo ficam redundantes e são ocultadas
            (centrosFiltrados usa layoutView, não activeTab, nesse caso). Ao
            voltar para o Grid, as abas voltam a aparecer, mantendo a última
            aba selecionada. */}
        {layoutView === 'grid' ? (
          <Tabs value={activeTab} onChange={(value) => setActiveTab(value || tiposProcesso[0]?.codigo.toLowerCase() || 'outros')} style={{ flex: 1 }}>
            <Tabs.List>
              {/* Abas geradas dinamicamente a partir do cadastro Tipo de
                  Processo (PCP → Cadastros → Tipo de Processo), na ordem de
                  posição definida lá — substitui a lista fixa que existia
                  antes no código. */}
              {tiposProcesso.map((tp) => (
                <Tabs.Tab key={tp.id} value={tp.codigo.toLowerCase()}>{tp.descricao}</Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs>
        ) : (
          <div style={{ flex: 1 }} />
        )}
        <SegmentedControl
          size="xs"
          value={layoutView}
          onChange={(v) => {
            const novoValor = v as 'grid' | 'detalhado'
            alterarLayoutView(novoValor)
          }}
          className="no-print"
          data={[
            { value: 'grid', label: (<Group gap={4} wrap="nowrap"><IconLayoutGrid size={14} /><span>Grid</span></Group>) as any },
            { value: 'detalhado', label: (<Group gap={4} wrap="nowrap"><IconListDetails size={14} /><span>Detalhado</span></Group>) as any },
          ]}
        />
        <Button size="xs" variant="light" leftSection={<IconPrinter size={14} />} onClick={() => imprimirRelatorio()} className="no-print">
          Imprimir
        </Button>
        {(minhasPermissoes.isAdmin
          || minhasPermissoes.podeRetornarEtapa === true
          || Object.values(minhasPermissoes.permissoesPorProcesso ?? {}).some((p: any) => p?.podeRetornarEtapa === true)) && (
        <Button
          size="xs"
          variant={mostrarConcluidas ? 'filled' : 'light'}
          color={mostrarConcluidas ? 'green' : 'gray'}
          onClick={() => {
            const novo = !mostrarConcluidas
            setMostrarConcluidas(novo)
            if (novo) carregarConcluidas()
          }}
          className="no-print"
        >
          Concluídas
        </Button>
        )}
        <ActionIcon size="sm" variant="subtle" onClick={() => abrirConfigColunas()} title="Configurar colunas (grid e impressão)" className="no-print">
          <IconSettings size={14} />
        </ActionIcon>
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => {
          // Pre-seleciona o Tipo de Processo correspondente à aba ativa,
          // buscando pelo código (ex: aba 'cortadeira' → tipo com código
          // 'CORTADEIRA'). Se não encontrar (aba 'outros' ou tipo inativo),
          // deixa em branco para seleção manual.
          const tipoDaAba = tiposProcesso.find((t) => t.codigo.toLowerCase() === activeTab)
          setFormNovoGrupo({ descricao: '', tipo: tipoDaAba?.id || '' })
          setModalNovoGrupo(true)
        }}>
          Novo Grupo
        </Button>
      </Group>

      <Group gap="sm" wrap="wrap">
        <TextInput
          placeholder="Localizar OS / Buscar..."
          leftSection={<IconSearch size={16} />}
          value={busca}
          onChange={(e) => setBusca(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') localizarOS() }}
          style={{ flex: 1, minWidth: 200 }}
          size="sm"
        />
        <Checkbox
          label="Buscar em todos os processos"
          checked={buscarTodosProcessos}
          onChange={(e) => setBuscarTodosProcessos(e.currentTarget.checked)}
          size="sm"
          title="Quando desmarcado, a busca considera apenas o processo (aba) selecionado"
        />
        <DatePickerInput
          type="range"
          placeholder="Período entrega"
          value={filtroDataRange}
          onChange={(val) => setFiltroDataRange(val)}
          clearable
          size="sm"
          style={{ minWidth: 220 }}
          valueFormat="DD/MM/YYYY"
        />
        <Select
          placeholder="Status"
          data={[
            { value: 'PENDENTE', label: 'Pendente' },
            { value: 'EM_ANDAMENTO', label: 'Em Andamento' },
            { value: 'PAUSADA', label: 'Pausada' },
          ]}
          value={filtroStatus}
          onChange={setFiltroStatus}
          clearable
          size="sm"
          style={{ minWidth: 140 }}
        />
        <Select
          placeholder="Prioridade"
          data={[
            { value: 'BAIXA', label: 'Baixa' },
            { value: 'NORMAL', label: 'Normal' },
            { value: 'ALTA', label: 'Alta' },
            { value: 'URGENTE', label: 'Urgente' },
          ]}
          value={filtroPrioridade}
          onChange={setFiltroPrioridade}
          clearable
          size="sm"
          style={{ minWidth: 140 }}
        />
        <Select
          placeholder="Grupo"
          data={(painel?.centros || []).map((c: any) => ({ value: c.centro.id, label: c.centro.descricao }))}
          value={filtroGrupo}
          onChange={setFiltroGrupo}
          clearable
          searchable
          size="sm"
          style={{ minWidth: 180 }}
        />
      </Group>

      {layoutView === 'detalhado' ? (
        <VisaoDetalhadaProgramacao
          painel={painel}
          usaCoresStatus={usaCoresStatus}
          centrosFiltrados={centrosFiltrados}
          aguardandoCartaoFiltrado={aguardandoCartaoFiltrado}
          highlightedEtapa={highlightedEtapa}
          editingObs={editingObs}
          setEditingObs={setEditingObs}
          salvarObservacao={salvarObservacao}
          iniciarEtapa={iniciarEtapa}
          abrirFinalizarEtapa={abrirFinalizarEtapa}
          setModalPausar={setModalPausar}
          verPdfOp={verPdfOp}
          reextrairPdf={reextrairPdf}
          setModalMover={setModalMover}
          setModalDesmembrar={setModalDesmembrar}
          setFormDesmembrar={setFormDesmembrar}
          setModalApontar={setModalApontar}
          excluirEtapa={excluirEtapa}
          excluirOpAvulsa={excluirOpAvulsa}
          liberarProducao={liberarProducao}
          reordenarFilaCentro={reordenarFilaCentro}
          abrirAdicionarOS={(centroId, centroDescricao) => { setModalAdicionarOS({ centroId, centroDescricao }); carregarProdutosEClientes() }}
          setModalPostData={setModalPostData}
          alterarPrioridade={alterarPrioridade}
          handleCentroDragEnd={handleCentroDragEnd}
          centroSensors={sensors}
          minhasPermissoes={minhasPermissoes}
        />
      ) : (
      <>
      {/* Seção AGUARDANDO CARTÃO — filtrada por tipoMaquina conforme aba ativa */}
      {mostrarAguardandoCartao && (
        <Card withBorder padding="xs" style={{ borderColor: 'var(--mantine-color-yellow-5)', background: 'var(--mantine-color-yellow-light)' }}>
          <Text fw={700} size="lg" c="orange" mb="xs">AGUARDANDO CARTÃO</Text>
          <Table striped highlightOnHover style={{ minWidth: 800, fontSize: '11px' }}>
            <Table.Thead>
              <Table.Tr style={{ fontSize: '11px' }}>
                <Table.Th>OS</Table.Th>
                <Table.Th>Cliente</Table.Th>
                <Table.Th>Produto</Table.Th>
                <Table.Th>Qtd</Table.Th>
                <Table.Th>Cartão</Table.Th>
                <Table.Th>Gramatura</Table.Th>
                <Table.Th>Formato</Table.Th>
                <Table.Th>KG</Table.Th>
                <Table.Th>Entrega</Table.Th>
                <Table.Th>Acomp.</Table.Th>
                <Table.Th>Ações</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {aguardandoCartaoFiltrado.map((item: any) => (
                <Table.Tr key={item.opNumero}>
                  <Table.Td fw={700}>{item.opNumero}</Table.Td>
                  <Table.Td>{item.cliente || '—'}</Table.Td>
                  <Table.Td>{item.produto || '—'}</Table.Td>
                  <Table.Td>
                    <Text size="sm">{item.quantidade?.toLocaleString('pt-BR')} {item.unidade}</Text>
                    {item.liberacaoParcial && (
                      <Text size="xs" c="green" fw={600} mt={2}>
                        ✓ {item.quantidadeLiberada?.toLocaleString('pt-BR')} liberado ({item.percentualLiberado}%)
                      </Text>
                    )}
                    {item.liberacaoParcial && (
                      <Text size="xs" c="orange">aguardando: {item.quantidade?.toLocaleString('pt-BR')}</Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{item.materialPrincipal || '—'}</Text>
                    {item.bobinas?.length > 0 && (
                      <Stack gap={2} mt={4}>
                        {item.bobinas.map((b: any, i: number) => (
                          <Text key={i} size="xs" c={b.status === 'ENCOMENDADO' ? 'red' : 'green'}>
                            {b.status === 'ENCOMENDADO' ? '⏳' : '✓'} {b.descricao} ({b.kg.toLocaleString('pt-BR')} kg)
                          </Text>
                        ))}
                      </Stack>
                    )}
                  </Table.Td>
                  <Table.Td>{item.gramatura || '—'}</Table.Td>
                  <Table.Td>{item.formato || '—'}</Table.Td>
                  <Table.Td>
                    {item.kgEstoque > 0 && <Text size="xs" c="green">✓ {item.kgEstoque.toLocaleString('pt-BR')} kg estoque</Text>}
                    {item.kgEncomendado > 0 && <Text size="xs" c="red">⏳ {item.kgEncomendado.toLocaleString('pt-BR')} kg encomendado</Text>}
                  </Table.Td>
                  <Table.Td>{item.dataEntrega ? new Date(item.dataEntrega).toLocaleDateString('pt-BR') : '—'}</Table.Td>
                  <Table.Td style={{ minWidth: 150, ...(item.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() ? { background: '#2dd4a8', borderRadius: 2 } : {}) }}>
                    {editingObs?.id === item.id ? (
                      <TextInput
                        size="xs"
                        value={editingObs.value}
                        onChange={(e) => setEditingObs({ id: item.id, value: e.currentTarget.value })}
                        onBlur={() => salvarObservacao(item.id, editingObs.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') salvarObservacao(item.id, editingObs.value); if (e.key === 'Escape') setEditingObs(null) }}
                        autoFocus
                        placeholder="Acompanhamento..."
                      />
                    ) : (
                      <Text
                        size="sm"
                        style={{ cursor: 'pointer', minHeight: 20 }}
                        onClick={() => setEditingObs({ id: item.id, value: item.observacaoOperador || '' })}
                        c={item.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() ? 'white' : 'dimmed'}
                        fw={item.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() ? 600 : undefined}
                      >
                        {item.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() || 'Clique para editar'}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Button size="compact-xs" color="green" variant="light" onClick={() => liberarProducao(item.opId)}>
                        Cartão Recebido
                      </Button>
                      {/* R8 — "Liberar p/ corte" só para gestão (ADMIN/SUPERVISOR/
                          SUPER_ADMIN). OPERADOR não vê. Quando já liberado, mostra
                          o selo em vez do botão. */}
                      {item.cartaoLiberadoEm ? (
                        <Badge size="xs" color="teal" variant="light">Liberado p/ corte</Badge>
                      ) : (perfilUsuario === 'SUPER_ADMIN' || perfilUsuario === 'ADMIN' || perfilUsuario === 'SUPERVISOR') ? (
                        <Button size="compact-xs" color="teal" variant="filled" onClick={() => liberarCartaoGestao(item.opId)}>
                          Liberar p/ corte
                        </Button>
                      ) : null}
                      <ActionIcon color="gray" variant="light" size="sm" onClick={() => verPdfOp(item.opId)} title="Ver PDF">
                        <IconFileText size={14} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Text size="xs" c="dimmed" mt="xs">OPs com material (cartão/bobina) marcado como "encomendado" no PDF da OS</Text>
        </Card>
      )}

      {/* Indicador de salvamento da reordenação de centros */}
      {ordenacaoMutation.isPending && (
        <Group gap="xs" justify="center">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">Salvando ordem...</Text>
        </Group>
      )}

      {/* Barra de ações em lote (aparece quando há etapas selecionadas) */}
      {selectedEtapas.size > 0 && (
        <Card withBorder padding="xs" mb="sm" style={{ background: 'var(--mantine-color-blue-light)', position: 'sticky', top: 0, zIndex: 10 }}>
          <Group justify="space-between">
            <Group gap="sm">
              <Text size="sm" fw={600}>{selectedEtapas.size} etapa(s) selecionada(s)</Text>
              <Button size="compact-xs" variant="subtle" onClick={limparSelecao}>Limpar</Button>
            </Group>
            <Group gap="xs">
              <Button size="compact-xs" color="green" loading={acaoLoteLoading} onClick={acaoLoteIniciar}>
                Iniciar
              </Button>
              <Button size="compact-xs" color="teal" loading={acaoLoteLoading} onClick={acaoLoteFinalizar}>
                Finalizar
              </Button>
              <Button size="compact-xs" color="blue" loading={acaoLoteLoading} onClick={() => setModalMoverLote(true)}>
                Mover p/ Grupo
              </Button>
              <Button size="compact-xs" color="grape" loading={acaoLoteLoading} onClick={() => setModalMoverPosicao(true)}>
                Mover p/ Posição
              </Button>
              <Button size="compact-xs" color="cyan" loading={acaoLoteLoading} onClick={acaoLoteReextrair}>
                Re-extrair PDF
              </Button>
            </Group>
          </Group>
        </Card>
      )}

      {/* Painel de etapas concluídas (por processo/aba ativa) */}
      {mostrarConcluidas && (
        <Card withBorder padding="md" mb="md">
          <Group justify="space-between" mb="sm">
            <Text fw={600} size="sm">Etapas Concluídas — {tiposProcesso.find((t: any) => t.codigo.toLowerCase() === activeTab)?.descricao || activeTab}</Text>
            <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setMostrarConcluidas(false)}>Fechar</Button>
          </Group>
          {loadingConcluidas ? (
            <Center py="md"><Loader size="sm" /></Center>
          ) : etapasConcluidas.length === 0 ? (
            <Text size="sm" c="dimmed" ta="center" py="md">Nenhuma etapa concluída encontrada para este processo</Text>
          ) : (
            <Table striped highlightOnHover fontSize="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>OS</Table.Th>
                  <Table.Th>Cliente</Table.Th>
                  <Table.Th>Produto</Table.Th>
                  <Table.Th>Etapa</Table.Th>
                  <Table.Th>Qtd</Table.Th>
                  <Table.Th>Produzido</Table.Th>
                  <Table.Th>Centro</Table.Th>
                  <Table.Th>Concluída em</Table.Th>
                  <Table.Th>Ação</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {etapasConcluidas.map((ec: any) => (
                  <Table.Tr key={ec.id}>
                    <Table.Td fw={500}>{ec.opNumero}</Table.Td>
                    <Table.Td>{ec.cliente || '—'}</Table.Td>
                    <Table.Td>{ec.produto || '—'}</Table.Td>
                    <Table.Td>{ec.descricao}</Table.Td>
                    <Table.Td>{ec.quantidade?.toLocaleString('pt-BR')}</Table.Td>
                    <Table.Td>{ec.quantidadeProduzida?.toLocaleString('pt-BR')}</Table.Td>
                    <Table.Td>{ec.centroDescricao}</Table.Td>
                    <Table.Td>{ec.dataFimReal ? new Date(ec.dataFimReal).toLocaleDateString('pt-BR') : '—'}</Table.Td>
                    <Table.Td>
                      <Button
                        size="compact-xs"
                        variant="light"
                        color="orange"
                        loading={salvandoRetornar}
                        onClick={() => solicitarRetorno(ec)}
                      >
                        Retornar
                      </Button>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Card>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleCentroDragEnd}>
        <SortableContext items={centrosFiltrados.map((c: any) => c.centro.id)} strategy={verticalListSortingStrategy}>
          <div style={{ opacity: ordenacaoMutation.isPending ? 0.7 : 1, transition: 'opacity 0.2s' }}>
          {centrosFiltrados.map((centro: any) => (
            <SortableCentroItem key={centro.centro.id} id={centro.centro.id}>
            <Card
              withBorder
              padding="xs"
              onContextMenu={(e: React.MouseEvent) => {
                // Botão direito: só admin, e só em centro VAZIO (sem OPs na fila).
                if (!isAdmin && !minhasPermissoes.isAdmin) return
                if ((centro.resumo?.total ?? 0) > 0) return
                e.preventDefault()
                setMenuCentro({ x: e.clientX, y: e.clientY, centroId: centro.centro.id, centroDescricao: centro.centro.descricao })
              }}
            >
          <Group justify="space-between" py={4} px={8}>
            <Group gap="sm" style={{ flex: 1 }}>
              <UnstyledButton onClick={() => toggleCentro(centro.centro.id)}>
                {abertos[centro.centro.id] ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
              </UnstyledButton>
              {editingGrupo === centro.centro.id ? (
                <Select
                  size="xs"
                  data={centrosDisponiveis}
                  searchable
                  value={centro.centro.id}
                  onChange={(val) => {
                    if (val && val !== centro.centro.id) {
                      // Pega a descrição do centro selecionado
                      const selected = centrosDisponiveis.find((c: any) => c.value === val)
                      const novaDescricao = selected?.label?.split(' - ').slice(1).join(' - ') || ''
                      if (novaDescricao) renomearGrupo(centro.centro.id, novaDescricao)
                    }
                    setEditingGrupo(null)
                  }}
                  onBlur={() => setEditingGrupo(null)}
                  onDropdownClose={() => setEditingGrupo(null)}
                  autoFocus
                  defaultDropdownOpened
                  style={{ minWidth: 280 }}
                  placeholder="Selecione..."
                  nothingFoundMessage="Nenhum centro encontrado"
                  allowDeselect={false}
                />
              ) : (
                <Text fw={700} c="teal" style={{ cursor: 'pointer' }} onClick={() => setEditingGrupo(centro.centro.id)}>
                  {centro.centro.descricao}
                </Text>
              )}
            </Group>
            <Group gap="xs">
              {/* Totalizador do grupo na BASE DE CONTAGEM do processo
                  (spec base-contagem-por-tipo-processo): a base vem do backend
                  (`etapa.contagem`), fonte única — COLAGEM soma Unidade (peças),
                  demais somam Tiragem (folhas). Fallback ao campo legado quando
                  `contagem` ainda não vier no payload. */}
              {(() => {
                const base = centro.etapas.find((e: any) => e.contagem)?.contagem?.base
                  ?? (centro.centro.tipoProcesso?.codigo === 'COLAGEM' ? 'UNIDADE' : 'TIRAGEM')
                const totalPlanejado = centro.etapas.reduce(
                  (acc: number, e: any) => acc + (e.contagem?.planejado ?? (base === 'UNIDADE' ? e.quantidade : e.tiragem) ?? 0),
                  0,
                )
                const totalProduzida = centro.etapas.reduce((acc: number, e: any) => acc + (e.contagem?.apontado ?? e.quantidadeProduzida ?? 0), 0)
                const saldo = totalPlanejado - totalProduzida
                const rotulo = base === 'UNIDADE' ? 'Unidade' : 'Tiragem'
                return totalPlanejado > 0 ? (
                  <Badge color="yellow" variant="light" size="sm">{rotulo}: {saldo.toLocaleString('pt-BR')}</Badge>
                ) : null
              })()}
              {centro.resumo.emAndamento > 0 && <Badge color="blue" size="sm">{centro.resumo.emAndamento} em andamento</Badge>}
              {centro.resumo.pausadas > 0 && <Badge color="orange" size="sm">{centro.resumo.pausadas} pausadas</Badge>}
              <Badge color="gray" size="sm">{centro.resumo.pendentes} pendentes</Badge>
              <ActionIcon color="teal" variant="light" size="sm" onClick={() => { setModalAdicionarOS({ centroId: centro.centro.id, centroDescricao: centro.centro.descricao }); carregarProdutosEClientes() }} title="Adicionar OS">
                <IconPlus size={14} />
              </ActionIcon>
              {/* RC agora é criada no menu Ordem de Produção → Requisições de Corte.
                  Aqui na Programação a RC só aparece na fila quando LIBERADA. */}
            </Group>
          </Group>

          <Collapse in={!!abertos[centro.centro.id]}>
            {(() => {
              const temRc = (centro.requisicoesCorte?.length || 0) > 0
              const filaComb = temRc ? filaCombinadaCortadeira(centro) : null
              const nenhumItem = (centro.etapas.length === 0) && !temRc
              // Ids arrastáveis = os da fila agrupada (inclui as linhas-PAI
              // `pai:<opId>`), para que o pai seja reconhecido pelo dnd-kit e
              // leve os filhos junto no arrasto.
              const idsSortable = agruparFilaPorOp(temRc ? filaComb! : centro.etapas, centro.centro.id).map((i: any) => i.dndId || i.id)
              return nenhumItem ? (
              <Text size="sm" c="dimmed" ta="center" py="sm">Nenhuma OP na fila</Text>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(event) => temRc ? handleDragEndCortadeira(centro, event) : handleDragEnd(centro.centro.id, event)}>
                <SortableContext items={idsSortable} strategy={verticalListSortingStrategy}>
                  <ScrollArea>
                    {(() => {
                      const colsGrid = getColunasGridParaProcesso(centro.centro.tipoProcesso?.codigo || 'cortadeira')
                      const colVis = (id: string) => !colsGrid || colsGrid.includes(id)
                      if (getCategoriaCentro(centro.centro.tipoProcesso?.codigo) === 'cortadeira') {
                        return (
                    <Table striped highlightOnHover mt="xs" style={{ tableLayout: 'auto', fontSize: '11px' }}>
                      <Table.Thead>
                        <Table.Tr style={{ fontSize: '10px' }}>
                          <Table.Th style={{ width: 30 }}></Table.Th>
                          <Table.Th style={{ width: 30, padding: '0 4px' }}>
                            <input type="checkbox" onChange={() => toggleSelectAllCentro(centro.centro.id)} checked={centro.etapas.length > 0 && centro.etapas.every((e: any) => selectedEtapas.has(e.id))} style={{ cursor: 'pointer', width: 14, height: 14 }} />
                          </Table.Th>
                          <Table.Th style={{ width: 28 }} title="Etapa Anterior">⚙</Table.Th>
                          <Table.Th style={{ minWidth: 200 }}>OS / Cliente / Produto</Table.Th>
                          {colVis('quantidade') && <Table.Th>Qtd</Table.Th>}
                          {colVis('tiragem') && <Table.Th>Tiragem</Table.Th>}
                          {colVis('produzida') && <Table.Th>Produzida</Table.Th>}
                          {colVis('entrega') && <Table.Th>Entrega</Table.Th>}
                          {colVis('previsaoConclusao') && <Table.Th>Prev. Conclusão</Table.Th>}
                          {colVis('material') && <Table.Th>Cartão</Table.Th>}
                          {colVis('gramatura') && <Table.Th>Gramatura</Table.Th>}
                          {colVis('formato') && <Table.Th>Formato</Table.Th>}
                          {colVis('kg') && <Table.Th>KG</Table.Th>}
                          {colVis('enviado') && <Table.Th>Enviado</Table.Th>}
                          {colVis('observacao') && <Table.Th>Acomp.</Table.Th>}
                          <Table.Th>Ações</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {agruparFilaPorOp((centro.requisicoesCorte?.length || 0) > 0 ? filaCombinadaCortadeira(centro) : centro.etapas, centro.centro.id).map((etapa: any) => (
                          etapa.isPaiPlano ? (
                            <SortableParentRow key={etapa.dndId} dndId={etapa.dndId} onToggle={() => togglePlanoRecolhido(centro.centro.id, etapa.opId)}>
                              <Table.Td>{etapa.recolhido ? <IconChevronRight size={16} /> : <IconChevronDown size={16} />}</Table.Td>
                              <Table.Td></Table.Td>
                              <Table.Td colSpan={99}>
                                <Group gap={8} wrap="nowrap">
                                  <Text size="sm" fw={700}>{etapa.opNumero} — {etapa.produtoNome || '—'}</Text>
                                  <OrigemOpBadge origem={etapa.origem} />
                                  <Text size="xs" c="dimmed">Qtd {etapa.totalQtd?.toLocaleString('pt-BR')}</Text>
                                  <Badge color="gray" size="xs" variant="light">{etapa.nFilhos} planos</Badge>
                                </Group>
                              </Table.Td>
                            </SortableParentRow>
                          ) : etapa.tipoFila === 'rc' ? (
                            <SortableRow key={etapa.dndId} etapa={{ id: etapa.dndId }} background={(etapa.estagio ?? (etapa.status === 'EM_GUILHOTINA' ? 'GUILHOTINA' : 'CORTE')) === 'GUILHOTINA' ? 'var(--mantine-color-orange-light)' : (etapa.dataInicioCorte || etapa.status === 'EM_CORTE' ? 'var(--mantine-color-blue-light)' : 'var(--mantine-color-grape-light)')}>
                              <Table.Td colSpan={3} style={{ padding: '0 4px' }}>
                                <Badge color="grape" size="xs" leftSection={<IconCut size={10} />}>RC {etapa.numero}</Badge>
                              </Table.Td>
                              <Table.Td colSpan={99}>
                                <Group gap={8} wrap="nowrap" justify="space-between">
                                  <Group gap={10} wrap="nowrap">
                                    <Text size="xs" fw={600}>{etapa.nomeProduto || etapa.nomeServico || '—'}</Text>
                                    {etapa.fabricanteCartao && <Text size="xs" c="dimmed">{etapa.fabricanteCartao}</Text>}
                                    {etapa.formatoCorte && <Text size="xs" c="dimmed">{etapa.formatoCorte}</Text>}
                                    {etapa.gramaturaG != null && <Text size="xs" c="dimmed">{etapa.gramaturaG} g</Text>}
                                    {etapa.qtdFolhasCortadeira != null && <Text size="xs" c="dimmed">{etapa.qtdFolhasCortadeira.toLocaleString('pt-BR')} fls</Text>}
                                    {etapa.pesoKg != null && <Text size="xs" c="dimmed">{etapa.pesoKg.toLocaleString('pt-BR')} kg</Text>}
                                    {(etapa.dataInicioCorte || etapa.status === 'EM_CORTE') && (etapa.estagio ?? 'CORTE') !== 'GUILHOTINA' && <Badge color="blue" size="xs">EM CORTE</Badge>}
                                    {(etapa.estagio === 'GUILHOTINA' || etapa.status === 'EM_GUILHOTINA') && <Badge color="orange" size="xs">GUILHOTINA</Badge>}
                                  </Group>
                                  {acoesRc(etapa)}
                                </Group>
                              </Table.Td>
                            </SortableRow>
                          ) : (
                          <SortableRow key={etapa.id} etapa={etapa} background={getRowBackground(etapa, usaCoresStatus)} highlighted={highlightedEtapa === etapa.id} selected={selectedEtapas.has(etapa.id)} onToggleSelect={() => toggleSelectEtapa(etapa.id)} onContextMenu={(e) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, etapa, centro }) }} ehFilhoPlano={etapa.ehFilhoPlano}>
                            <Table.Td style={{ width: 28, padding: '0 4px' }}>
                              {etapa.etapaAnteriorConcluida === true && <IconCheck size={20} color="#00d26a" strokeWidth={3} />}
                              {etapa.etapaAnteriorConcluida === false && <span style={{ color: '#adb5bd', fontSize: 10 }}>—</span>}
                            </Table.Td>
                            <Table.Td style={{ minWidth: 260 }}>
                              {/* Nome COMPLETO (quebra em várias linhas) em vez de cortar. */}
                              <Group gap={4} wrap="wrap">
                                <Text size="sm" fw={700} style={{ lineHeight: 1.2, overflowWrap: 'anywhere', width: '100%' }}>
                                  {etapa.opNumero} — {etapa.produtoNome || '—'}
                                </Text>
                                {etapa.isAvulsa && <Badge color="pink" size="xs">AVULSA</Badge>}
                                <OrigemOpBadge origem={etapa.origem} />
                                {etapa.plano && <Badge color={etapa.plano.tipo === 'FACE' ? 'violet' : 'cyan'} size="xs" title={`Plano: ${rotuloPlano(etapa.plano.nome)}`}>{rotuloPlano(etapa.plano.nome)}</Badge>}
                                {etapa.planosNomes?.map((pn: string) => <Badge key={pn} color="cyan" size="xs" variant="light" title={`Plano: ${rotuloPlano(pn)}`}>{rotuloPlano(pn)}</Badge>)}
                                {/* R9 — parte desmembrada: mostra % desta parte sobre o total da OP */}
                                {etapa.isDesmembramento && etapa.percentualDaParte != null && (
                                  <Badge color="orange" size="xs" variant="light" title="Parte do desmembramento sobre o total da OP">
                                    Parte {etapa.percentualDaParte}%
                                  </Badge>
                                )}
                              </Group>
                              <Text size="xs" fw={600} c="dimmed" style={{ lineHeight: 1.2 }}>
                                {etapa.clienteNome || '—'}
                              </Text>
                            </Table.Td>
                            {colVis('quantidade') && <Table.Td>
                              {editingQtd?.etapaId === etapa.id ? (
                                <TextInput
                                  size="xs"
                                  type="number"
                                  value={editingQtd.value}
                                  onChange={(e) => setEditingQtd({ ...editingQtd, value: e.currentTarget.value })}
                                  onBlur={() => salvarQuantidade(etapa.opId, parseFloat(editingQtd.value.replace(/\./g, '').replace(',', '.')))}
                                  onKeyDown={(e) => { if (e.key === 'Enter') salvarQuantidade(etapa.opId, parseFloat(editingQtd.value.replace(/\./g, '').replace(',', '.'))); if (e.key === 'Escape') setEditingQtd(null) }}
                                  autoFocus
                                  style={{ width: 80 }}
                                />
                              ) : (
                                <Text size="sm" style={{ cursor: 'pointer' }} onClick={() => setEditingQtd({ opId: etapa.opId, etapaId: etapa.id, value: String(etapa.plano?.tiragem ?? etapa.quantidade) })} title="Clique para editar quantidade">
                                  {(etapa.plano?.tiragem ?? etapa.quantidade).toLocaleString('pt-BR')}
                                </Text>
                              )}
                              {etapa.liberacaoParcial && (
                                <Text size="xs" c="green" fw={600} style={{ lineHeight: 1.1 }} title={`Estoque cobre ${etapa.liberacaoParcial.percentualLiberado}% da tiragem. Restante (${etapa.liberacaoParcial.quantidadeAguardando.toLocaleString('pt-BR')}) aguarda material encomendado.`}>
                                  ✓ liberado {etapa.liberacaoParcial.quantidadeLiberada.toLocaleString('pt-BR')} ({etapa.liberacaoParcial.percentualLiberado}%)
                                </Text>
                              )}
                            </Table.Td>}
                            {colVis('tiragem') && <Table.Td>{(etapa.plano?.tiragem ?? etapa.tiragem) ? (etapa.plano?.tiragem ?? etapa.tiragem).toLocaleString('pt-BR') : '—'}</Table.Td>}
                            {colVis('produzida') && <Table.Td>
                              {editingProd?.etapaId === etapa.id ? (
                                <TextInput
                                  size="xs"
                                  type="number"
                                  value={editingProd.value}
                                  onChange={(e) => setEditingProd({ ...editingProd, value: e.currentTarget.value })}
                                  onBlur={() => salvarProduzida(etapa.id, parseFloat(editingProd.value || '0'))}
                                  onKeyDown={(e) => { if (e.key === 'Enter') salvarProduzida(etapa.id, parseFloat(editingProd.value || '0')); if (e.key === 'Escape') setEditingProd(null) }}
                                  autoFocus
                                  style={{ width: 70 }}
                                />
                              ) : (
                                <Text size="sm" fw={etapa.quantidadeProduzida > 0 ? 600 : undefined} c={etapa.quantidadeProduzida > 0 ? 'green' : 'dimmed'} style={{ cursor: 'pointer' }} onClick={() => setEditingProd({ etapaId: etapa.id, value: String(etapa.quantidadeProduzida || '') })} title="Clique para editar produzida">
                                  {etapa.quantidadeProduzida > 0 ? etapa.quantidadeProduzida.toLocaleString('pt-BR') : '—'}
                                </Text>
                              )}
                            </Table.Td>}
                            {colVis('entrega') && <Table.Td>
                              {etapa.dataEntrega ? (
                                <Text size="sm" style={{ cursor: 'pointer' }} onClick={() => setModalPostData({ opId: etapa.opId, opNumero: etapa.opNumero, dataAtual: etapa.dataEntrega })}>
                                  {new Date(etapa.dataEntrega).toLocaleDateString('pt-BR')}
                                </Text>
                              ) : '—'}
                            </Table.Td>}
                            {colVis('previsaoConclusao') && <Table.Td>
                              {etapa.dataPrevisaoConclusao ? (
                                <Text size="sm" fw={500} c={
                                  etapa.statusPrazo === 'ATRASADO' ? 'red' :
                                  etapa.statusPrazo === 'ATENCAO' ? 'orange' :
                                  etapa.statusPrazo === 'NO_PRAZO' ? 'green' : 'dimmed'
                                }>
                                  {new Date(etapa.dataPrevisaoConclusao).toLocaleDateString('pt-BR')}
                                  {etapa.statusPrazo === 'ATRASADO' && ' 🔴'}
                                  {etapa.statusPrazo === 'ATENCAO' && ' 🟡'}
                                  {etapa.statusPrazo === 'NO_PRAZO' && ' 🟢'}
                                </Text>
                              ) : <Text size="xs" c="dimmed">—</Text>}
                            </Table.Td>}
                            {/* ACOPLAGEM: material/formato/gramatura do MICRO (pedido do Caio), com fallback ao cartão/plano. */}
                            {colVis('material') && <Table.Td><Text size="sm" style={{ wordBreak: 'break-word' }}>{(centro.centro.tipoProcesso?.codigo === 'ACOPLAGEM' && (etapa.materialMicro || etapa.formatoMicro)) ? (etapa.materialMicro || etapa.plano?.material || etapa.materialPrincipal) : (etapa.plano?.material || etapa.materialPrincipal) || '—'}</Text></Table.Td>}
                            {colVis('gramatura') && <Table.Td>{(centro.centro.tipoProcesso?.codigo === 'ACOPLAGEM' && etapa.gramaturaMicro) || etapa.plano?.gramatura || etapa.gramatura || '—'}</Table.Td>}
                            {colVis('formato') && <Table.Td>{(centro.centro.tipoProcesso?.codigo === 'ACOPLAGEM' && etapa.formatoMicro) || etapa.plano?.formato || etapa.formato || '—'}</Table.Td>}
                            {colVis('kg') && <Table.Td>{(etapa.plano?.pesoKg ?? etapa.pesoKg) ? (etapa.plano?.pesoKg ?? etapa.pesoKg).toLocaleString('pt-BR') : '—'}</Table.Td>}
                            {colVis('enviado') && <Table.Td>
                              <Text
                                size="sm"
                                fw={etapa.enviado ? 600 : undefined}
                                c={etapa.enviado ? 'teal' : 'dimmed'}
                                style={{ cursor: 'pointer', whiteSpace: 'nowrap', minHeight: 20 }}
                                title="Clique para registrar o envio para um depósito"
                                onClick={() => setModalEnviar({
                                  etapaId: etapa.id,
                                  opNumero: etapa.opNumero,
                                  depositoId: etapa.enviado?.depositoId || null,
                                  quantidade: etapa.enviado?.quantidade != null ? String(etapa.enviado.quantidade) : '',
                                })}
                              >
                                {etapa.enviado?.display || 'Enviar…'}
                              </Text>
                            </Table.Td>}
                            {colVis('observacao') && <Table.Td style={{ minWidth: 130, ...(etapa.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() ? { background: '#2dd4a8', borderRadius: 2 } : {}) }}>
                              {editingObs?.id === etapa.id ? (
                                <TextInput
                                  size="xs"
                                  value={editingObs.value}
                                  onChange={(e) => setEditingObs({ id: etapa.id, value: e.currentTarget.value })}
                                  onBlur={() => salvarObservacao(etapa.id, editingObs.value)}
                                  onKeyDown={(e) => { if (e.key === 'Enter') salvarObservacao(etapa.id, editingObs.value); if (e.key === 'Escape') setEditingObs(null) }}
                                  autoFocus
                                  placeholder="Status..."
                                />
                              ) : (
                                <Text
                                  size="sm"
                                  style={{ cursor: 'pointer', minHeight: 20 }}
                                  onClick={() => setEditingObs({ id: etapa.id, value: etapa.observacaoOperador || '' })}
                                  c={etapa.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() ? 'white' : 'dimmed'}
                                  fw={etapa.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() ? 600 : undefined}
                                >
                                  {etapa.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() || 'Clique para editar'}
                                </Text>
                              )}
                            </Table.Td>}
                            <Table.Td>
                              <Group gap={2} wrap="nowrap">
                                <ActionIcon color="gray" variant="light" size="sm" onClick={() => verPdfOp(etapa.opId)} title="Ver PDF da OP">
                                  <IconFileText size={14} />
                                </ActionIcon>
                                {podeExecutar('podeReextrair', centro.centro.tipoProcessoId) && (
                                <ActionIcon color="cyan" variant="light" size="sm" onClick={() => reextrairPdf(etapa.opId, etapa.opNumero)} title="Re-extrair Matriz/Formato do PDF">
                                  <IconRefresh size={14} />
                                </ActionIcon>
                                )}
                                {podeExecutar('podeMover', centro.centro.tipoProcessoId) && (
                                <ActionIcon color="indigo" variant="light" size="sm" onClick={() => setModalMover({ etapaId: etapa.id, opNumero: etapa.opNumero, centroAtualId: centro.centro.id, centroDescricao: centro.centro.descricao })} title="Mover para outro grupo">
                                  <IconArrowRight size={14} />
                                </ActionIcon>
                                )}
                                {etapa.status === 'PENDENTE' && podeExecutar('podeIniciar', centro.centro.tipoProcessoId) && (
                                  <ActionIcon color="green" variant="light" size="sm" onClick={() => iniciarEtapa(etapa.id)} title="Iniciar">
                                    <IconPlayerPlay size={14} />
                                  </ActionIcon>
                                )}
                                {etapa.status === 'PAUSADA' && podeExecutar('podeIniciar', centro.centro.tipoProcessoId) && (
                                  <ActionIcon color="green" variant="light" size="sm" onClick={() => iniciarEtapa(etapa.id)} title="Retomar">
                                    <IconPlayerPlay size={14} />
                                  </ActionIcon>
                                )}
                                {etapa.status === 'EM_ANDAMENTO' && (
                                  <>
                                    {podeExecutar('podePausar', centro.centro.tipoProcessoId) && (
                                    <ActionIcon color="orange" variant="light" size="sm" onClick={() => setModalPausar({ etapaId: etapa.id, opNumero: etapa.opNumero })} title="Parar">
                                      <IconPlayerPause size={14} />
                                    </ActionIcon>
                                    )}
                                    {podeExecutar('podeFinalizar', centro.centro.tipoProcessoId) && (
                                    <ActionIcon color="green" variant="light" size="sm" onClick={() => abrirFinalizarEtapa(etapa, centro.centro.tipoProcesso?.codigo)} title="Finalizar">
                                      <IconCheck size={14} />
                                    </ActionIcon>
                                    )}
                                  </>
                                )}
                                {(etapa.status === 'EM_ANDAMENTO' || etapa.status === 'PAUSADA') && podeExecutar('podeDesmembrar', centro.centro.tipoProcessoId) && (
                                  <ActionIcon color="violet" variant="light" size="sm" onClick={() => abrirQuebra(etapa, centro.centro.id)} title="Quebrar produção (saldo vai para o final da fila)">
                                    <IconCut size={14} />
                                  </ActionIcon>
                                )}
                                {(etapa.isDesmembramento || etapa.isManual) && etapa.status === 'PENDENTE' && (
                                  <ActionIcon color="red" variant="light" size="sm" onClick={() => excluirEtapa(etapa.id, etapa.isDesmembramento)} title={etapa.isDesmembramento ? 'Reverter desmembramento' : 'Excluir lançamento manual'}>
                                    <IconX size={14} />
                                  </ActionIcon>
                                )}
                                {etapa.isAvulsa && (
                                  <ActionIcon color="red" variant="light" size="sm" onClick={() => excluirOpAvulsa(etapa.opId, etapa.opNumero)} title="Excluir OP avulsa">
                                    <IconX size={14} />
                                  </ActionIcon>
                                )}
                              </Group>
                            </Table.Td>
                          </SortableRow>
                          )
                        ))}
                      </Table.Tbody>
                    </Table>
                        )
                      }
                      /* ===== MODELO IMPRESSÃO / ACABAMENTO ===== */
                      return (
                    <Table striped highlightOnHover mt="xs" style={{ tableLayout: 'auto', fontSize: '11px' }}>
                      {(() => {
                        const temApontamento = centro.etapas.some((e: any) => e.quantidadeProduzida > 0 || e.quantidadePerda > 0)
                        return (<>
                      <Table.Thead>
                        <Table.Tr style={{ fontSize: '10px' }}>
                          <Table.Th style={{ width: 30 }}></Table.Th>
                          <Table.Th style={{ width: 30, padding: '0 4px' }}>
                            <input type="checkbox" onChange={() => toggleSelectAllCentro(centro.centro.id)} checked={centro.etapas.length > 0 && centro.etapas.every((e: any) => selectedEtapas.has(e.id))} style={{ cursor: 'pointer', width: 14, height: 14 }} />
                          </Table.Th>
                          <Table.Th style={{ width: 24 }} title="Etapa Anterior">⚙</Table.Th>
                          {(centro.centro.tipoProcesso?.codigo?.toLowerCase().includes('impress') || centro.centro.tipoProcesso?.codigo?.toLowerCase().includes('corte')) && (
                            <Table.Th style={{ width: 24 }} title="Pré-Impressão"><IconPrinter size={12} /></Table.Th>
                          )}
                          <Table.Th style={{ minWidth: 200 }}>OP / Cliente / Produto</Table.Th>
                          {colVis('tipoOp') && <Table.Th>Tipo OP</Table.Th>}
                          {colVis('tiragem') && <Table.Th>Tir.</Table.Th>}
                          {colVis('material') && <Table.Th>Material</Table.Th>}
                          {colVis('gramatura') && <Table.Th>Gram.</Table.Th>}
                          {colVis('formato') && <Table.Th>Fmt.</Table.Th>}
                          {colVis('kg') && <Table.Th>KG</Table.Th>}
                          {colVis('quantidade') && <Table.Th>Qtd</Table.Th>}
                          {colVis('produzida') && <Table.Th>Prod.</Table.Th>}
                          {temApontamento && <Table.Th>Perda</Table.Th>}
                          {temApontamento && <Table.Th>%</Table.Th>}
                          {colVis('entrega') && <Table.Th>Entrega</Table.Th>}
                          {colVis('previsaoConclusao') && <Table.Th>Prev. Concl.</Table.Th>}
                          {colVis('prioridade') && <Table.Th>Prio.</Table.Th>}
                          <Table.Th>Status</Table.Th>
                          {colVis('matriz') && <Table.Th>Matriz</Table.Th>}
                          {colVis('cores') && <Table.Th>Cores</Table.Th>}
                          {colVis('pantone01') && <Table.Th>Pantone 1</Table.Th>}
                          {colVis('pantone02') && <Table.Th>Pantone 2</Table.Th>}
                          {colVis('pantone03') && <Table.Th>Pantone 3</Table.Th>}
                          {centro.centro.tipoProcesso?.codigo === 'COLAGEM' && <Table.Th>Tipo Colagem</Table.Th>}
                          {colVis('observacao') && <Table.Th>Acomp.</Table.Th>}
                          <Table.Th>Ações</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {agruparFilaPorOp((centro.requisicoesCorte?.length || 0) > 0 ? filaCombinadaCortadeira(centro) : centro.etapas, centro.centro.id).map((etapa: any) => (
                          etapa.isPaiPlano ? (
                            <SortableParentRow key={etapa.dndId} dndId={etapa.dndId} onToggle={() => togglePlanoRecolhido(centro.centro.id, etapa.opId)}>
                              <Table.Td>{etapa.recolhido ? <IconChevronRight size={16} /> : <IconChevronDown size={16} />}</Table.Td>
                              <Table.Td></Table.Td>
                              <Table.Td colSpan={99}>
                                <Group gap={8} wrap="nowrap">
                                  <Text size="sm" fw={700}>{etapa.opNumero} — {etapa.produtoNome || '—'}</Text>
                                  <OrigemOpBadge origem={etapa.origem} />
                                  <Text size="xs" c="dimmed">Qtd {etapa.totalQtd?.toLocaleString('pt-BR')}</Text>
                                  <Badge color="gray" size="xs" variant="light">{etapa.nFilhos} planos</Badge>
                                </Group>
                              </Table.Td>
                            </SortableParentRow>
                          ) : etapa.tipoFila === 'rc' ? (
                            <SortableRow key={etapa.dndId} etapa={{ id: etapa.dndId }} background={(etapa.estagio ?? (etapa.status === 'EM_GUILHOTINA' ? 'GUILHOTINA' : 'CORTE')) === 'GUILHOTINA' ? 'var(--mantine-color-orange-light)' : (etapa.dataInicioCorte || etapa.status === 'EM_CORTE' ? 'var(--mantine-color-blue-light)' : 'var(--mantine-color-grape-light)')}>
                              <Table.Td colSpan={3} style={{ padding: '0 4px' }}>
                                <Badge color="grape" size="xs" leftSection={<IconCut size={10} />}>RC {etapa.numero}</Badge>
                              </Table.Td>
                              <Table.Td colSpan={99}>
                                <Group gap={8} wrap="nowrap" justify="space-between">
                                  <Group gap={10} wrap="nowrap">
                                    <Text size="xs" fw={600}>{etapa.nomeProduto || etapa.nomeServico || '—'}</Text>
                                    {etapa.fabricanteCartao && <Text size="xs" c="dimmed">{etapa.fabricanteCartao}</Text>}
                                    {etapa.formatoCorte && <Text size="xs" c="dimmed">{etapa.formatoCorte}</Text>}
                                    {etapa.gramaturaG != null && <Text size="xs" c="dimmed">{etapa.gramaturaG} g</Text>}
                                    {etapa.qtdFolhasCortadeira != null && <Text size="xs" c="dimmed">{etapa.qtdFolhasCortadeira.toLocaleString('pt-BR')} fls</Text>}
                                    {etapa.pesoKg != null && <Text size="xs" c="dimmed">{etapa.pesoKg.toLocaleString('pt-BR')} kg</Text>}
                                    {(etapa.dataInicioCorte || etapa.status === 'EM_CORTE') && (etapa.estagio ?? 'CORTE') !== 'GUILHOTINA' && <Badge color="blue" size="xs">EM CORTE</Badge>}
                                    {(etapa.estagio === 'GUILHOTINA' || etapa.status === 'EM_GUILHOTINA') && <Badge color="orange" size="xs">GUILHOTINA</Badge>}
                                  </Group>
                                  {acoesRc(etapa)}
                                </Group>
                              </Table.Td>
                            </SortableRow>
                          ) : (
                          <SortableRow key={etapa.id} etapa={etapa} background={getRowBackground(etapa, usaCoresStatus)} highlighted={highlightedEtapa === etapa.id} selected={selectedEtapas.has(etapa.id)} onToggleSelect={() => toggleSelectEtapa(etapa.id)} onContextMenu={(e) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, etapa, centro }) }} ehFilhoPlano={etapa.ehFilhoPlano}>
                            <Table.Td style={{ width: 28, padding: '0 4px' }}>
                              {etapa.etapaAnteriorConcluida === true && <IconCheck size={20} color="#00d26a" strokeWidth={3} />}
                              {etapa.etapaAnteriorConcluida === false && <span style={{ color: '#adb5bd', fontSize: 10 }}>—</span>}
                            </Table.Td>
                            {(centro.centro.tipoProcesso?.codigo?.toLowerCase().includes('impress') || centro.centro.tipoProcesso?.codigo?.toLowerCase().includes('corte')) && (
                            <Table.Td style={{ width: 24, padding: '0 4px' }}>
                              <Menu shadow="md" width={160} position="bottom-start">
                                <Menu.Target>
                                  <ActionIcon
                                    size="sm"
                                    variant="light"
                                    color={etapa.preImpressaoStatus === 'FINALIZADO' ? 'green' : etapa.preImpressaoStatus === 'METADE' ? 'blue' : etapa.preImpressaoStatus === 'PROBLEMA' ? 'red' : 'gray'}
                                    title={etapa.preImpressaoStatus || 'Definir status pré-impressão'}
                                  >
                                    <IconPrinter size={12} />
                                  </ActionIcon>
                                </Menu.Target>
                                <Menu.Dropdown>
                                  <Menu.Item leftSection={<IconCheck size={14} color="#2f9e44" />} onClick={() => setPreImpressaoStatus(etapa.id, 'FINALIZADO')}>Finalizou</Menu.Item>
                                  <Menu.Item leftSection={<IconCircleHalf2 size={14} color="#228be6" />} onClick={() => setPreImpressaoStatus(etapa.id, 'METADE')}>Montagem</Menu.Item>
                                  <Menu.Item leftSection={<IconAlertCircle size={14} color="#e03131" />} onClick={() => setPreImpressaoStatus(etapa.id, 'PROBLEMA')}>Problema</Menu.Item>
                                  {etapa.preImpressaoStatus && <Menu.Item c="dimmed" onClick={() => setPreImpressaoStatus(etapa.id, null)}>Limpar</Menu.Item>}
                                </Menu.Dropdown>
                              </Menu>
                            </Table.Td>
                            )}
                            <Table.Td style={{ minWidth: 260, ...(etapa.preImpressaoStatus === 'FINALIZADO' ? { background: '#2f9e44', borderRadius: 2 } : etapa.preImpressaoStatus === 'PROBLEMA' ? { background: '#e03131', borderRadius: 2 } : etapa.preImpressaoStatus === 'METADE' ? { background: '#228be6', borderRadius: 2 } : {}) }}>
                              {/* wrap="wrap" + nome em bloco próprio: mostra o nome COMPLETO
                                  (quebra em várias linhas) em vez de cortar numa linha só. */}
                              <Group gap={4} wrap="wrap">
                                <Text size="sm" fw={700} style={{ lineHeight: 1.2, overflowWrap: 'anywhere', width: '100%' }} c={etapa.preImpressaoStatus ? 'white' : undefined}>
                                  {etapa.opNumero} — {etapa.produtoNome || etapa.observacoes?.match(/\[Produto\]\s*(.+)/)?.[1] || '—'}
                                </Text>
                                {etapa.isAvulsa && <Badge color="pink" size="xs">AVULSA</Badge>}
                                <OrigemOpBadge origem={etapa.origem} />
                                {etapa.plano && <Badge color={etapa.plano.tipo === 'FACE' ? 'violet' : 'cyan'} size="xs" title={`Plano: ${rotuloPlano(etapa.plano.nome)}`}>{rotuloPlano(etapa.plano.nome)}</Badge>}
                                {etapa.planosNomes?.map((pn: string) => <Badge key={pn} color="cyan" size="xs" variant="light" title={`Plano: ${rotuloPlano(pn)}`}>{rotuloPlano(pn)}</Badge>)}
                                {/* R9 — parte desmembrada: mostra % desta parte sobre o total da OP */}
                                {etapa.isDesmembramento && etapa.percentualDaParte != null && (
                                  <Badge color="orange" size="xs" variant="light" title="Parte do desmembramento sobre o total da OP">
                                    Parte {etapa.percentualDaParte}%
                                  </Badge>
                                )}
                              </Group>
                              <Text size="xs" fw={600} c={etapa.preImpressaoStatus ? 'white' : 'dimmed'} style={{ lineHeight: 1.2 }}>
                                {etapa.clienteNome || etapa.observacoes?.match(/\[Cliente\]\s*(.+)/)?.[1] || ''}
                              </Text>
                              {etapa.materialEncomendado && !etapa.liberacaoParcial && <Text size="xs" c="red" fw={700}>* Aguardando restante cartão</Text>}
                              {etapa.liberacaoParcial && (
                                <Text size="xs" c="green" fw={700} style={{ lineHeight: 1.1 }}>
                                  ✓ Liberado {etapa.liberacaoParcial.quantidadeLiberada.toLocaleString('pt-BR')} ({etapa.liberacaoParcial.percentualLiberado}%) — restante {etapa.liberacaoParcial.quantidadeAguardando.toLocaleString('pt-BR')} aguarda cartão
                                </Text>
                              )}
                            </Table.Td>
                            {colVis('tipoOp') && <Table.Td><Text size="xs" fw={600} c={etapa.tipoOp?.includes('NOVO') ? 'green' : etapa.tipoOp?.includes('REPETI') ? 'blue' : etapa.tipoOp?.includes('ALTERA') ? 'orange' : etapa.tipoOp?.includes('PILOTO') ? 'violet' : 'gray'} style={{ whiteSpace: 'nowrap', fontSize: '10px' }}>{etapa.tipoOp || '—'}</Text></Table.Td>}
                            {colVis('tiragem') && <Table.Td>{(etapa.plano?.tiragem ?? etapa.tiragem) ? (etapa.plano?.tiragem ?? etapa.tiragem).toLocaleString('pt-BR') : '—'}</Table.Td>}
                            {/* ACOPLAGEM: material/formato/gramatura do MICRO (pedido do Caio), com fallback ao cartão/plano. */}
                            {colVis('material') && <Table.Td><Text size="sm" style={{ wordBreak: 'break-word' }}>{(centro.centro.tipoProcesso?.codigo === 'ACOPLAGEM' && (etapa.materialMicro || etapa.formatoMicro)) ? (etapa.materialMicro || etapa.plano?.material || etapa.materialPrincipal) : (etapa.plano?.material || etapa.materialPrincipal) || '—'}</Text></Table.Td>}
                            {colVis('gramatura') && <Table.Td>{(centro.centro.tipoProcesso?.codigo === 'ACOPLAGEM' && etapa.gramaturaMicro) || etapa.plano?.gramatura || etapa.gramatura || '—'}</Table.Td>}
                            {colVis('formato') && <Table.Td>{(centro.centro.tipoProcesso?.codigo === 'ACOPLAGEM' && etapa.formatoMicro) || etapa.plano?.formato || etapa.formato || '—'}</Table.Td>}
                            {colVis('kg') && <Table.Td>{(etapa.plano?.pesoKg ?? etapa.pesoKg) ? `${(etapa.plano?.pesoKg ?? etapa.pesoKg).toLocaleString('pt-BR')} kg` : '—'}</Table.Td>}
                            {colVis('quantidade') && <Table.Td>
                              {editingQtd?.etapaId === etapa.id ? (
                                <TextInput
                                  size="xs"
                                  type="number"
                                  value={editingQtd.value}
                                  onChange={(e) => setEditingQtd({ ...editingQtd, value: e.currentTarget.value })}
                                  onBlur={() => salvarQuantidade(etapa.opId, parseFloat(editingQtd.value.replace(/\./g, '').replace(',', '.')))}
                                  onKeyDown={(e) => { if (e.key === 'Enter') salvarQuantidade(etapa.opId, parseFloat(editingQtd.value.replace(/\./g, '').replace(',', '.'))); if (e.key === 'Escape') setEditingQtd(null) }}
                                  autoFocus
                                  style={{ width: 80 }}
                                />
                              ) : (
                                <Text size="sm" style={{ cursor: 'pointer' }} onClick={() => setEditingQtd({ opId: etapa.opId, etapaId: etapa.id, value: String(etapa.plano?.tiragem ?? etapa.quantidade) })} title="Clique para editar quantidade">
                                  {(etapa.plano?.tiragem ?? etapa.quantidade).toLocaleString('pt-BR')} {etapa.unidade}
                                </Text>
                              )}
                              {etapa.liberacaoParcial && (
                                <Text size="xs" c="green" fw={600} style={{ lineHeight: 1.1 }} title={`Estoque cobre ${etapa.liberacaoParcial.percentualLiberado}% da tiragem.`}>
                                  ✓ {etapa.liberacaoParcial.quantidadeLiberada.toLocaleString('pt-BR')} liberado
                                </Text>
                              )}
                            </Table.Td>}
                            {colVis('produzida') && <Table.Td>
                              {editingProd?.etapaId === etapa.id ? (
                                <TextInput
                                  size="xs"
                                  type="number"
                                  value={editingProd.value}
                                  onChange={(e) => setEditingProd({ ...editingProd, value: e.currentTarget.value })}
                                  onBlur={() => salvarProduzida(etapa.id, parseFloat(editingProd.value || '0'))}
                                  onKeyDown={(e) => { if (e.key === 'Enter') salvarProduzida(etapa.id, parseFloat(editingProd.value || '0')); if (e.key === 'Escape') setEditingProd(null) }}
                                  autoFocus
                                  style={{ width: 70 }}
                                />
                              ) : (
                                <Text size="sm" fw={etapa.quantidadeProduzida > 0 ? 600 : undefined} c={etapa.quantidadeProduzida > 0 ? 'green' : 'dimmed'} style={{ cursor: 'pointer' }} onClick={() => setEditingProd({ etapaId: etapa.id, value: String(etapa.quantidadeProduzida || '') })} title="Clique para editar produzida">
                                  {etapa.quantidadeProduzida > 0 ? etapa.quantidadeProduzida.toLocaleString('pt-BR') : '—'}
                                </Text>
                              )}
                            </Table.Td>}
                            {temApontamento && <Table.Td>{etapa.quantidadePerda > 0 ? <Text c="red" size="sm">{etapa.quantidadePerda}</Text> : '—'}</Table.Td>}
                            {temApontamento && <Table.Td w={100}><Progress value={etapa.percentual} size="lg" color={etapa.percentual >= 100 ? 'green' : 'blue'} /><Text size="xs" ta="center">{etapa.percentual}%</Text></Table.Td>}
                            {colVis('entrega') && <Table.Td style={{ minWidth: 100 }}>
                              {etapa.dataEntrega ? (
                                <Group gap={4} wrap="nowrap">
                                  <Text size="sm" style={{ cursor: podeExecutar('podePostergarEntrega', centro.centro.tipoProcessoId) ? 'pointer' : 'default' }} onClick={() => { if (podeExecutar('podePostergarEntrega', centro.centro.tipoProcessoId)) setModalPostData({ opId: etapa.opId, opNumero: etapa.opNumero, dataAtual: etapa.dataEntrega }) }}>
                                    {new Date(etapa.dataEntrega).toLocaleDateString('pt-BR')}
                                  </Text>
                                  {etapa.vezesPostergada === 0 && <Text size="sm">🟢</Text>}
                                  {etapa.vezesPostergada === 1 && <Text size="sm">🟡</Text>}
                                  {etapa.vezesPostergada >= 2 && <Text size="sm">🔴</Text>}
                                </Group>
                              ) : '—'}
                            </Table.Td>}
                            {colVis('previsaoConclusao') && <Table.Td>
                              {etapa.dataPrevisaoConclusao ? (
                                <Text size="sm" fw={500} c={
                                  etapa.statusPrazo === 'ATRASADO' ? 'red' :
                                  etapa.statusPrazo === 'ATENCAO' ? 'orange' :
                                  etapa.statusPrazo === 'NO_PRAZO' ? 'green' : 'dimmed'
                                }>
                                  {new Date(etapa.dataPrevisaoConclusao).toLocaleDateString('pt-BR')}
                                  {etapa.statusPrazo === 'ATRASADO' && ' 🔴'}
                                  {etapa.statusPrazo === 'ATENCAO' && ' 🟡'}
                                  {etapa.statusPrazo === 'NO_PRAZO' && ' 🟢'}
                                </Text>
                              ) : <Text size="xs" c="dimmed">—</Text>}
                            </Table.Td>}
                            {colVis('prioridade') && <Table.Td>
                              <Text size="xs" fw={600} c={PRIORIDADE_COLORS[etapa.prioridade]} style={{ whiteSpace: 'nowrap', fontSize: '10px', cursor: podeExecutar('podeAlterarPrioridade', centro.centro.tipoProcessoId) ? 'pointer' : 'default' }}
                                onClick={() => {
                                  if (!podeExecutar('podeAlterarPrioridade', centro.centro.tipoProcessoId)) return
                                  const opcoes = ['BAIXA', 'NORMAL', 'ALTA', 'URGENTE']
                                  const atual = opcoes.indexOf(etapa.prioridade)
                                  const nova = opcoes[(atual + 1) % opcoes.length]
                                  api.patch(`/ordens-producao/${etapa.opId}`, { prioridade: nova }).then(() => {
                                    // Atualização otimista — não chama carregar() para preservar a ordem da fila
                                    setPainel((prev: any) => {
                                      if (!prev) return prev
                                      return { ...prev, centros: prev.centros.map((c: any) => ({ ...c, etapas: c.etapas.map((e: any) => e.opId === etapa.opId ? { ...e, prioridade: nova } : e) })) }
                                    })
                                  })
                                }}
                                title={podeExecutar('podeAlterarPrioridade', centro.centro.tipoProcessoId) ? 'Clique para alterar prioridade' : 'Sem permissão para alterar prioridade'}
                              >
                                {etapa.prioridade}
                              </Text>
                            </Table.Td>}
                            <Table.Td><Text size="xs" fw={600} c={STATUS_COLORS[etapa.status]} style={{ whiteSpace: 'nowrap', fontSize: '10px' }}>{etapa.status === 'EM_ANDAMENTO' ? 'EM ANDAMENTO' : etapa.status}</Text></Table.Td>
                            {colVis('matriz') && <Table.Td><Text size="xs" fw={500}>{etapa.matriz || '—'}</Text></Table.Td>}
                            {colVis('cores') && <Table.Td><Text size="xs" fw={600} c="indigo">{etapa.qtdCores || '—'}</Text></Table.Td>}
                            {colVis('pantone01') && <Table.Td><Text size="xs" style={{ whiteSpace: 'nowrap' }}>{etapa.pantone01 || '—'}</Text></Table.Td>}
                            {colVis('pantone02') && <Table.Td><Text size="xs" style={{ whiteSpace: 'nowrap' }}>{etapa.pantone02 || '—'}</Text></Table.Td>}
                            {colVis('pantone03') && <Table.Td><Text size="xs" style={{ whiteSpace: 'nowrap' }}>{etapa.pantone03 || '—'}</Text></Table.Td>}
                            {centro.centro.tipoProcesso?.codigo === 'COLAGEM' && <Table.Td><Text size="sm" fw={500} style={{ whiteSpace: 'nowrap' }}>{etapa.tipoColagem || '—'}</Text></Table.Td>}
                            {colVis('observacao') && <Table.Td style={{ minWidth: 150, ...(etapa.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() ? { background: '#2dd4a8', borderRadius: 2 } : {}) }}>
                              {editingObs?.id === etapa.id ? (
                                <TextInput
                                  size="xs"
                                  value={editingObs.value}
                                  onChange={(e) => setEditingObs({ id: etapa.id, value: e.currentTarget.value })}
                                  onBlur={() => salvarObservacao(etapa.id, editingObs.value)}
                                  onKeyDown={(e) => { if (e.key === 'Enter') salvarObservacao(etapa.id, editingObs.value); if (e.key === 'Escape') setEditingObs(null) }}
                                  autoFocus
                                  placeholder="Status..."
                                />
                              ) : (
                                <Text
                                  size="sm"
                                  style={{ cursor: 'pointer', minHeight: 20 }}
                                  onClick={() => setEditingObs({ id: etapa.id, value: etapa.observacaoOperador || '' })}
                                  c={etapa.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() ? 'white' : 'dimmed'}
                                  fw={etapa.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() ? 600 : undefined}
                                >
                                  {etapa.observacaoOperador?.replace('[MATRIZ_OK]', '').trim() || 'Clique para editar'}
                                </Text>
                              )}
                            </Table.Td>}
                            <Table.Td>
                              <Group gap={2} wrap="nowrap">
                                <ActionIcon color="gray" variant="light" size="sm" onClick={() => verPdfOp(etapa.opId)} title="Ver PDF da OP">
                                  <IconFileText size={14} />
                                </ActionIcon>
                                {podeExecutar('podeReextrair', centro.centro.tipoProcessoId) && (
                                <ActionIcon color="cyan" variant="light" size="sm" onClick={() => reextrairPdf(etapa.opId, etapa.opNumero)} title="Re-extrair Matriz/Formato do PDF">
                                  <IconRefresh size={14} />
                                </ActionIcon>
                                )}
                                {podeExecutar('podeMover', centro.centro.tipoProcessoId) && (
                                <ActionIcon color="indigo" variant="light" size="sm" onClick={() => setModalMover({ etapaId: etapa.id, opNumero: etapa.opNumero, centroAtualId: centro.centro.id, centroDescricao: centro.centro.descricao })} title="Mover para outro grupo">
                                  <IconArrowRight size={14} />
                                </ActionIcon>
                                )}
                                {etapa.status === 'PENDENTE' && (
                                  <>
                                    {podeExecutar('podeIniciar', centro.centro.tipoProcessoId) && (
                                    <ActionIcon color="green" variant="light" size="sm" onClick={() => iniciarEtapa(etapa.id)} title="Iniciar">
                                      <IconPlayerPlay size={14} />
                                    </ActionIcon>
                                    )}
                                    {podeExecutar('podeDesmembrar', centro.centro.tipoProcessoId) && (
                                    <ActionIcon color="violet" variant="light" size="sm" onClick={() => { setBaseDesmembrar('QUANTIDADE'); setModalDesmembrar({ etapaId: etapa.id, opNumero: etapa.opNumero, quantidade: etapa.quantidade, tiragem: etapa.tiragem || etapa.quantidade, descricao: etapa.descricao }); setFormDesmembrar([{ centroProducaoId: '', quantidade: Math.floor(etapa.quantidade / 2) }, { centroProducaoId: '', quantidade: Math.ceil(etapa.quantidade / 2) }]) }} title="Desmembrar">
                                      <IconCut size={14} />
                                    </ActionIcon>
                                    )}
                                  </>
                                )}
                                {etapa.status === 'PAUSADA' && podeExecutar('podeIniciar', centro.centro.tipoProcessoId) && (
                                  <ActionIcon color="green" variant="light" size="sm" onClick={() => iniciarEtapa(etapa.id)} title="Retomar">
                                    <IconPlayerPlay size={14} />
                                  </ActionIcon>
                                )}
                                {etapa.status === 'EM_ANDAMENTO' && (
                                  <>
                                    {podeExecutar('podeApontar', centro.centro.tipoProcessoId) && (
                                    <ActionIcon color="blue" variant="light" size="sm" onClick={() => setModalApontar({ etapaId: etapa.id, opNumero: etapa.opNumero, descricao: etapa.descricao, tipoProcessoCodigo: centro.centro.tipoProcesso?.codigo, baseContagem: (etapa as any).contagem?.base ?? null })} title="Apontar Produção">
                                      <IconClipboardCheck size={14} />
                                    </ActionIcon>
                                    )}
                                    {podeExecutar('podePausar', centro.centro.tipoProcessoId) && (
                                    <ActionIcon color="orange" variant="light" size="sm" onClick={() => setModalPausar({ etapaId: etapa.id, opNumero: etapa.opNumero })} title="Pausar">
                                      <IconPlayerPause size={14} />
                                    </ActionIcon>
                                    )}
                                    {podeExecutar('podeFinalizar', centro.centro.tipoProcessoId) && (
                                    <ActionIcon color="green" variant="light" size="sm" onClick={() => abrirFinalizarEtapa(etapa, centro.centro.tipoProcesso?.codigo)} title="Concluir">
                                      <IconCheck size={14} />
                                    </ActionIcon>
                                    )}
                                  </>
                                )}
                                {(etapa.status === 'EM_ANDAMENTO' || etapa.status === 'PAUSADA') && podeExecutar('podeDesmembrar', centro.centro.tipoProcessoId) && (
                                  <ActionIcon color="violet" variant="light" size="sm" onClick={() => abrirQuebra(etapa, centro.centro.id)} title="Quebrar produção (saldo vai para o final da fila)">
                                    <IconCut size={14} />
                                  </ActionIcon>
                                )}
                                {(etapa.isDesmembramento || etapa.isManual) && etapa.status === 'PENDENTE' && (
                                  <ActionIcon color="red" variant="light" size="sm" onClick={() => excluirEtapa(etapa.id, etapa.isDesmembramento)} title={etapa.isDesmembramento ? 'Reverter desmembramento' : 'Excluir lançamento manual'}>
                                    <IconX size={14} />
                                  </ActionIcon>
                                )}
                                {etapa.isAvulsa && (
                                  <ActionIcon color="red" variant="light" size="sm" onClick={() => excluirOpAvulsa(etapa.opId, etapa.opNumero)} title="Excluir OP avulsa">
                                    <IconX size={14} />
                                  </ActionIcon>
                                )}
                              </Group>
                            </Table.Td>
                          </SortableRow>
                          )
                        ))}
                      </Table.Tbody>
                      </>)
                      })()}
                    </Table>
                    )
                    })()}
                  </ScrollArea>
                </SortableContext>
              </DndContext>
            )
            })()}
          </Collapse>
        </Card>
            </SortableCentroItem>
      ))}
          </div>
        </SortableContext>
      </DndContext>
      </>
      )}

      {/* Menu de contexto (botão direito) do card do centro — admin desliga um
          centro VAZIO para tirá-lo do painel de Programação. Posicionado nas
          coordenadas do clique via um alvo fixed de 0x0. */}
      <Menu
        opened={!!menuCentro}
        onClose={() => setMenuCentro(null)}
        position="bottom-start"
        withinPortal
        shadow="md"
      >
        <Menu.Target>
          <div style={{ position: 'fixed', left: menuCentro?.x ?? 0, top: menuCentro?.y ?? 0, width: 0, height: 0 }} />
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>{menuCentro?.centroDescricao}</Menu.Label>
          <Menu.Item
            color="red"
            leftSection={<IconX size={14} />}
            onClick={() => { if (menuCentro) desligarCentroDaProgramacao(menuCentro.centroId, menuCentro.centroDescricao) }}
          >
            Desligar centro (tirar da Programação)
          </Menu.Item>
          <Menu.Item disabled style={{ fontSize: 11 }}>
            Reative depois no cadastro de Centros
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>

      {/* Histórico de apontamentos exibido ao concluir a etapa (R2) */}
      <HistoricoEtapaModal
        etapaId={historicoModal?.etapaId ?? null}
        opNumero={historicoModal?.opNumero}
        opened={!!historicoModal}
        onClose={() => setHistoricoModal(null)}
      />

      {/* Modal: Apontar Produção (também usado ao Finalizar a etapa) */}
      <Modal opened={!!modalApontar} onClose={() => { setModalApontar(null); setFotoApontar(null) }} title={modalApontar?.finalizando ? `Finalizar Etapa — OP #${modalApontar?.opNumero}` : `Apontar Produção — OP #${modalApontar?.opNumero}`} centered>
        <Stack gap="md">
          <Text size="sm" c="dimmed">{modalApontar?.descricao}</Text>
          {modalApontar?.finalizando && (
            <Text size="xs" c="orange">Informe a quantidade produzida antes de finalizar. Ao confirmar, a etapa sai da fila deste grupo.</Text>
          )}
          <Group grow>
            <NumberInput
              label={unidadeContagem(modalApontar?.baseContagem, modalApontar?.tipoProcessoCodigo).label}
              placeholder={unidadeContagem(modalApontar?.baseContagem, modalApontar?.tipoProcessoCodigo).placeholder}
              value={formApontar.quantidadeProduzida}
              onChange={(v) => setFormApontar({ ...formApontar, quantidadeProduzida: typeof v === 'number' ? v : 0 })}
              min={0}
            />
            <NumberInput label="Quantidade Perda" value={formApontar.quantidadePerda} onChange={(v) => setFormApontar({ ...formApontar, quantidadePerda: typeof v === 'number' ? v : 0 })} min={0} />
          </Group>
          {modalApontar?.finalizando && !!modalApontar?.quantidadeEtapa && (
            <Group justify="space-between">
              <Text size="xs" c="dimmed">Total já produzido: {(modalApontar.jaProduzido || 0).toLocaleString('pt-BR')} de {modalApontar.quantidadeEtapa.toLocaleString('pt-BR')}</Text>
              <Text size="xs" fw={700} c={((modalApontar.jaProduzido || 0) + formApontar.quantidadeProduzida) >= modalApontar.quantidadeEtapa ? 'green' : 'orange'}>
                {Math.min(100, Math.round((((modalApontar.jaProduzido || 0) + formApontar.quantidadeProduzida) / modalApontar.quantidadeEtapa) * 100))}% concluído
              </Text>
            </Group>
          )}
          {formApontar.quantidadePerda > 0 && (
            <Select label="Motivo da Perda" data={['ACERTO', 'REFUGO', 'DEFEITO', 'APARA']} value={formApontar.motivoPerda} onChange={(v) => setFormApontar({ ...formApontar, motivoPerda: v || '' })} />
          )}
          <Textarea label="Observação" value={formApontar.observacao} onChange={(e) => setFormApontar({ ...formApontar, observacao: e.currentTarget.value })} />

          {/* Foto da contagem produzida (opcional) — evidência visual anexada
              ao apontamento, ex: foto do contador da máquina ou da pilha de
              folhas/embalagens contadas. */}
          <Stack gap={4}>
            <Text size="sm" fw={500}>Foto da contagem (opcional)</Text>
            {fotoApontar ? (
              <Group gap="xs" align="flex-start">
                <Image src={URL.createObjectURL(fotoApontar)} alt="Foto da contagem" w={90} h={90} fit="cover" radius="md" style={{ border: '1px solid var(--mantine-color-gray-4)' }} />
                <ActionIcon size="sm" variant="light" color="red" onClick={() => setFotoApontar(null)} title="Remover foto">
                  <IconX size={14} />
                </ActionIcon>
              </Group>
            ) : (
              <FileButton onChange={setFotoApontar} accept="image/png,image/jpeg,image/webp">
                {(props) => (
                  <Button size="xs" variant="light" leftSection={<IconCamera size={14} />} {...props}>
                    Anexar foto
                  </Button>
                )}
              </FileButton>
            )}
          </Stack>

          <Button onClick={enviarApontamento} fullWidth color={modalApontar?.finalizando ? 'green' : 'blue'}>
            {modalApontar?.finalizando ? 'Confirmar e Finalizar' : 'Registrar Apontamento'}
          </Button>
        </Stack>
      </Modal>

      {/* Modal: Pausar Etapa */}
      <Modal opened={!!modalPausar} onClose={() => setModalPausar(null)} title={`Pausar Etapa — OP #${modalPausar?.opNumero}`} centered>
        <Stack gap="md">
          <Select label="Motivo da Parada" data={[
            { value: 'MANUTENCAO', label: 'Manutenção' },
            { value: 'FALTA_MATERIAL', label: 'Falta de Material' },
            { value: 'ACERTO_MAQUINA', label: 'Acerto de Máquina' },
            { value: 'TROCA_TURNO', label: 'Troca de Turno' },
            { value: 'OUTRO', label: 'Outro' },
          ]} value={formPausar.motivoParada} onChange={(v) => setFormPausar({ ...formPausar, motivoParada: v || 'OUTRO' })} />
          {codigosParada.length > 0 && (
            <Select label="Código de Parada (opcional)" placeholder="Selecione" clearable searchable
              data={codigosParada} value={formPausar.codigoParadaId}
              onChange={(v) => setFormPausar({ ...formPausar, codigoParadaId: v })} />
          )}
          <Textarea label="Observação" placeholder="Descreva o motivo" value={formPausar.observacao} onChange={(e) => setFormPausar({ ...formPausar, observacao: e.currentTarget.value })} />
          <Button color="orange" onClick={enviarPausa} fullWidth leftSection={<IconAlertTriangle size={16} />}>Registrar Parada</Button>
        </Stack>
      </Modal>

      {/* Modal: Quebrar produção (etapa já iniciada) */}
      <Modal opened={!!modalQuebra} onClose={() => setModalQuebra(null)} title={`Quebrar produção — OP #${modalQuebra?.opNumero ?? ''}`} centered size="md">
        {modalQuebra && (() => {
          const produzidoTotal = modalQuebra.produzido + (formQuebra.quantidadeProduzida || 0)
          const saldo = Math.max(0, modalQuebra.planejado - produzidoTotal)
          const fmt = (n: number) => n.toLocaleString('pt-BR')
          return (
            <Stack gap="sm">
              <Text size="sm" c="dimmed">{modalQuebra.descricao}</Text>
              <Text size="sm">Previsto: <strong>{fmt(modalQuebra.planejado)} {modalQuebra.base}</strong> · Já apontado: <strong>{fmt(modalQuebra.produzido)} {modalQuebra.base}</strong></Text>
              <NumberInput
                label={`Produção até agora, ainda não apontada (${modalQuebra.base})`}
                description="Lançada nesta etapa antes de quebrar. Deixe 0 se já está tudo apontado."
                value={formQuebra.quantidadeProduzida}
                onChange={(v) => setFormQuebra({ ...formQuebra, quantidadeProduzida: typeof v === 'number' ? v : 0 })}
                min={0}
                thousandSeparator="."
                decimalSeparator=","
              />
              <NumberInput
                label="Perda até agora (opcional)"
                value={formQuebra.quantidadePerda}
                onChange={(v) => setFormQuebra({ ...formQuebra, quantidadePerda: typeof v === 'number' ? v : 0 })}
                min={0}
                thousandSeparator="."
                decimalSeparator=","
              />
              <Select
                label="Máquina do saldo"
                description="Por padrão a mesma máquina. O saldo entra no final da fila."
                data={centrosDisponiveis}
                value={formQuebra.centroProducaoId}
                onChange={(v) => setFormQuebra({ ...formQuebra, centroProducaoId: v || modalQuebra.centroId })}
                searchable
              />
              <Textarea
                label="Observação (opcional)"
                value={formQuebra.observacao}
                onChange={(e) => setFormQuebra({ ...formQuebra, observacao: e.currentTarget.value })}
              />
              {saldo > 0 ? (
                <Alert color="violet" variant="light">
                  Esta etapa será encerrada com <strong>{fmt(produzidoTotal)} {modalQuebra.base}</strong>. O saldo de <strong>{fmt(saldo)} {modalQuebra.base}</strong> vira um novo split no final da fila.
                </Alert>
              ) : (
                <Alert color="orange" variant="light">Não sobra saldo: a produção já atinge o previsto. Use Concluir.</Alert>
              )}
              <Group grow>
                <Button variant="default" onClick={() => setModalQuebra(null)}>Voltar</Button>
                <Button color="violet" leftSection={<IconCut size={16} />} onClick={enviarQuebra} loading={enviandoQuebra} disabled={saldo <= 0}>
                  Quebrar
                </Button>
              </Group>
            </Stack>
          )
        })()}
      </Modal>

      {/* Modal: Desmembrar Etapa */}
      <Modal opened={!!modalDesmembrar} onClose={() => setModalDesmembrar(null)} title={`Desmembrar — OP #${modalDesmembrar?.opNumero}`} centered size="lg">
        {(() => {
          const totalQtd = modalDesmembrar?.quantidade ?? 0
          const totalTiragem = modalDesmembrar?.tiragem ?? 0
          const modoDuplo = baseDesmembrar === 'QTD_TIRAGEM'
          // Total de referência conforme a base escolhida (quantidade ou tiragem).
          const totalBase = baseDesmembrar === 'TIRAGEM' ? totalTiragem : totalQtd
          const unidadeLabel = baseDesmembrar === 'TIRAGEM' ? 'folhas' : 'un'
          const somaPartes = formDesmembrar.reduce((a, p) => a + p.quantidade, 0)
          const somaTiragem = formDesmembrar.reduce((a, p) => a + (p.tiragem ?? 0), 0)
          const duploBate = somaPartes === totalQtd && somaTiragem === totalTiragem
          return (
        <Stack gap="md">
          {/* Seletor da BASE: por quantidade (un), por tiragem (folhas) ou por
              ambas (cada parte com quantidade E tiragem próprias). */}
          <SegmentedControl
            fullWidth
            value={baseDesmembrar}
            onChange={(v) => {
              const base = v as 'QUANTIDADE' | 'TIRAGEM' | 'QTD_TIRAGEM'
              setBaseDesmembrar(base)
              if (base === 'QTD_TIRAGEM') {
                // Reinicia as partes com metade/metade de AMBOS os totais.
                setFormDesmembrar([
                  { centroProducaoId: '', quantidade: Math.floor(totalQtd / 2), tiragem: Math.floor(totalTiragem / 2) },
                  { centroProducaoId: '', quantidade: Math.ceil(totalQtd / 2), tiragem: Math.ceil(totalTiragem / 2) },
                ])
                return
              }
              // Reinicia as partes com metade/metade do novo total de referência.
              const total = base === 'TIRAGEM' ? totalTiragem : totalQtd
              setFormDesmembrar([
                { centroProducaoId: '', quantidade: Math.floor(total / 2) },
                { centroProducaoId: '', quantidade: Math.ceil(total / 2) },
              ])
            }}
            data={[
              { label: 'Por Quantidade (un)', value: 'QUANTIDADE' },
              { label: 'Por Tiragem (folhas)', value: 'TIRAGEM' },
              { label: 'Qtd + Tiragem', value: 'QTD_TIRAGEM' },
            ]}
          />

          {modoDuplo ? (
            <>
              <Text size="sm" c="dimmed">{modalDesmembrar?.descricao} — Total: <strong>{totalQtd.toLocaleString('pt-BR')} un</strong> / <strong>{totalTiragem.toLocaleString('pt-BR')} folhas</strong></Text>
              <Text size="xs" c="orange">Informe quantidade (un) E tiragem (folhas) por parte; as duas somas devem bater com os totais.</Text>

              {formDesmembrar.map((parte, idx) => (
                <Group key={idx} grow align="flex-end">
                  <Select
                    label={`Parte ${idx + 1} — Centro`}
                    data={centrosDisponiveis}
                    value={parte.centroProducaoId}
                    onChange={(v) => { const novo = [...formDesmembrar]; novo[idx].centroProducaoId = v || ''; setFormDesmembrar(novo) }}
                    searchable
                    placeholder="Selecione a máquina"
                  />
                  <NumberInput
                    label="Quantidade (un)"
                    value={parte.quantidade}
                    onChange={(v) => { const novo = [...formDesmembrar]; novo[idx].quantidade = typeof v === 'number' ? v : 0; setFormDesmembrar(novo) }}
                    min={1}
                  />
                  <NumberInput
                    label="Tiragem (folhas)"
                    value={parte.tiragem ?? 0}
                    onChange={(v) => { const novo = [...formDesmembrar]; novo[idx].tiragem = typeof v === 'number' ? v : 0; setFormDesmembrar(novo) }}
                    min={1}
                  />
                </Group>
              ))}

              <Group justify="space-between">
                <Button variant="light" size="xs" onClick={() => setFormDesmembrar([...formDesmembrar, { centroProducaoId: '', quantidade: 0, tiragem: 0 }])}>
                  + Adicionar Parte
                </Button>
                <Stack gap={2} align="flex-end">
                  <Text size="sm" fw={600} c={somaPartes === totalQtd ? 'green' : 'red'}>
                    Qtd: {somaPartes.toLocaleString('pt-BR')} / {totalQtd.toLocaleString('pt-BR')} un
                  </Text>
                  <Text size="sm" fw={600} c={somaTiragem === totalTiragem ? 'green' : 'red'}>
                    Tiragem: {somaTiragem.toLocaleString('pt-BR')} / {totalTiragem.toLocaleString('pt-BR')} folhas
                  </Text>
                </Stack>
              </Group>

              <Button color="violet" onClick={enviarDesmembramento} fullWidth leftSection={<IconCut size={16} />} disabled={!duploBate}>
                Desmembrar Etapa
              </Button>
            </>
          ) : (
            <>
              <Text size="sm" c="dimmed">{modalDesmembrar?.descricao} — Total: <strong>{totalBase.toLocaleString('pt-BR')} {unidadeLabel}</strong></Text>
              <Text size="xs" c="orange">A soma das partes deve ser igual ao total ({totalBase.toLocaleString('pt-BR')} {unidadeLabel})</Text>

              {formDesmembrar.map((parte, idx) => (
                <Group key={idx} grow>
                  <Select
                    label={`Parte ${idx + 1} — Centro`}
                    data={centrosDisponiveis}
                    value={parte.centroProducaoId}
                    onChange={(v) => { const novo = [...formDesmembrar]; novo[idx].centroProducaoId = v || ''; setFormDesmembrar(novo) }}
                    searchable
                    placeholder="Selecione a máquina"
                  />
                  <NumberInput
                    label={baseDesmembrar === 'TIRAGEM' ? 'Tiragem (folhas)' : 'Quantidade (un)'}
                    value={parte.quantidade}
                    onChange={(v) => { const novo = [...formDesmembrar]; novo[idx].quantidade = typeof v === 'number' ? v : 0; setFormDesmembrar(novo) }}
                    min={1}
                  />
                </Group>
              ))}

              <Group justify="space-between">
                <Button variant="light" size="xs" onClick={() => setFormDesmembrar([...formDesmembrar, { centroProducaoId: '', quantidade: 0 }])}>
                  + Adicionar Parte
                </Button>
                <Text size="sm" fw={600} c={somaPartes === totalBase ? 'green' : 'red'}>
                  Soma: {somaPartes.toLocaleString('pt-BR')} / {totalBase.toLocaleString('pt-BR')} {unidadeLabel}
                </Text>
              </Group>

              <Button color="violet" onClick={enviarDesmembramento} fullWidth leftSection={<IconCut size={16} />} disabled={somaPartes !== totalBase}>
                Desmembrar Etapa
              </Button>
            </>
          )}
        </Stack>
          )
        })()}
      </Modal>

      {/* Modal: Novo Grupo (Feature 5a) */}
      <Modal opened={modalNovoGrupo} onClose={() => setModalNovoGrupo(false)} title="Novo Grupo" centered>
        <Stack gap="md">
          <Select
            label="Tipo de Processo"
            placeholder="Selecione o Tipo de Processo (define a aba onde o grupo aparecerá)"
            data={tiposProcesso.map((tp) => ({ value: tp.id, label: tp.descricao }))}
            value={formNovoGrupo.tipo}
            onChange={(v) => setFormNovoGrupo({ ...formNovoGrupo, tipo: v || '' })}
            required
            nothingFoundMessage="Nenhum tipo cadastrado — cadastre em Cadastros → Tipo de Processo"
          />
          <TextInput
            label="Nome do Grupo"
            placeholder="Ex: Cortadeira Doin MC"
            value={formNovoGrupo.descricao}
            onChange={(e) => setFormNovoGrupo({ ...formNovoGrupo, descricao: e.currentTarget.value })}
            required
          />
          <Text size="xs" c="dimmed">O grupo será criado vazio. Use o botão "+" para adicionar OS existentes.</Text>
          <Button onClick={criarNovoGrupo} fullWidth leftSection={<IconPlus size={16} />}>
            Criar Grupo
          </Button>
        </Stack>
      </Modal>

      {/* Modal: Adicionar OS manualmente (Feature 5b) + OP Avulsa */}
      <Modal opened={!!modalAdicionarOS} onClose={fecharModalAdicionarOS} title={`Adicionar OS — ${modalAdicionarOS?.centroDescricao}`} centered size="md">
        <Tabs value={tabAdicionarOS} onChange={(v) => setTabAdicionarOS(v as any)}>
          <Tabs.List mb="md">
            <Tabs.Tab value="existente">OS Existente</Tabs.Tab>
            <Tabs.Tab value="avulsa">OP Avulsa</Tabs.Tab>
          </Tabs.List>

          {/* Aba: vincular OS/OP já cadastrada */}
          <Tabs.Panel value="existente">
            <Stack gap="md">
              <Group grow align="flex-end">
                <NumberInput
                  label="Número da OS"
                  placeholder="Ex: 2849"
                  value={formAdicionarOS.opNumero || ''}
                  onChange={(v) => setFormAdicionarOS({ ...formAdicionarOS, opNumero: typeof v === 'number' ? v : 0 })}
                  min={1}
                />
                <Button variant="light" onClick={buscarOpParaAdicionar} loading={buscandoOp}>
                  Buscar
                </Button>
              </Group>

              {opEncontrada && (
                <Card withBorder padding="sm">
                  <Text size="sm" fw={600}>OP #{opEncontrada.numero}</Text>
                  <Text size="xs" c="dimmed">Produto: {opEncontrada.produto?.nome || opEncontrada.produtoId}</Text>
                  <Text size="xs" c="dimmed">Quantidade: {Number(opEncontrada.quantidade).toLocaleString('pt-BR')} {opEncontrada.unidadeMedida}</Text>
                  {opEncontrada.cliente && <Text size="xs" c="dimmed">Cliente: {opEncontrada.cliente.razaoSocial || opEncontrada.clienteId}</Text>}
                </Card>
              )}

              <Textarea
                label="Descrição da etapa (opcional)"
                placeholder="Ex: Corte adicional"
                value={formAdicionarOS.descricao}
                onChange={(e) => setFormAdicionarOS({ ...formAdicionarOS, descricao: e.currentTarget.value })}
              />

              <Button onClick={confirmarAdicionarOS} fullWidth disabled={!opEncontrada || salvandoAdicionarOS} loading={salvandoAdicionarOS} leftSection={<IconPlus size={16} />}>
                Adicionar à Fila
              </Button>
            </Stack>
          </Tabs.Panel>

          {/* Aba: OP Avulsa (AV-1, AV-2...) — sem número de fábrica, pode ser excluída a qualquer momento */}
          <Tabs.Panel value="avulsa">
            <Stack gap="md">
              <Text size="xs" c="dimmed">
                Cria uma OP sem número de fábrica (referência AV-1, AV-2...), útil para retrabalhos, testes ou
                lançamentos que não vieram de um PDF. Pode ser excluída a qualquer momento.
              </Text>

              <SegmentedControl
                value={modoAvulsa}
                onChange={(v) => setModoAvulsa(v as any)}
                data={[
                  { value: 'herdar', label: 'A partir de uma OP' },
                  { value: 'livre', label: 'Sem OP existente' },
                ]}
                fullWidth
              />

              {modoAvulsa === 'herdar' ? (
                <>
                  <Group grow align="flex-end">
                    <NumberInput
                      label="Número da OP de origem"
                      placeholder="Ex: 2881"
                      value={formAvulsaOrigem.opNumero || ''}
                      onChange={(v) => setFormAvulsaOrigem({ ...formAvulsaOrigem, opNumero: typeof v === 'number' ? v : 0 })}
                      min={1}
                    />
                    <Button variant="light" onClick={buscarOpOrigemAvulsa} loading={buscandoOpOrigem}>
                      Buscar
                    </Button>
                  </Group>

                  {opOrigemEncontrada && (
                    <Card withBorder padding="sm" bg="pink.0">
                      <Text size="sm" fw={600}>OP #{opOrigemEncontrada.referenciaExterna || opOrigemEncontrada.numero}</Text>
                      <Text size="xs" c="dimmed">Produto: {opOrigemEncontrada.produtoNome || opOrigemEncontrada.produto?.nome || opOrigemEncontrada.produtoId || 'Não vinculado'}</Text>
                      <Text size="xs" c="dimmed">Cliente: {opOrigemEncontrada.clienteNome || opOrigemEncontrada.cliente?.razaoSocial || 'Não vinculado'}</Text>
                      <Text size="xs" c="dimmed">A avulsa herdará este produto e cliente.</Text>
                    </Card>
                  )}

                  <NumberInput
                    label="Quantidade"
                    placeholder="Quantidade desta OP avulsa"
                    value={formAvulsaOrigem.quantidade || ''}
                    onChange={(v) => setFormAvulsaOrigem({ ...formAvulsaOrigem, quantidade: typeof v === 'number' ? v : 0 })}
                    min={0.01}
                    max={99_999_999}
                    thousandSeparator="."
                    decimalSeparator=","
                  />

                  <Textarea
                    label="Descrição (opcional)"
                    placeholder="Ex: Retrabalho, teste de material..."
                    value={formAvulsaOrigem.descricao}
                    onChange={(e) => setFormAvulsaOrigem({ ...formAvulsaOrigem, descricao: e.currentTarget.value })}
                  />
                </>
              ) : (
                <>
                  <Autocomplete
                    label="Produto (opcional)"
                    placeholder="Buscar produto cadastrado ou digitar descrição livre..."
                    data={produtosDisponiveis.map((p) => p.label)}
                    value={formAvulsaLivre.produtoNome || ''}
                    onChange={(nome) => {
                      const encontrado = produtosDisponiveis.find((p) => p.label.toLowerCase() === nome.toLowerCase())
                      setFormAvulsaLivre({ ...formAvulsaLivre, produtoNome: nome || null, produtoId: encontrado?.value ?? null })
                    }}
                  />
                  <Autocomplete
                    label="Cliente (opcional)"
                    placeholder="Buscar ou digitar nome do cliente..."
                    data={clientesDisponiveis.map((c) => c.label)}
                    value={formAvulsaLivre.clienteNome || ''}
                    onChange={(nome) => {
                      const encontrado = clientesDisponiveis.find((c) => c.label.toLowerCase() === nome.toLowerCase())
                      setFormAvulsaLivre({ ...formAvulsaLivre, clienteNome: nome || null, clienteId: encontrado?.clienteId ?? null })
                    }}
                  />
                  <NumberInput
                    label="Quantidade"
                    placeholder="Quantidade desta OP avulsa"
                    value={formAvulsaLivre.quantidade || ''}
                    onChange={(v) => setFormAvulsaLivre({ ...formAvulsaLivre, quantidade: typeof v === 'number' ? v : 0 })}
                    min={0.01}
                    max={99_999_999}
                    thousandSeparator="."
                    decimalSeparator=","
                  />
                  <Textarea
                    label="Descrição (opcional)"
                    placeholder="Ex: Retrabalho, teste de material..."
                    value={formAvulsaLivre.descricao}
                    onChange={(e) => setFormAvulsaLivre({ ...formAvulsaLivre, descricao: e.currentTarget.value })}
                  />
                </>
              )}

              <Button onClick={confirmarAdicionarAvulsa} fullWidth color="pink" loading={salvandoAvulsa} leftSection={<IconPlus size={16} />}>
                Criar OP Avulsa
              </Button>
            </Stack>
          </Tabs.Panel>
        </Tabs>
      </Modal>

      {/* Modal: Requisição de Corte de Cartão (RC) — formulário FO-002/PCP */}
      <Modal opened={!!modalRc} onClose={() => setModalRc(null)} title={`Nova Requisição de Corte${modalRc ? ` — ${modalRc.centroDescricao}` : ''}`} centered size="lg">
        <Stack gap="sm">
          <Group grow>
            <TextInput
              label="Data da solicitação"
              type="date"
              value={formRc.dataSolicitacao}
              onChange={(e) => setFormRc({ ...formRc, dataSolicitacao: e.currentTarget.value })}
            />
            <TextInput
              label="Data do corte"
              type="date"
              value={formRc.dataCorte}
              onChange={(e) => setFormRc({ ...formRc, dataCorte: e.currentTarget.value })}
            />
          </Group>
          <TextInput
            label="Requisitante"
            required
            placeholder="Ex: CAIO RANGEL"
            value={formRc.requisitante}
            onChange={(e) => setFormRc({ ...formRc, requisitante: e.currentTarget.value })}
          />
          <Group grow>
            <TextInput
              label="Fabricante / Cartão"
              required
              placeholder="Ex: STORA ENZO"
              value={formRc.fabricanteCartao}
              onChange={(e) => setFormRc({ ...formRc, fabricanteCartao: e.currentTarget.value })}
            />
            <TextInput
              label="Fornecedor"
              placeholder="Opcional"
              value={formRc.fornecedor}
              onChange={(e) => setFormRc({ ...formRc, fornecedor: e.currentTarget.value })}
            />
          </Group>
          <Group grow>
            <TextInput
              label="Largura bobina (cm)"
              placeholder="Ex: 116,8"
              value={formRc.larguraBobinaCm}
              onChange={(e) => setFormRc({ ...formRc, larguraBobinaCm: e.currentTarget.value })}
            />
            <TextInput
              label="Gramatura (g)"
              placeholder="Ex: 231"
              value={formRc.gramaturaG}
              onChange={(e) => setFormRc({ ...formRc, gramaturaG: e.currentTarget.value })}
            />
            <TextInput
              label="Tamanho do corte (cm)"
              placeholder="Ex: 97,0"
              value={formRc.tamanhoCorteCm}
              onChange={(e) => setFormRc({ ...formRc, tamanhoCorteCm: e.currentTarget.value })}
            />
          </Group>
          <Group grow>
            <TextInput
              label="Formato corte"
              placeholder="Ex: 116,8 x 97,0"
              value={formRc.formatoCorte}
              onChange={(e) => setFormRc({ ...formRc, formatoCorte: e.currentTarget.value })}
            />
            <TextInput
              label="Qtd folhas (cortadeira)"
              placeholder="Ex: 5834"
              value={formRc.qtdFolhasCortadeira}
              onChange={(e) => setFormRc({ ...formRc, qtdFolhasCortadeira: e.currentTarget.value })}
            />
          </Group>
          <Select
            label="Guilhotina destino"
            description="Para onde a RC segue quando o corte terminar (padrão: Guilhotina Tigger)."
            placeholder="Selecione a guilhotina"
            data={centrosGuilhotina()}
            value={formRcGuilhotinaId}
            onChange={setFormRcGuilhotinaId}
            clearable
            searchable
          />
          <Group grow>
            <TextInput
              label="Guilhotina (observação)"
              placeholder="Ex: Segue observação"
              value={formRc.textoGuilhotina}
              onChange={(e) => setFormRc({ ...formRc, textoGuilhotina: e.currentTarget.value })}
            />
            <TextInput
              label="Qtd folhas (guilhotina)"
              placeholder="Opcional"
              value={formRc.qtdFolhasGuilhotina}
              onChange={(e) => setFormRc({ ...formRc, qtdFolhasGuilhotina: e.currentTarget.value })}
            />
          </Group>
          <TextInput
            label="Nome do produto"
            required
            placeholder="Ex: CORTE PARA ACTUAL - STORA ENZO 231G - 116,8 CM"
            value={formRc.nomeProduto}
            onChange={(e) => setFormRc({ ...formRc, nomeProduto: e.currentTarget.value })}
          />
          <TextInput
            label="Nome do serviço"
            required
            placeholder="Ex: CORTE PARA ACTUAL - STORA ENZO 231G - 116,8 CM"
            value={formRc.nomeServico}
            onChange={(e) => setFormRc({ ...formRc, nomeServico: e.currentTarget.value })}
          />
          <TextInput
            label="Peso (kg)"
            placeholder="Ex: 1527,0"
            value={formRc.pesoKg}
            onChange={(e) => setFormRc({ ...formRc, pesoKg: e.currentTarget.value })}
          />
          <Textarea
            label="Instruções de refile"
            placeholder="Ex: REFILAR 5.824 FOLHAS 47,5 x 97,0 CM - REFILAR 5.824 FOLHAS 61,0 x 97,0 CM"
            minRows={2}
            autosize
            value={formRc.instrucoesRefile}
            onChange={(e) => setFormRc({ ...formRc, instrucoesRefile: e.currentTarget.value })}
          />
          <Group justify="flex-end" mt="sm">
            <Button variant="default" onClick={() => salvarRc(false)} loading={salvandoRc}>
              Salvar
            </Button>
            <Button color="grape" onClick={() => salvarRc(true)} loading={salvandoRc}>
              Salvar e Imprimir
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Modal: Registrar Envio para Depósito (coluna "Enviado" da Cortadeira) */}
      <Modal opened={!!modalEnviar} onClose={() => setModalEnviar(null)} title={`Enviar — OS #${modalEnviar?.opNumero}`} centered>
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Informe para qual depósito o material foi enviado e a quantidade. O resultado
            aparece na coluna como, por exemplo, <strong>DEP-001 1500</strong>.
          </Text>
          <Select
            label="Local enviado (Depósito)"
            placeholder="Selecione o depósito"
            data={depositos}
            value={modalEnviar?.depositoId || null}
            searchable
            clearable
            nothingFoundMessage="Nenhum depósito cadastrado"
            onChange={(v) => setModalEnviar((prev) => prev ? { ...prev, depositoId: v } : prev)}
          />
          <NumberInput
            label="Quantidade enviada"
            placeholder="Ex: 1500"
            min={0}
            thousandSeparator="."
            decimalSeparator=","
            value={modalEnviar?.quantidade ? Number(modalEnviar.quantidade.replace(/\./g, '').replace(',', '.')) : ''}
            onChange={(v) => setModalEnviar((prev) => prev ? { ...prev, quantidade: v === '' || v == null ? '' : String(v) } : prev)}
          />
          {modalEnviar?.depositoId && (
            <Text size="sm" c="teal" fw={600}>
              Resultado: {depositos.find((d) => d.value === modalEnviar.depositoId)?.codigo || 'DEP-???'}
              {modalEnviar.quantidade ? ` ${Number(modalEnviar.quantidade.replace(/\./g, '').replace(',', '.')).toLocaleString('pt-BR')}` : ''}
            </Text>
          )}
          <Group justify="space-between">
            <Button
              variant="subtle"
              color="red"
              disabled={enviarLoading || !modalEnviar?.depositoId}
              onClick={() => { setModalEnviar((prev) => prev ? { ...prev, depositoId: null, quantidade: '' } : prev) }}
            >
              Limpar
            </Button>
            <Button loading={enviarLoading} onClick={salvarEnvio}>Salvar</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Modal: Postergar Data de Entrega */}
      <Modal opened={!!modalPostData} onClose={() => { setModalPostData(null); setNovaDataEntrega(null) }} title={`Postergar Entrega — OS #${modalPostData?.opNumero}`} centered>
        <Stack gap="md">
          <Text size="sm" c="dimmed">Data atual: <strong>{modalPostData?.dataAtual ? new Date(modalPostData.dataAtual).toLocaleDateString('pt-BR') : '—'}</strong></Text>
          <DatePickerInput
            label="Nova data de entrega"
            value={novaDataEntrega}
            onChange={setNovaDataEntrega}
            valueFormat="DD/MM/YYYY"
            placeholder="Selecione a nova data"
            clearable
          />
          <Button
            fullWidth
            color="orange"
            disabled={!novaDataEntrega}
            onClick={() => {
              if (novaDataEntrega && modalPostData) {
                const y = novaDataEntrega.getFullYear()
                const m = String(novaDataEntrega.getMonth() + 1).padStart(2, '0')
                const d = String(novaDataEntrega.getDate()).padStart(2, '0')
                postergarEntrega(modalPostData.opId, `${y}-${m}-${d}`)
                setModalPostData(null)
                setNovaDataEntrega(null)
              }
            }}
          >
            Confirmar Postergação
          </Button>
        </Stack>
      </Modal>

      {/* Modal: Retornar etapa concluída à fila (requer senha admin) */}
      {modalRetornar && (
      <Modal opened onClose={() => { setModalRetornar(null); setFormRetornar({ emailAdmin: '', senhaAdmin: '' }) }} title={`Retornar OS #${modalRetornar.opNumero} à fila`} centered>
        <div onSubmit={(e) => { e.preventDefault(); retornarEtapa() }}>
        <Stack gap="md">
          <Text size="sm" c="dimmed">Esta ação retorna a etapa concluída para status PENDENTE. Requer autorização de um administrador.</Text>
          <div>
            <Text size="sm" fw={500} mb={4}>Usuário (email do administrador)</Text>
            <input
              type="text"
              placeholder="Digite o email"
              value={formRetornar.emailAdmin}
              onChange={(e) => setFormRetornar(prev => ({ ...prev, emailAdmin: e.target.value }))}
              autoComplete="nope"
              style={{ width: '100%', padding: '8px 12px', border: '1px solid #dee2e6', borderRadius: 4, fontSize: 14 }}
            />
          </div>
          <div>
            <Text size="sm" fw={500} mb={4}>Código de autorização</Text>
            <input
              type="text"
              placeholder="Digite a senha"
              value={formRetornar.senhaAdmin}
              onChange={(e) => setFormRetornar(prev => ({ ...prev, senhaAdmin: e.target.value }))}
              autoComplete="nope"
              style={{ width: '100%', padding: '8px 12px', border: '1px solid #dee2e6', borderRadius: 4, fontSize: 14, WebkitTextSecurity: 'disc' } as any}
            />
          </div>
          <Button
            fullWidth
            color="orange"
            loading={salvandoRetornar}
            disabled={!formRetornar.emailAdmin || !formRetornar.senhaAdmin}
            onClick={retornarEtapa}
          >
            Confirmar Retorno
          </Button>
        </Stack>
        </div>
      </Modal>
      )}

      {/* Modal: Mover em lote para outro grupo */}
      <Modal opened={modalMoverLote} onClose={() => { setModalMoverLote(false); setCentroDestinoLote(null) }} title={`Mover ${selectedEtapas.size} etapa(s) para outro grupo`} centered>
        <Stack gap="md">
          {(() => {
            // Resumo do que vai ser movido: de quais máquinas saem e quais OS.
            const grupos = new Map<string, { nome: string; ops: string[] }>()
            for (const c of (painel?.centros || [])) {
              for (const e of (c.etapas || [])) {
                if (!selectedEtapas.has(e.id)) continue
                const chave = c.centro.id
                const g = grupos.get(chave) ?? { nome: `${c.centro.codigo} - ${c.centro.descricao}`, ops: [] }
                g.ops.push(String(e.opNumero ?? '?'))
                grupos.set(chave, g)
              }
            }
            return (
              <Alert color="orange" variant="light" p="xs" title={`Você vai mover ${selectedEtapas.size} etapa(s)`}>
                <Stack gap={4}>
                  {Array.from(grupos.values()).map((g) => (
                    <Text key={g.nome} size="xs">
                      <b>De {g.nome}</b> ({g.ops.length}): OS {g.ops.slice(0, 12).join(', ')}{g.ops.length > 12 ? ` e mais ${g.ops.length - 12}` : ''}
                    </Text>
                  ))}
                  <Text size="xs" c="dimmed">Confira a lista. Se houver etapa que não deveria ir, feche e clique em &quot;Limpar&quot;.</Text>
                </Stack>
              </Alert>
            )
          })()}
          <Text size="sm" c="dimmed">Selecione o grupo de destino (mesmo tipo de processo):</Text>
          <Select
            data={centrosDisponiveis.filter((c: any) => {
              // Mesmo tipo de processo da aba ativa, usando o tipoProcessoCodigo
              // do próprio item (inclui centros sem etapas no painel).
              if (c.disponivelProgramacao === false) return false
              return getCategoriaCentro(c.tipoProcessoCodigo) === activeTab
            })}
            value={centroDestinoLote}
            onChange={setCentroDestinoLote}
            searchable
            placeholder="Selecione o grupo destino..."
          />
          <Button
            fullWidth
            color="blue"
            loading={acaoLoteLoading}
            disabled={!centroDestinoLote}
            onClick={acaoLoteMover}
          >
            Confirmar Mover
          </Button>
        </Stack>
      </Modal>

      {/* Modal: Mover em lote para uma posição específica na fila (mesmo grupo) */}
      <Modal opened={modalMoverPosicao} onClose={() => { setModalMoverPosicao(false); setPosicaoDestinoLote('') }} title={`Mover ${selectedEtapas.size} etapa(s) para uma posição`} centered>
        <Stack gap="md">
          {(() => {
            const centro = centroUnicoDasSelecionadas()
            if (!centro) {
              return (
                <Text size="sm" c="orange">
                  As etapas selecionadas estão em grupos diferentes. Para reordenar a posição na fila,
                  selecione apenas etapas de um mesmo grupo.
                </Text>
              )
            }
            const total = centro.etapas.length
            return (
              <>
                <Text size="sm" c="dimmed">
                  Grupo <strong>{centro.centro.descricao}</strong> ({total} na fila). As etapas selecionadas
                  vão para a posição informada, mantendo a ordem entre elas.
                </Text>
                <NumberInput
                  label="Posição de destino"
                  description={`1 = topo da fila, ${total} = final`}
                  placeholder="Ex: 1"
                  min={1}
                  max={total}
                  value={posicaoDestinoLote}
                  onChange={(v) => setPosicaoDestinoLote(typeof v === 'number' ? v : '')}
                />
                <Button
                  fullWidth
                  color="grape"
                  loading={acaoLoteLoading}
                  disabled={!posicaoDestinoLote}
                  onClick={acaoLoteMoverPosicao}
                >
                  Confirmar Reordenação
                </Button>
              </>
            )
          })()}
        </Stack>
      </Modal>

      {/* Modal: Mover OS para outro grupo */}
      <Modal opened={!!modalMover} onClose={() => setModalMover(null)} title={`Mover OS #${modalMover?.opNumero} para outro grupo`} centered>
        <Stack gap="md">
          <Text size="sm" c="dimmed">Selecione o grupo de destino (mesma aba):</Text>
          <Select
            data={centrosDisponiveis.filter((c: any) => {
              if (c.value === modalMover?.centroAtualId) return false
              if (c.disponivelProgramacao === false) return false
              // Mesma categoria (tipo de processo). O tipoProcessoCodigo agora vem
              // no próprio item de centrosDisponiveis (não depende de o centro ter
              // etapas no painel), então centros vazios do mesmo processo aparecem.
              const centroAtual = painel?.centros?.find((ct: any) => ct.centro.id === modalMover?.centroAtualId)
              const categoriaAtual = getCategoriaCentro(centroAtual?.centro?.tipoProcesso?.codigo)
              const categoriaOpcao = getCategoriaCentro(c.tipoProcessoCodigo)
              return categoriaOpcao === categoriaAtual
            })}
            searchable
            placeholder="Selecione o grupo destino..."
            onChange={(val) => { if (val && modalMover) moverEtapaParaGrupo(modalMover.etapaId, val) }}
            nothingFoundMessage="Nenhum grupo encontrado na mesma aba"
          />
        </Stack>
      </Modal>

      {/* Modal — Configurar colunas (grid + impressão) por tipo de processo */}
      <Modal opened={modalColunasImpressao} onClose={() => setModalColunasImpressao(false)} title="Configurar Colunas" size="lg">
        <Stack gap="md">
          <Text size="sm" c="dimmed">Selecione as colunas que deseja exibir no grid (tela) e na impressão para cada tipo de processo.</Text>

          <Text size="sm" fw={600}>Colunas do Grid (visualização na tela)</Text>
          <Tabs defaultValue={tiposProcesso[0]?.codigo?.toLowerCase()}>
            <Tabs.List>
              {tiposProcesso.map((tp: any) => (
                <Tabs.Tab key={tp.codigo} value={tp.codigo.toLowerCase()}>{tp.descricao}</Tabs.Tab>
              ))}
            </Tabs.List>
            {tiposProcesso.map((tp: any) => {
              const key = tp.codigo.toLowerCase()
              return (
                <Tabs.Panel key={tp.codigo} value={key} pt="sm">
                  <Group gap="xs" wrap="wrap">
                    {COLUNAS_DISPONIVEIS.map(col => (
                      <Checkbox
                        key={col.id}
                        label={col.label}
                        size="xs"
                        checked={(colunasGridEditando[key] || []).includes(col.id)}
                        onChange={() => toggleColunaGridEditando(key, col.id)}
                      />
                    ))}
                  </Group>
                </Tabs.Panel>
              )
            })}
          </Tabs>

          <Text size="sm" fw={600} mt="md">Colunas de Impressão (relatório)</Text>
          <Tabs defaultValue={tiposProcesso[0]?.codigo?.toLowerCase()}>
            <Tabs.List>
              {tiposProcesso.map((tp: any) => (
                <Tabs.Tab key={`imp-${tp.codigo}`} value={tp.codigo.toLowerCase()}>{tp.descricao}</Tabs.Tab>
              ))}
            </Tabs.List>
            {tiposProcesso.map((tp: any) => {
              const key = tp.codigo.toLowerCase()
              return (
                <Tabs.Panel key={`imp-${tp.codigo}`} value={key} pt="sm">
                  <Group gap="xs" wrap="wrap">
                    {COLUNAS_DISPONIVEIS.map(col => (
                      <Checkbox
                        key={col.id}
                        label={col.label}
                        size="xs"
                        checked={(colunasEditando[key] || []).includes(col.id)}
                        onChange={() => toggleColunaEditando(key, col.id)}
                      />
                    ))}
                  </Group>
                </Tabs.Panel>
              )
            })}
          </Tabs>

          <Group justify="flex-end">
            <Button variant="subtle" onClick={() => setModalColunasImpressao(false)}>Cancelar</Button>
            <Button onClick={salvarConfigColunas}>Salvar</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Context menu (right-click) para etapas */}
      {contextMenu && (
        <Box
          style={{
            position: 'fixed',
            top: contextMenu.y,
            left: contextMenu.x,
            zIndex: 9999,
            background: 'var(--mantine-color-body)',
            border: '1px solid var(--mantine-color-default-border)',
            borderRadius: 6,
            padding: 4,
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: 200,
          }}
          onClick={() => setContextMenu(null)}
        >
          <Stack gap={0}>
            {/* Desagrupar / Reagrupar planos (CAIXA/TAMPA) — só para etapas com
                plano. Desagrupar: as etapas viram linhas independentes e
                arrastáveis (sequenciar planos separadamente). Reagrupar: volta
                ao bloco pai/filho. Spec pcp-desagrupar-planos-fila. */}
            {contextMenu.etapa.plano?.nome && contextMenu.etapa.opId && contextMenu.centro?.centro?.id && (() => {
              const centroIdCtx = contextMenu.centro.centro.id as string
              const opIdCtx = contextMenu.etapa.opId as string
              const estaDesagrupada = planosDesagrupados.has(`${centroIdCtx}:${opIdCtx}`)
              return (
                <>
                  <UnstyledButton
                    px="sm" py={6}
                    style={{ borderRadius: 4, fontSize: 13 }}
                    className="mantine-Menu-item"
                    onClick={() => {
                      toggleDesagrupado(centroIdCtx, opIdCtx)
                      setContextMenu(null)
                    }}
                  >
                    {estaDesagrupada ? 'Reagrupar planos' : 'Desagrupar planos'}
                  </UnstyledButton>
                  <Divider my={2} />
                </>
              )
            })()}
            <UnstyledButton
              px="sm" py={6}
              style={{ borderRadius: 4, fontSize: 13 }}
              className="mantine-Menu-item"
              onClick={() => {
                setModalMaquinasTempos({ opId: contextMenu.etapa.opId })
                setContextMenu(null)
              }}
            >
              Máquinas e Tempos
            </UnstyledButton>
            <UnstyledButton
              px="sm" py={6}
              style={{ borderRadius: 4, fontSize: 13 }}
              className="mantine-Menu-item"
              onClick={() => {
                setModalApontamentoCompleto({
                  id: contextMenu.etapa.id,
                  opId: contextMenu.etapa.opId,
                  opNumero: contextMenu.etapa.opNumero,
                  clienteNome: contextMenu.etapa.clienteNome,
                  produtoNome: contextMenu.etapa.produtoNome,
                  descricao: contextMenu.etapa.descricao,
                  status: contextMenu.etapa.status,
                  quantidade: contextMenu.etapa.quantidade,
                  quantidadeProduzida: contextMenu.etapa.quantidadeProduzida,
                  percentual: contextMenu.etapa.percentual,
                  dataEntrega: contextMenu.etapa.dataEntrega,
                  dataInicioReal: contextMenu.etapa.dataInicioReal,
                  centroNome: contextMenu.centro?.centro?.descricao || contextMenu.centro?.centro?.codigo || null,
                  tipoProcessoCodigo: contextMenu.centro?.centro?.tipoProcesso?.codigo || null,
                  tiragem: contextMenu.etapa.tiragem,
                  tempoSetupMinutos: contextMenu.etapa.tempoSetupMinutos,
                  tempoOperacaoCalculado: contextMenu.etapa.tempoOperacaoCalculado,
                  prioridade: contextMenu.etapa.prioridade,
                })
                setContextMenu(null)
              }}
            >
              Apontamento Completo
            </UnstyledButton>
            <UnstyledButton
              px="sm" py={6}
              style={{ borderRadius: 4, fontSize: 13 }}
              className="mantine-Menu-item"
              onClick={() => {
                setModalMover({
                  etapaId: contextMenu.etapa.id,
                  opNumero: contextMenu.etapa.opNumero,
                  centroAtualId: contextMenu.centro?.centro?.id || '',
                  centroDescricao: contextMenu.centro?.centro?.descricao || '',
                })
                setContextMenu(null)
              }}
            >
              Mover para outro grupo
            </UnstyledButton>
            {(isAdmin || minhasPermissoes?.isAdmin || minhasPermissoes?.podeAguardarCartao === true) && contextMenu.etapa.opId && (
              <UnstyledButton
                px="sm" py={6}
                style={{ borderRadius: 4, fontSize: 13, color: 'var(--mantine-color-orange-6)' }}
                className="mantine-Menu-item"
                onClick={() => {
                  const alvo = { opId: contextMenu.etapa.opId as string, opNumero: contextMenu.etapa.opNumero }
                  setContextMenu(null)
                  enviarParaAguardandoCartao(alvo.opId, alvo.opNumero)
                }}
              >
                Enviar para Aguardando Cartão
              </UnstyledButton>
            )}
            {contextMenu.etapa.status === 'PENDENTE' && (
              <UnstyledButton
                px="sm" py={6}
                style={{ borderRadius: 4, fontSize: 13 }}
                className="mantine-Menu-item"
                onClick={() => {
                  setBaseDesmembrar('QUANTIDADE')
                  setModalDesmembrar({
                    etapaId: contextMenu.etapa.id,
                    opNumero: contextMenu.etapa.opNumero,
                    quantidade: contextMenu.etapa.quantidade,
                    tiragem: contextMenu.etapa.tiragem || contextMenu.etapa.quantidade,
                    descricao: contextMenu.etapa.descricao || contextMenu.etapa.produtoNome || '',
                  })
                  setContextMenu(null)
                }}
              >
                Desmembrar
              </UnstyledButton>
            )}
            {contextMenu.etapa.status !== 'CONCLUIDA' && !contextMenu.etapa.terceirizada && (
              <UnstyledButton
                px="sm" py={6}
                style={{ borderRadius: 4, fontSize: 13 }}
                className="mantine-Menu-item"
                onClick={async () => {
                  const etapaId = contextMenu.etapa.id
                  setContextMenu(null)
                  const nome = window.prompt('Enviar esta etapa ao terceiro.\nNome do terceiro (opcional):', '')
                  if (nome === null) return
                  try {
                    await api.patch(`/pcp/etapas/${etapaId}/terceirizar`, { terceirizada: true, nome: nome.trim() || null })
                    notifications.show({ title: 'Terceirização', message: 'Etapa enviada ao terceiro. A previsão das etapas seguintes fica pausada até o retorno.', color: 'blue' })
                    carregar()
                  } catch (err: any) {
                    notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao terceirizar a etapa', color: 'red' })
                  }
                }}
              >
                Enviar ao terceiro
              </UnstyledButton>
            )}
            {contextMenu.etapa.terceirizada && !contextMenu.etapa.terceiroRetornoEm && contextMenu.etapa.status !== 'CONCLUIDA' && (
              <>
                <UnstyledButton
                  px="sm" py={6}
                  style={{ borderRadius: 4, fontSize: 13, color: 'var(--mantine-color-green-7)' }}
                  className="mantine-Menu-item"
                  onClick={async () => {
                    const etapaId = contextMenu.etapa.id
                    setContextMenu(null)
                    const qtd = window.prompt('Retorno do terceiro. Quantidade recebida (deixe vazio para não lançar):', '')
                    if (qtd === null) return
                    const n = qtd.trim() === '' ? undefined : Number(qtd.replace(/\./g, '').replace(',', '.'))
                    if (n !== undefined && (!Number.isFinite(n) || n < 0)) {
                      notifications.show({ title: 'Quantidade inválida', message: 'Informe um número válido.', color: 'red' })
                      return
                    }
                    try {
                      await api.patch(`/pcp/etapas/${etapaId}/terceiro-retorno`, { quantidadeProduzida: n })
                      notifications.show({ title: 'Terceirização', message: 'Retorno informado. Etapa concluída e previsão retomada.', color: 'green' })
                      carregar()
                    } catch (err: any) {
                      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao informar o retorno', color: 'red' })
                    }
                  }}
                >
                  Informar retorno do terceiro
                </UnstyledButton>
                <UnstyledButton
                  px="sm" py={6}
                  style={{ borderRadius: 4, fontSize: 13 }}
                  className="mantine-Menu-item"
                  onClick={async () => {
                    const etapaId = contextMenu.etapa.id
                    setContextMenu(null)
                    if (!window.confirm('Desfazer a terceirização e voltar a produzir internamente?')) return
                    try {
                      await api.patch(`/pcp/etapas/${etapaId}/terceirizar`, { terceirizada: false })
                      carregar()
                    } catch (err: any) {
                      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao desfazer', color: 'red' })
                    }
                  }}
                >
                  Desfazer terceirização
                </UnstyledButton>
              </>
            )}
            {(contextMenu.etapa.status === 'EM_ANDAMENTO' || contextMenu.etapa.status === 'PAUSADA') && contextMenu.centro?.centro?.id && podeExecutar('podeDesmembrar', contextMenu.centro.centro.tipoProcessoId) && (
              <UnstyledButton
                px="sm" py={6}
                style={{ borderRadius: 4, fontSize: 13 }}
                className="mantine-Menu-item"
                onClick={() => {
                  abrirQuebra(contextMenu.etapa, contextMenu.centro.centro.id)
                  setContextMenu(null)
                }}
              >
                Quebrar produção
              </UnstyledButton>
            )}
          </Stack>
        </Box>
      )}

      {/* Modal: Máquinas e Tempos */}
      <ModalMaquinasTempos
        opened={!!modalMaquinasTempos}
        onClose={() => setModalMaquinasTempos(null)}
        opId={modalMaquinasTempos?.opId || null}
        onSaved={() => carregar()}
      />

      {/* Modal: Apontamento Completo */}
      <ModalApontamentoCompleto
        opened={!!modalApontamentoCompleto}
        onClose={() => setModalApontamentoCompleto(null)}
        etapa={modalApontamentoCompleto}
        onAction={() => carregar()}
      />

      {/* CSS for flash highlight animation + print styles */}
      <style>{`
        @keyframes flash-highlight {
          0% { background-color: var(--mantine-color-yellow-light-hover); }
          100% { background-color: transparent; }
        }
        @media print {
          /* Esconder sidebar, header, filtros e botões de ação */
          nav, header, aside, .mantine-AppShell-navbar, .mantine-AppShell-header,
          .no-print, [class*="AppShell-navbar"], [class*="AppShell-header"] {
            display: none !important;
          }
          /* Expandir conteúdo principal */
          .mantine-AppShell-main, main {
            padding: 0 !important;
            margin: 0 !important;
          }
          /* Esconder grip de drag, filtros e botões de ação nas linhas */
          td:first-child, th:first-child,
          td:last-child, th:last-child {
            display: none !important;
          }
          /* Ajustar tamanho da fonte para impressão */
          table { font-size: 9px !important; }
          th, td { padding: 2px 4px !important; }
          /* Forçar todas as seções abertas */
          [data-mantine-collapse] { display: block !important; height: auto !important; overflow: visible !important; }
          /* Remover scroll */
          * { overflow: visible !important; }
          /* Orientação paisagem */
          @page { size: landscape; margin: 8mm; }
        }
      `}</style>
    </Stack>
  )
}
