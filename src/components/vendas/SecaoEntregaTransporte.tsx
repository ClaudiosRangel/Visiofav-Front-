'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { Grid, Group, NumberInput, Paper, Select, TextInput, Title, Text } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { DateInput } from '@mantine/dates'
import { dataLocalDeTexto, textoDeDataLocal } from '@/lib/data-local'
import { useTransportadoras } from '@/data/hooks/vendas/useTransportadoras'
import { MODALIDADE_FRETE_OPTIONS } from './utils'
import type { PedidoVendaFormValues } from '@/lib/schemas/pedidoVendaSchema'

const UFS_VALIDAS = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS',
  'MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO',
]

const UF_OPTIONS = UFS_VALIDAS.map((uf) => ({ value: uf, label: uf }))

interface SecaoEntregaTransporteProps {
  disabled?: boolean
  /** Pedido em edição: não preenche transportadora/endereço sozinho. */
  editando?: boolean
}

interface EnderecoBase {
  logradouro?: string | null
  numero?: string | null
  complemento?: string | null
  bairro?: string | null
  cidade?: string | null
  uf?: string | null
  cep?: string | null
}
interface ClienteEntrega extends EnderecoBase {
  id: string
  transportadoraId?: string | null
}
interface EnderecoCliente extends EnderecoBase {
  id: string
  tipo: string
  descricao?: string | null
  ativo?: boolean
  padrao?: boolean
}

/** Valor do seletor "Transportadora" para o transporte próprio (frota da empresa, modalidade 3). */
const PROPRIO = '__PROPRIO__'
const MODALIDADE_PROPRIO = 3

function resumoEndereco(e: EnderecoBase | null | undefined): string {
  if (!e) return ''
  const linha = [e.logradouro, e.numero].filter(Boolean).join(', ')
  const local = [e.bairro, [e.cidade, e.uf].filter(Boolean).join('/')].filter(Boolean).join(' - ')
  return [linha, local, e.cep].filter(Boolean).join(' · ')
}

function paraEnderecoEntrega(e: EnderecoBase) {
  return {
    logradouro: e.logradouro ?? '',
    numero: e.numero || 'S/N',
    complemento: e.complemento ?? '',
    bairro: e.bairro ?? '',
    cidade: e.cidade ?? '',
    uf: (e.uf ?? '').toUpperCase() as any,
    cep: (e.cep ?? '').replace(/\D/g, ''),
  }
}

