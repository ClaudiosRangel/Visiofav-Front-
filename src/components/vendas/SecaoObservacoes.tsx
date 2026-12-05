'use client'

import { Textarea, TextInput, Stack, Text } from '@mantine/core'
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
              label="Informações complementares da NF-e"
              description="Vai para os dados adicionais da nota. O sistema acrescenta sozinho o local de cobrança do cliente, o valor aproximado dos impostos e o texto legal da natureza/exceção fiscal."
              placeholder="Ex.: A mercadoria está sendo entregue por conta e ordem do adquirente..."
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

      <Text size="sm" fw={600}>Nota fiscal: vencimentos</Text>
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
