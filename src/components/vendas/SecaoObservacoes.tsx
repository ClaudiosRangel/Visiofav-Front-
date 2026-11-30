'use client'

import { Group, NumberInput, Textarea, TextInput, Stack, Text } from '@mantine/core'
import { Controller, useFormContext } from 'react-hook-form'
import type { PedidoVendaFormValues } from '@/lib/schemas/pedidoVendaSchema'

interface SecaoObservacoesProps {
  disabled?: boolean
}

export function SecaoObservacoes({ disabled }: SecaoObservacoesProps) {
  const { control } = useFormContext<PedidoVendaFormValues>()

  return (
    <Stack>
      <Controller
        name="observacao"
        control={control}
        render={({ field, fieldState }) => (
          <div>
            <Textarea
              label="Observação Interna"
              placeholder="Observações internas do pedido"
              maxLength={1000}
              minRows={3}
              disabled={disabled}
              error={fieldState.error?.message}
              {...field}
              value={field.value ?? ''}
            />
            <Text size="xs" c="dimmed" ta="right" mt={4}>
              {(field.value ?? '').length}/1000
            </Text>
          </div>
        )}
      />

      <Controller
        name="observacaoNota"
        control={control}
        render={({ field, fieldState }) => (
          <div>
            <Textarea
              label="Observação para Nota Fiscal"
              placeholder="Observações que serão impressas na nota fiscal"
              maxLength={2000}
              minRows={3}
              disabled={disabled}
              error={fieldState.error?.message}
              {...field}
              value={field.value ?? ''}
            />
            <Text size="xs" c="dimmed" ta="right" mt={4}>
              {(field.value ?? '').length}/2000
            </Text>
          </div>
        )}
      />

      <Text size="sm" fw={600}>Nota fiscal: volumes e vencimentos</Text>
      <Group grow align="flex-start">
        <Controller
          name="volumeQuantidade"
          control={control}
          render={({ field }) => (
            <NumberInput label="Qtd. de volumes" min={0} allowDecimal={false} disabled={disabled} value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
          )}
        />
        <Controller
          name="volumeEspecie"
          control={control}
          render={({ field }) => (
            <TextInput label="Espécie" placeholder="ex.: CAIXA, FARDO" maxLength={60} disabled={disabled} value={field.value ?? ''} onChange={(e) => field.onChange(e.currentTarget.value || null)} />
          )}
        />
        <Controller
          name="pesoLiquido"
          control={control}
          render={({ field }) => (
            <NumberInput label="Peso líquido (kg)" min={0} decimalScale={3} decimalSeparator="," disabled={disabled} value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
          )}
        />
        <Controller
          name="pesoBruto"
          control={control}
          render={({ field }) => (
            <NumberInput label="Peso bruto (kg)" min={0} decimalScale={3} decimalSeparator="," disabled={disabled} value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
          )}
        />
      </Group>
      <Controller
        name="vencimentos"
        control={control}
        render={({ field, fieldState }) => (
          <TextInput
            label="Vencimentos das duplicatas (dias)"
            description="Dias após a emissão, separados por barra (ex.: 28/35/42). Em branco: usa o prazo do orçamento ou 30 dias por parcela da condição de pagamento."
            placeholder="28/35/42"
            maxLength={120}
            disabled={disabled}
            error={fieldState.error?.message}
            value={field.value ?? ''}
            onChange={(e) => field.onChange(e.currentTarget.value || null)}
          />
        )}
      />
    </Stack>
  )
}
