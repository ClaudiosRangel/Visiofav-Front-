'use client'
/** Entrega fracionada: várias datas, cada uma com a sua quantidade. */
import { ActionIcon, Button, Group, NumberInput, Stack, Text, TextInput } from '@mantine/core'
import { IconPlus, IconTrash } from '@tabler/icons-react'

export interface EntregaLinha { data: string; quantidade: number | '' }

export const LINHA_VAZIA: EntregaLinha = { data: '', quantidade: '' }

/** Linhas completas (data + quantidade > 0), no formato da API. */
export function entregasValidas(linhas: EntregaLinha[]): Array<{ data: string; quantidade: number }> {
  return linhas
    .filter((l) => /^\d{4}-\d{2}-\d{2}$/.test(l.data) && typeof l.quantidade === 'number' && l.quantidade > 0)
    .map((l) => ({ data: l.data, quantidade: l.quantidade as number }))
}

export default function EntregasFracionadas({
  value, onChange, quantidadeTotal,
}: {
  value: EntregaLinha[]
  onChange: (v: EntregaLinha[]) => void
  /** Quantidade do pedido, só para mostrar a soma das entregas. */
  quantidadeTotal?: number | null
}) {
  const hoje = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10)
  const soma = entregasValidas(value).reduce((s, e) => s + e.quantidade, 0)
  function set(i: number, p: Partial<EntregaLinha>) {
    onChange(value.map((l, j) => (j === i ? { ...l, ...p } : l)))
  }
  return (
    <Stack gap={6}>
      <Text size="sm" fw={500}>Datas de entrega <span style={{ color: 'var(--mantine-color-red-6)' }}>*</span></Text>
      <Text size="xs" c="dimmed">Informe cada entrega com a data e a quantidade.</Text>
      {value.map((l, i) => (
        <Group key={i} gap="xs" align="flex-end" wrap="nowrap">
          <TextInput type="date" label={i === 0 ? 'Data' : undefined} aria-label={`Data da entrega ${i + 1}`} min={hoje}
            value={l.data} onChange={(e) => set(i, { data: e.currentTarget.value })} style={{ flex: 1, minWidth: 0 }} />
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
          Adicionar data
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
