'use client'

/**
 * Campos de seleção para códigos fiscais, usando as tabelas auxiliares do sistema:
 *  - BuscaTabelaFiscal: NCM, CFOP e CEST com busca no servidor (código ou descrição);
 *  - SelectCst: CST de ICMS/IPI/PIS/COFINS e CSOSN (tabela oficial do servidor);
 *  - SelectCodigo / AutocompleteCodigo: listas oficiais pequenas (unidade, tipo do item SPED,
 *    enquadramento do IPI, CST/cClassTrib IBS/CBS, país Bacen).
 * O valor gravado é sempre só o código; valor fora da lista continua visível (marcado).
 */
import { Autocomplete, Loader, Select, type SelectProps } from '@mantine/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/lib/api'

export interface OpcaoCodigo {
  value: string
  label: string
}

const comCodigo = (codigo: string, descricao: string) => `${codigo} - ${descricao}`

/** Garante que o valor atual apareça na lista mesmo quando não está nela. */
function incluirAtual(opcoes: OpcaoCodigo[], valor: string | null | undefined, rotuloAtual?: string): OpcaoCodigo[] {
  const v = (valor ?? '').trim()
  if (!v || opcoes.some((o) => o.value === v)) return opcoes
  return [{ value: v, label: rotuloAtual ?? `${v} (fora da tabela)` }, ...opcoes]
}

// ─── Listas oficiais ──────────────────────────────────────────────────────────────

export const UNIDADES_COMERCIAIS: OpcaoCodigo[] = [
  ['UN', 'Unidade'], ['PC', 'Peça'], ['CX', 'Caixa'], ['KG', 'Quilograma'], ['G', 'Grama'], ['TON', 'Tonelada'],
  ['MI', 'Milheiro'], ['CT', 'Cento'], ['DZ', 'Dúzia'], ['FD', 'Fardo'], ['PT', 'Pacote'], ['RL', 'Rolo'],
  ['FL', 'Folha'], ['RS', 'Resma'], ['JG', 'Jogo'], ['KIT', 'Kit'], ['PAR', 'Par'], ['LT', 'Litro'], ['ML', 'Mililitro'],
  ['MT', 'Metro'], ['M2', 'Metro quadrado'], ['M3', 'Metro cúbico'],
].map(([v, d]) => ({ value: v, label: comCodigo(v, d) }))

/** Registro 0200 do SPED (campo TIPO_ITEM). */
export const TIPOS_ITEM_SPED: OpcaoCodigo[] = [
  ['00', 'Mercadoria para revenda'], ['01', 'Matéria-prima'], ['02', 'Embalagem'], ['03', 'Produto em processo'],
  ['04', 'Produto acabado'], ['05', 'Subproduto'], ['06', 'Produto intermediário'], ['07', 'Material de uso e consumo'],
  ['08', 'Ativo imobilizado'], ['09', 'Serviços'], ['10', 'Outros insumos'], ['99', 'Outras'],
].map(([v, d]) => ({ value: v, label: comCodigo(v, d) }))

/** Código de enquadramento legal do IPI (os mais usados; aceita outro código digitado). */
export const ENQUADRAMENTOS_IPI: OpcaoCodigo[] = [
  ['999', 'Tributação normal do IPI'],
  ['001', 'Imunidade: livros, jornais, periódicos e o papel destinado à sua impressão'],
  ['002', 'Imunidade: produtos industrializados destinados ao exterior'],
  ['003', 'Imunidade: ouro definido em lei como ativo financeiro'],
  ['004', 'Imunidade: energia elétrica, derivados de petróleo, combustíveis e minerais do País'],
].map(([v, d]) => ({ value: v, label: comCodigo(v, d) }))

/** CST do IBS/CBS (reforma tributária). */
export const CSTS_IBS_CBS: OpcaoCodigo[] = [
  ['000', 'Tributação integral'], ['010', 'Tributação com alíquotas uniformes'], ['200', 'Alíquota reduzida'],
  ['220', 'Alíquota fixa'], ['400', 'Isenção'], ['410', 'Imunidade e não incidência'], ['510', 'Diferimento'],
  ['550', 'Suspensão'], ['620', 'Tributação monofásica'], ['800', 'Transferência de crédito'], ['810', 'Ajustes'],
].map(([v, d]) => ({ value: v, label: comCodigo(v, d) }))

