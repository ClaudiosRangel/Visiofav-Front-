'use client'
/**
 * Grade de variações de uma família (ex.: Q-odor Floral, Jasmim, Lavanda...): uma linha por variação,
 * uma coluna por entrega (data ou mês). O representante informa a quantidade de cada variação em
 * cada entrega; a soma vira a quantidade total do pedido.
 */
import { ActionIcon, Button, Group, NumberInput, ScrollArea, Stack, Table, Text, TextInput } from '@mantine/core'
import { IconPlus, IconTrash, IconCopy } from '@tabler/icons-react'
import {
  CampoDataOuMes, SeletorModoProgramacao, dataValida, type EntregaApi, type ModoProgramacao,
} from './EntregasFracionadas'

export interface VariacaoFamilia { sigla: string; descricao: string; ultimaQuantidade?: number | null }

/** Prefixo da chave de variação digitada no pedido Novo (ainda sem Sigla). */
export const PREFIXO_NOVA = 'nova-'
let seqNova = 0
export function novaVariacao(descricao = ''): VariacaoFamilia {
  seqNova += 1
  return { sigla: `${PREFIXO_NOVA}${Date.now().toString(36)}-${seqNova}`, descricao }
}
const ehNova = (v: VariacaoFamilia) => v.sigla.startsWith(PREFIXO_NOVA)

export interface GradeEstado {
  modo: ModoProgramacao
  /** Datas ("AAAA-MM-DD") ou meses ("AAAA-MM"), uma por coluna. */
  colunas: string[]
  /** Quantidade por variação (sigla) e coluna. */
  qtd: Record<string, Array<number | ''>>
}

export function gradeVazia(variacoes: VariacaoFamilia[], modo: ModoProgramacao = 'MES'): GradeEstado {
  return { modo, colunas: [''], qtd: Object.fromEntries(variacoes.map((v) => [v.sigla, ['']])) }
}

const num = (v: number | '' | undefined) => (typeof v === 'number' && v > 0 ? v : 0)

/** Entregas no formato da API (uma por variação e coluna com quantidade). */
export function gradeParaEntregas(g: GradeEstado, variacoes: VariacaoFamilia[]): EntregaApi[] {
  const out: EntregaApi[] = []
  g.colunas.forEach((data, c) => {
    if (!dataValida(data, g.modo)) return
    for (const v of variacoes) {
      const q = num(g.qtd[v.sigla]?.[c])
      if (q > 0) {
        out.push({
          data, quantidade: q, ...(g.modo === 'MES' ? { porMes: true } : {}),
          variacao: { sigla: ehNova(v) ? '' : v.sigla, descricao: v.descricao.trim() },
        })
      }
    }
  })
  return out
}

export function totalGrade(g: GradeEstado): number {
  return Object.values(g.qtd).reduce((s, linha) => s + linha.reduce<number>((a, q) => a + num(q), 0), 0)
}

/** O que falta para a grade valer (vazio = ok). */
export function pendenciasGrade(g: GradeEstado, variacoes: VariacaoFamilia[] = []): string[] {
  const p: string[] = []
  if (variacoes.some((v) => ehNova(v) && !v.descricao.trim() && num((g.qtd[v.sigla] ?? []).reduce<number>((a, q) => a + num(q), 0)) > 0)) {
    p.push('Nome de cada variação')
  }
  const nomes = variacoes.filter(ehNova).map((v) => v.descricao.trim().toUpperCase()).filter(Boolean)
  if (new Set(nomes).size !== nomes.length) p.push('Variações com nomes repetidos')
  const preenchidas = g.colunas.map((_, c) => Object.values(g.qtd).some((l) => num(l[c]) > 0))
  if (!preenchidas.some(Boolean)) p.push('Quantidade de pelo menos uma variação')
  if (g.colunas.some((d, c) => preenchidas[c] && !dataValida(d, g.modo))) {
    p.push(g.modo === 'MES' ? 'Mês de cada entrega da grade' : 'Data de cada entrega da grade')
  }
  return p
}