export function SecaoEntregaTransporte({ disabled, editando }: SecaoEntregaTransporteProps) {
  const { control, watch, setValue, getValues, formState: { errors } } = useFormContext<PedidoVendaFormValues>()
  const { data: transportadorasData } = useTransportadoras()
  const clienteId = watch('clienteId')
  const transportadoraId = watch('transportadoraId')
  const modalidadeFrete = watch('modalidadeFrete')

  const transportadoraOptions = [
    { value: PROPRIO, label: 'Transporte próprio (frota da empresa)' },
    ...(transportadorasData?.data ?? []).map((t) => ({ value: t.id, label: t.razaoSocial })),
  ]

  // Cliente e endereços de entrega cadastrados (Cadastro do cliente → Entrega).
  const { data: cliente } = useQuery<ClienteEntrega | null>({
    queryKey: ['cliente-por-id', clienteId],
    enabled: !!clienteId,
    queryFn: async () => (await api.get(`/clientes/${clienteId}`)).data ?? null,
    staleTime: 5 * 60_000,
  })
  const { data: enderecosCliente } = useQuery<EnderecoCliente[]>({
    queryKey: ['cliente-enderecos', clienteId],
    enabled: !!clienteId,
    queryFn: async () => ((await api.get(`/clientes/${clienteId}/enderecos`)).data ?? []) as EnderecoCliente[],
    staleTime: 5 * 60_000,
  })
  const enderecosEntrega = useMemo(
    () => (enderecosCliente ?? []).filter((e) => e.tipo === 'ENTREGA' && e.ativo !== false && e.logradouro),
    [enderecosCliente],
  )

  // Onde entregar: endereço do cliente (padrão), um endereço de entrega do cadastro ou outro.
  const [modoEndereco, setModoEndereco] = useState<string>(() => (getValues('enderecoEntrega')?.logradouro ? 'OUTRO' : 'CLIENTE'))
  // Pedido carregado depois de montar (edição): endereço gravado abre como "Outro endereço".
  const logradouroGravado = watch('enderecoEntrega.logradouro')
  useEffect(() => {
    if (logradouroGravado && modoEndereco === 'CLIENTE') setModoEndereco('OUTRO')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logradouroGravado])
  const opcoesEndereco = [
    { value: 'CLIENTE', label: `Mesmo endereço do cliente${cliente ? ` — ${resumoEndereco(cliente)}` : ''}` },
    ...enderecosEntrega.map((e) => ({ value: e.id, label: `${e.descricao ? e.descricao + ' — ' : 'Entrega — '}${resumoEndereco(e)}` })),
    { value: 'OUTRO', label: 'Outro endereço' },
  ]
  function escolherEndereco(v: string | null) {
    const modo = v ?? 'CLIENTE'
    setModoEndereco(modo)
    if (modo === 'CLIENTE') {
      setValue('enderecoEntrega', undefined, { shouldDirty: true })
      return
    }
    const cadastrado = enderecosEntrega.find((e) => e.id === modo)
    if (cadastrado) setValue('enderecoEntrega', paraEnderecoEntrega(cadastrado) as any, { shouldDirty: true })
  }

  // Cliente novo no pedido: transportadora do cadastro do cliente (quando houver).
  const clienteAplicado = useRef<string | null>(null)
  useEffect(() => {
    if (editando || !cliente || clienteAplicado.current === cliente.id) return
    clienteAplicado.current = cliente.id
    if (!getValues('transportadoraId') && cliente.transportadoraId) {
      setValue('transportadoraId', cliente.transportadoraId, { shouldDirty: true })
    }
  }, [cliente, editando, getValues, setValue])

  const valorTransportadora = transportadoraId ?? (modalidadeFrete === MODALIDADE_PROPRIO ? PROPRIO : null)

  return (
    <>
      <Grid>
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <Controller
            name="dataEntrega"
            control={control}
            render={({ field }) => (
              <DateInput
                label="Data de Entrega"
                placeholder="Selecione a data"
                disabled={disabled}
                value={dataLocalDeTexto(field.value)}
                onChange={(date) => field.onChange(textoDeDataLocal(date) ?? undefined)}
                error={errors.dataEntrega?.message}
                clearable
              />
            )}
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <Controller
            name="transportadoraId"
            control={control}
            render={({ field }) => (
              <Select
                label="Transportadora"
                placeholder="Selecione a transportadora"
                data={transportadoraOptions}
                searchable
                clearable
                disabled={disabled}
                value={field.value ?? valorTransportadora}
                onChange={(value) => {
                  if (value === PROPRIO) {
                    field.onChange(undefined)
                    setValue('modalidadeFrete', MODALIDADE_PROPRIO, { shouldDirty: true })
                    return
                  }
                  field.onChange(value ?? undefined)
                  if (value && getValues('modalidadeFrete') === MODALIDADE_PROPRIO) setValue('modalidadeFrete', 0, { shouldDirty: true })
                }}
                error={errors.transportadoraId?.message}
              />
            )}
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <Controller
            name="modalidadeFrete"
            control={control}
            render={({ field }) => (
              <Select
                label="Modalidade de Frete"
                placeholder="Selecione a modalidade"
                data={MODALIDADE_FRETE_OPTIONS}
                clearable
                disabled={disabled}
                value={field.value != null ? String(field.value) : null}
                onChange={(value) => field.onChange(value != null ? Number(value) : undefined)}
                error={errors.modalidadeFrete?.message}
              />
            )}
          />
        </Grid.Col>
      </Grid>

      {/* Volumes transportados (grupo vol da NF-e) */}
      <Title order={5} mt="lg" mb="sm">
        Volumes transportados
      </Title>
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

      {/* Sub-seção: Endereço de Entrega */}
      <Title order={5} mt="lg" mb="sm">
        Endereço de Entrega
      </Title>
      <Select
        label="Entregar em"
        data={opcoesEndereco}
        value={modoEndereco}
        onChange={escolherEndereco}
        allowDeselect={false}
        disabled={disabled || !clienteId}
        placeholder={clienteId ? undefined : 'Selecione o cliente primeiro'}
        mb="sm"
      />
      {modoEndereco === 'CLIENTE' && (
        <Paper withBorder p="sm" radius="md" mb="sm">
          <Text size="sm">{cliente ? resumoEndereco(cliente) || 'Cliente sem endereço no cadastro' : 'Selecione o cliente'}</Text>
          <Text size="xs" c="dimmed">A entrega usa o endereço do cadastro do cliente.</Text>
        </Paper>
      )}

      {modoEndereco !== 'CLIENTE' && (
      <Grid>
        <Grid.Col span={{ base: 12, sm: 8 }}>
          <Controller
            name="enderecoEntrega.logradouro"
            control={control}
            render={({ field }) => (
              <TextInput
                label="Logradouro"
                placeholder="Rua, Av, etc."
                maxLength={200}
                disabled={disabled}
                value={field.value ?? ''}
                onChange={field.onChange}
                error={errors.enderecoEntrega?.logradouro?.message}
              />
            )}
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Controller
            name="enderecoEntrega.numero"
            control={control}
            render={({ field }) => (
              <TextInput
                label="Número"
                placeholder="Nº"
                maxLength={20}
                disabled={disabled}
                value={field.value ?? ''}
                onChange={field.onChange}
                error={errors.enderecoEntrega?.numero?.message}
              />
            )}
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Controller
            name="enderecoEntrega.complemento"
            control={control}
            render={({ field }) => (
              <TextInput
                label="Complemento"
                placeholder="Apto, Bloco, etc."
                maxLength={100}
                disabled={disabled}
                value={field.value ?? ''}
                onChange={field.onChange}
                error={errors.enderecoEntrega?.complemento?.message}
              />
            )}
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Controller
            name="enderecoEntrega.bairro"
            control={control}
            render={({ field }) => (
              <TextInput
                label="Bairro"
                placeholder="Bairro"
                maxLength={100}
                disabled={disabled}
                value={field.value ?? ''}
                onChange={field.onChange}
                error={errors.enderecoEntrega?.bairro?.message}
              />
            )}
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 4 }}>
          <Controller
            name="enderecoEntrega.cidade"
            control={control}
            render={({ field }) => (
              <TextInput
                label="Cidade"
                placeholder="Cidade"
                maxLength={100}
                disabled={disabled}
                value={field.value ?? ''}
                onChange={field.onChange}
                error={errors.enderecoEntrega?.cidade?.message}
              />
            )}
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 3 }}>
          <Controller
            name="enderecoEntrega.uf"
            control={control}
            render={({ field }) => (
              <Select
                label="UF"
                placeholder="UF"
                data={UF_OPTIONS}
                searchable
                clearable
                disabled={disabled}
                value={field.value ?? null}
                onChange={(value) => field.onChange(value ?? undefined)}
                error={errors.enderecoEntrega?.uf?.message}
              />
            )}
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 3 }}>
          <Controller
            name="enderecoEntrega.cep"
            control={control}
            render={({ field }) => (
              <TextInput
                label="CEP"
                placeholder="00000000"
                maxLength={8}
                disabled={disabled}
                value={field.value ?? ''}
                onChange={field.onChange}
                error={errors.enderecoEntrega?.cep?.message}
              />
            )}
          />
        </Grid.Col>
      </Grid>
      )}
    </>
  )
}