export const CCLASSTRIB_COMUNS: OpcaoCodigo[] = [
  ['000001', 'Situações tributadas integralmente pelo IBS e CBS'],
  ['410004', 'Exportação de bens e serviços'],
].map(([v, d]) => ({ value: v, label: comCodigo(v, d) }))

/** Países (código Bacen, 4 dígitos) mais usados; aceita outro código digitado. */
export const PAISES_BACEN: Array<OpcaoCodigo & { nome: string }> = [
  ['1058', 'Brasil'], ['0639', 'Argentina'], ['5860', 'Paraguai'], ['8451', 'Uruguai'], ['1589', 'Chile'],
  ['0973', 'Bolívia'], ['5894', 'Peru'], ['1694', 'Colômbia'], ['2399', 'Equador'], ['8508', 'Venezuela'],
  ['4936', 'México'], ['2496', 'Estados Unidos'], ['1490', 'Canadá'], ['1600', 'China'], ['3999', 'Japão'],
  ['0230', 'Alemanha'], ['6076', 'Portugal'], ['2453', 'Espanha'], ['3867', 'Itália'], ['2755', 'França'],
  ['6289', 'Reino Unido'], ['0400', 'Angola'],
].map(([v, d]) => ({ value: v, label: comCodigo(v, d), nome: d }))

// ─── Select de lista fixa ─────────────────────────────────────────────────────────

type BaseProps = Omit<SelectProps, 'data' | 'value' | 'onChange'> & {
  value: string | null | undefined
  onChange: (codigo: string) => void
}

export function SelectCodigo({ opcoes, value, onChange, ...rest }: BaseProps & { opcoes: OpcaoCodigo[] }) {
  return (
    <Select
      searchable
      clearable
      nothingFoundMessage="Nenhum código"
      comboboxProps={{ withinPortal: true }}
      {...rest}
      data={incluirAtual(opcoes, value)}
      value={value || null}
      onChange={(v) => onChange(v ?? '')}
    />
  )
}

/** Lista de sugestões que aceita também código digitado (grava só o código). */
export function AutocompleteCodigo({
  opcoes, value, onChange, maxLength, ...rest
}: { opcoes: OpcaoCodigo[]; value: string | null | undefined; onChange: (codigo: string) => void; maxLength?: number } & Record<string, any>) {
  const porRotulo = useMemo(() => new Map(opcoes.map((o) => [o.label, o.value])), [opcoes])
  const rotuloAtual = opcoes.find((o) => o.value === value)?.label
  const [texto, setTexto] = useState(rotuloAtual ?? value ?? '')
  useEffect(() => { setTexto(opcoes.find((o) => o.value === value)?.label ?? value ?? '') }, [value, opcoes])
  return (
    <Autocomplete
      {...rest}
      data={opcoes.map((o) => o.label)}
      value={texto}
      limit={30}
      comboboxProps={{ withinPortal: true }}
      onChange={(t) => {
        const codigo = porRotulo.get(t)
        if (codigo) { setTexto(t); onChange(codigo); return }
        const limpo = maxLength ? t.slice(0, maxLength) : t
        setTexto(limpo)
        onChange(limpo.trim())
      }}
      onBlur={() => setTexto(opcoes.find((o) => o.value === value)?.label ?? value ?? '')}
    />
  )
}

// ─── CST/CSOSN da tabela oficial do servidor ──────────────────────────────────────

type TipoCst = 'ICMS' | 'IPI' | 'PIS' | 'COFINS' | 'CSOSN'
const cacheCst = new Map<TipoCst, Promise<OpcaoCodigo[]>>()

function carregarCst(tipo: TipoCst): Promise<OpcaoCodigo[]> {
  if (!cacheCst.has(tipo)) {
    const req = (tipo === 'CSOSN'
      ? api.get('/fiscal/cadastros/csosn')
      : api.get('/fiscal/cadastros/cst', { params: { tipo } })
    )
      .then(({ data }) => ((data?.data ?? []) as Array<{ codigo: string; descricao: string }>).map((c) => ({ value: c.codigo, label: comCodigo(c.codigo, c.descricao) })))
      .catch(() => { cacheCst.delete(tipo); return [] as OpcaoCodigo[] })
    cacheCst.set(tipo, req)
  }
  return cacheCst.get(tipo)!
}