export default function GradeVariacoes({
  variacoes, value, onChange, onVariacoesChange,
}: {
  variacoes: VariacaoFamilia[]
  value: GradeEstado
  onChange: (g: GradeEstado) => void
  /** Informado = o representante digita, inclui e remove variações (pedido Novo). */
  onVariacoesChange?: (v: VariacaoFamilia[]) => void
}) {
  const editavel = !!onVariacoesChange
  const incluirVariacao = () => {
    const nv = novaVariacao()
    onVariacoesChange?.([...variacoes, nv])
    onChange({ ...value, qtd: { ...value.qtd, [nv.sigla]: value.colunas.map(() => '') } })
  }
  const removerVariacao = (sigla: string) => {
    onVariacoesChange?.(variacoes.filter((v) => v.sigla !== sigla))
    const { [sigla]: _removida, ...resto } = value.qtd
    onChange({ ...value, qtd: resto })
  }
  const fmt = (n: number) => n.toLocaleString('pt-BR')
  const setQtd = (sigla: string, c: number, q: number | '') =>
    onChange({ ...value, qtd: { ...value.qtd, [sigla]: value.colunas.map((_, i) => (i === c ? q : value.qtd[sigla]?.[i] ?? '')) } })
  const addColuna = () => onChange({
    ...value, colunas: [...value.colunas, ''],
    qtd: Object.fromEntries(variacoes.map((v) => [v.sigla, [...(value.qtd[v.sigla] ?? []), '']])),
  })
  const delColuna = (c: number) => onChange({
    ...value, colunas: value.colunas.filter((_, i) => i !== c),
    qtd: Object.fromEntries(variacoes.map((v) => [v.sigla, (value.qtd[v.sigla] ?? []).filter((_, i) => i !== c)])),
  })
  const usarUltimas = () => onChange({
    ...value,
    qtd: Object.fromEntries(variacoes.map((v) => [v.sigla, value.colunas.map((_, i) =>
      i === 0 && v.ultimaQuantidade ? v.ultimaQuantidade : value.qtd[v.sigla]?.[i] ?? '')])),
  })
  const totalColuna = (c: number) => variacoes.reduce((s, v) => s + num(value.qtd[v.sigla]?.[c]), 0)
  const totalLinha = (sigla: string) => (value.qtd[sigla] ?? []).reduce<number>((s, q) => s + num(q), 0)
  const total = totalGrade(value)

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="flex-end">
        <div>
          <Text size="sm" fw={600}>Quantidade por variação <span style={{ color: 'var(--mantine-color-red-6)' }}>*</span></Text>
          <Text size="xs" c="dimmed">
            {editavel
              ? 'Digite o nome de cada variação (cor, sabor, versão). Uma coluna por entrega.'
              : 'Uma coluna por entrega. Deixe em branco a variação que não vai neste pedido.'}
          </Text>
        </div>
        <SeletorModoProgramacao value={value.modo} onChange={(m) => onChange({
          ...value, modo: m,
          colunas: value.colunas.map((d) => (m === 'MES' ? (/^\d{4}-\d{2}/.test(d) ? d.slice(0, 7) : '') : '')),
        })} />
      </Group>
      <ScrollArea type="auto" offsetScrollbars>
        <Table withTableBorder withColumnBorders striped verticalSpacing={4} miw={420 + value.colunas.length * 150}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ minWidth: 260 }}>Variação</Table.Th>
              {value.colunas.map((d, c) => (
                <Table.Th key={c} style={{ minWidth: 150 }}>
                  <Group gap={4} wrap="nowrap">
                    <CampoDataOuMes modo={value.modo} value={d}
                      ariaLabel={`${value.modo === 'MES' ? 'Mês' : 'Data'} da entrega ${c + 1}`}
                      onChange={(v) => onChange({ ...value, colunas: value.colunas.map((x, i) => (i === c ? v : x)) })} />
                    <ActionIcon variant="subtle" color="red" size="sm" aria-label="Remover entrega"
                      disabled={value.colunas.length <= 1} onClick={() => delColuna(c)}>
                      <IconTrash size={14} />
                    </ActionIcon>
                  </Group>
                </Table.Th>
              ))}
              <Table.Th style={{ minWidth: 100, textAlign: 'right' }}>Total</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {variacoes.map((v) => (
              <Table.Tr key={v.sigla}>
                <Table.Td>
                  {editavel && ehNova(v) ? (
                    <Group gap={4} wrap="nowrap">
                      <TextInput size="xs" placeholder="Ex.: Lavanda" maxLength={200} style={{ flex: 1 }}
                        aria-label="Nome da variação" value={v.descricao}
                        onChange={(e) => onVariacoesChange?.(variacoes.map((x) => (x.sigla === v.sigla ? { ...x, descricao: e.currentTarget.value } : x)))} />
                      <ActionIcon variant="subtle" color="red" size="sm" aria-label="Remover variação"
                        disabled={variacoes.length <= 1} onClick={() => removerVariacao(v.sigla)}>
                        <IconTrash size={14} />
                      </ActionIcon>
                    </Group>
                  ) : (
                    <>
                      <Text size="sm" lh={1.2}>{v.descricao}</Text>
                      <Text size="xs" c="dimmed">
                        Sigla {v.sigla}{v.ultimaQuantidade ? ` · último pedido ${fmt(v.ultimaQuantidade)}` : ''}
                      </Text>
                    </>
                  )}
                </Table.Td>
                {value.colunas.map((_, c) => (
                  <Table.Td key={c}>
                    <NumberInput size="xs" min={0} hideControls allowDecimal={false} thousandSeparator="." decimalSeparator=","
                      aria-label={`Quantidade de ${v.descricao} na entrega ${c + 1}`}
                      value={value.qtd[v.sigla]?.[c] ?? ''}
                      onChange={(q) => setQtd(v.sigla, c, typeof q === 'number' ? q : '')} />
                  </Table.Td>
                ))}
                <Table.Td style={{ textAlign: 'right' }}><Text size="sm" fw={500}>{fmt(totalLinha(v.sigla))}</Text></Table.Td>
              </Table.Tr>
            ))}
            <Table.Tr>
              <Table.Td><Text size="sm" fw={700}>Total da entrega</Text></Table.Td>
              {value.colunas.map((_, c) => (
                <Table.Td key={c}><Text size="sm" fw={700}>{fmt(totalColuna(c))}</Text></Table.Td>
              ))}
              <Table.Td style={{ textAlign: 'right' }}><Text size="sm" fw={700}>{fmt(total)}</Text></Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Group gap="xs">
        {editavel && (
          <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} disabled={variacoes.length >= 40} onClick={incluirVariacao}>
            Adicionar variação
          </Button>
        )}
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} disabled={value.colunas.length >= 6} onClick={addColuna}>
          {value.modo === 'MES' ? 'Adicionar mês' : 'Adicionar data'}
        </Button>
        {variacoes.some((v) => v.ultimaQuantidade) && (
          <Button size="xs" variant="subtle" leftSection={<IconCopy size={14} />} onClick={usarUltimas}>
            Usar quantidades do último pedido na 1ª entrega
          </Button>
        )}
      </Group>
    </Stack>
  )
}
