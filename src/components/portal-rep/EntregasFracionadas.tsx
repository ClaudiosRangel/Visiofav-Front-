'use client'
/** Entrega fracionada: várias entregas, cada uma com data (ou mês) e quantidade. */
import { ActionIcon, Button, Group, NumberInput, SegmentedControl, Stack, Text, TextInput } from '@mantine/core'
import { IconPlus, IconTrash } from '@tabler/icons-react'

/** `data` = "AAAA-MM-DD" (por data) ou "AAAA-MM" (por mês). */
export interface EntregaLinha { data: string; quantidade: number | '' }
export type ModoProgramacao = 'DATA' | 'MES'

export const LINHA_VAZIA: EntregaLinha = { data: '', quantidade: '' }

export interface EntregaApi {
  data: string
  quantidade: number
  porMes?: boolean
  variacao?: { sigla: string; descricao: string }
}

/** Data/mês válidos conforme o modo. */
export function dataValida(data: string, modo: ModoProgramacao): boolean {
  return modo === 'MES' ? /^\d{4}-\d{2}$/.test(data) : /^\d{4}-\d{2}-\d{2}$/.test(data)
}

/** Linhas completas (data + quantidade > 0), no formato da API. No modo mês, envia "AAAA-MM" com porMes. */
export function entregasValidas(linhas: EntregaLinha[], modo: ModoProgramacao = 'DATA'): EntregaApi[] {
  return linhas
    .filter((l) => dataValida(l.data, modo) && typeof l.quantidade === 'number' && l.quantidade > 0)
    .map((l) => ({ data: l.data, quantidade: l.quantidade as number, ...(modo === 'MES' ? { porMes: true } : {}) }))
}

export function hojeBrasilia(): string {
  return new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10)
}

/** Troca de modo: converte as datas já digitadas (dia -> mês, mês -> vazio). */
export function converterModo(linhas: EntregaLinha[], para: ModoProgramacao): EntregaLinha[] {
  return linhas.map((l) => ({
    ...l,
    data: para === 'MES' ? (/^\d{4}-\d{2}/.test(l.data) ? l.data.slice(0, 7) : '') : '',
  }))
}

export function SeletorModoProgramacao({
  value, onChange,
}: { value: ModoProgramacao; onChange: (m: ModoProgramacao) => void }) {
  return (
    <SegmentedControl
      size="xs"
      value={value}
      onChange={(v) => onChange(v as ModoProgramacao)}
      data={[{ value: 'DATA', label: 'Por data' }, { value: 'MES', label: 'Por mês' }]}
    />
  )
}

export function CampoDataOuMes({
  modo, value, onChange, label, ariaLabel,
}: { modo: ModoProgramacao; value: string; onChange: (v: string) => void; label?: string; ariaLabel: string }) {
  const hoje = hojeBrasilia()
  return (
    <TextInput
      type={modo === 'MES' ? 'month' : 'date'}
      label={label}
      aria-label={ariaLabel}
      min={modo === 'MES' ? hoje.slice(0, 7) : hoje}
      placeholder={modo === 'MES' ? 'aaaa-mm' : undefined}
      value={value}
      onChange={(e) => onChange(e.currentTarget.value)}
      style={{ flex: 1, minWidth: 0 }}
    />
  )
}

export default function EntregasFracionadas({
  value, onChange, quantidadeTotal, modo = 'DATA', onModoChange,
}: {
  value: EntregaLinha[]
  onChange: (v: EntregaLinha[]) => void
  /** Quantidade do pedido, só para mostrar a soma das entregas. */
  quantidadeTotal?: number | null
  modo?: ModoProgramacao
  onModoChange?: (m: ModoProgramacao) => void
}) {
  const soma = entregasValidas(value, modo).reduce((s, e) => s + e.quantidade, 0)
  function set(i: number, p: Partial<EntregaLinha>) {
    onChange(value.map((l, j) => (j === i ? { ...l, ...p } : l)))
  }
  return (
    <Stack gap={6}>
      <Group justify="space-between" align="flex-end">
        <div>
          <Text size="sm" fw={500}>Programação de entrega <span style={{ color: 'var(--mantine-color-red-6)' }}>*</span></Text>
          <Text size="xs" c="dimmed">
            {modo === 'MES' ? 'Informe o mês de cada entrega e a quantidade.' : 'Informe cada entrega com a data e a quantidade.'}
          </Text>
        </div>
        {onModoChange && (
          <SeletorModoProgramacao value={modo} onChange={(m) => { onModoChange(m); onChange(converterModo(value, m)) }} />
        )}
      </Group>
      {value.map((l, i) => (
        <Group key={i} gap="xs" align="flex-end" wrap="nowrap">
          <CampoDataOuMes modo={modo} label={i === 0 ? (modo === 'MES' ? 'Mês' : 'Data') : undefined}
            ariaLabel={`${modo === 'MES' ? 'Mês' : 'Data'} da entrega ${i + 1}`}
            value={l.data} onChange={(v) => set(i, { data: v })} />
          <NumberInput label={i === 0 ? 'Quantidade' : undefined} aria-label={`Quantidade da entrega ${i + 1}`} min={1}
            thousandSeparator="." decimalSeparator="," allowDecimal={false} hideControls
            value={l.quantidade} onChange={(v) => set(i, { quantidade: typeof v === 'number' ? v : '' })} style={{ flex: 1, minWidth: 0 }} />
          <ActionIcon variant="subtle" color="red" aria-label="Remover entrega" disabled={value.length <= 1}
            onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <IconTrash size={18} />
          </ActionIcon>
        </Group>
      ))}
      <Group justify="space-between">
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} disabled={value.length >= 24}
          onClick={() => onChange([...value, { ...LINHA_VAZIA }])}>
          {modo === 'MES' ? 'Adicionar mês' : 'Adicionar data'}
        </Button>
        {(soma > 0 || !!quantidadeTotal) && (
          <Text size="xs" ta="right" c={quantidadeTotal && soma !== quantidadeTotal ? 'red' : 'dimmed'}>
            Soma das entregas: {soma.toLocaleString('pt-BR')}{quantidadeTotal ? ` de ${quantidadeTotal.toLocaleString('pt-BR')}` : ''}
            {quantidadeTotal && soma < quantidadeTotal ? ` (faltam ${(quantidadeTotal - soma).toLocaleString('pt-BR')})` : ''}
            {quantidadeTotal && soma > quantidadeTotal ? ` (excede em ${(soma - quantidadeTotal).toLocaleString('pt-BR')})` : ''}
          </Text>
        )}
      </Group>
    </Stack>
  )
}