export function SelectCst({ tipo, ...rest }: BaseProps & { tipo: TipoCst }) {
  const [opcoes, setOpcoes] = useState<OpcaoCodigo[]>([])
  useEffect(() => { let vivo = true; carregarCst(tipo).then((o) => vivo && setOpcoes(o)); return () => { vivo = false } }, [tipo])
  return <SelectCodigo opcoes={opcoes} {...rest} />
}

// ─── NCM / CFOP / CEST com busca no servidor ──────────────────────────────────────

export interface ItemTabelaFiscal {
  codigo: string
  descricao: string
  aliqIPI?: number | string | null
}

type Tabela = 'ncm' | 'cfop' | 'cest'
const ROTA: Record<Tabela, string> = { ncm: '/fiscal/cadastros/ncm', cfop: '/fiscal/cadastros/cfop', cest: '/fiscal/cadastros/cest' }

export function BuscaTabelaFiscal({
  tabela, value, onChange, onSelecionar, filtro, ...rest
}: BaseProps & {
  tabela: Tabela
  /** Recebe o registro escolhido (ex.: para sugerir o IPI do NCM). */
  onSelecionar?: (item: ItemTabelaFiscal | null) => void
  /** Filtros extras da rota (ex.: { tipo: 'SAIDA' } no CFOP, { ncm } no CEST). */
  filtro?: Record<string, string | undefined>
}) {
  const [busca, setBusca] = useState('')
  const [itens, setItens] = useState<ItemTabelaFiscal[]>([])
  const [rotuloAtual, setRotuloAtual] = useState<string | undefined>()
  const [carregando, setCarregando] = useState(false)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const chaveFiltro = JSON.stringify(filtro ?? {})

  // Descrição do código já gravado.
  useEffect(() => {
    const v = (value ?? '').trim()
    if (!v) { setRotuloAtual(undefined); return }
    if (itens.some((i) => i.codigo === v)) return
    let vivo = true
    api.get(`${ROTA[tabela]}/${v}`)
      .then(({ data }) => vivo && setRotuloAtual(comCodigo(data.codigo, data.descricao)))
      .catch(() => vivo && setRotuloAtual(`${v} (não encontrado na tabela)`))
    return () => { vivo = false }
  }, [value, tabela])

  // Busca com espera de 300 ms; se o filtro (ex.: CEST por NCM) não trouxer nada, busca sem ele.
  useEffect(() => {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(async () => {
      setCarregando(true)
      try {
        const q = busca.includes(' - ') ? busca.split(' - ')[0] : busca
        const params = { q: q || undefined, pageSize: 50, ...(filtro ?? {}) }
        let { data } = await api.get(ROTA[tabela], { params })
        if ((data?.data ?? []).length === 0 && filtro && Object.values(filtro).some(Boolean)) {
          ({ data } = await api.get(ROTA[tabela], { params: { q: q || undefined, pageSize: 50 } }))
        }
        setItens(data?.data ?? [])
      } catch {
        setItens([])
      } finally {
        setCarregando(false)
      }
    }, 300)
    return () => { if (temporizador.current) clearTimeout(temporizador.current) }
  }, [busca, tabela, chaveFiltro])

  const opcoes = incluirAtual(itens.map((i) => ({ value: i.codigo, label: comCodigo(i.codigo, i.descricao) })), value, rotuloAtual)

  return (
    <Select
      searchable
      clearable
      filter={({ options }) => options}
      nothingFoundMessage={carregando ? 'Buscando…' : 'Nada encontrado'}
      rightSection={carregando ? <Loader size={12} /> : undefined}
      comboboxProps={{ withinPortal: true }}
      {...rest}
      data={opcoes}
      value={value || null}
      searchValue={busca}
      onSearchChange={setBusca}
      onChange={(v) => {
        onChange(v ?? '')
        const item = itens.find((i) => i.codigo === v) ?? null
        if (item) setRotuloAtual(comCodigo(item.codigo, item.descricao))
        onSelecionar?.(item)
      }}
    />
  )
}
