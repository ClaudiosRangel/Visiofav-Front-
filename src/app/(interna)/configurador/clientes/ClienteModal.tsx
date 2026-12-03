'use client'

import { Modal, TextInput, Button, Group, Select, Tabs, Tooltip, NumberInput, Textarea, Switch } from '@mantine/core'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { notifications } from '@mantine/notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconRoute, IconSearch } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { GeocodificarClienteButton } from '@/components/geo/GeocodificarClienteButton'
import { SugestaoRotaModal } from '@/components/geo/SugestaoRotaModal'

const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'].map(u => ({ value: u, label: u }))

const schema = z.object({
  razaoSocial: z.string().min(1, 'Razão Social / Nome é obrigatório'),
  nomeFantasia: z.string().optional(),
  cpfCnpj: z.string().min(1, 'CPF/CNPJ é obrigatório'),
  inscEstadual: z.string().optional(),
  rotaId: z.string().uuid().nullable().optional(),
  logradouro: z.string().optional(),
  numero: z.string().optional(),
  complemento: z.string().optional(),
  bairro: z.string().optional(),
  cidade: z.string().optional(),
  codigoMunicipio: z.string().optional(),
  uf: z.string().optional(),
  cep: z.string().optional(),
  telefone: z.string().optional(),
  email: z.string().optional(),
  // Shelf life mínimo de expedição exigido pelo cliente (dias) — spec atributos-logisticos-shelf-life.
  shelfLifeMinimoExpedicaoDias: z.number().int().min(0).nullable().optional(),
  // Observação livre do cliente. Exibida como alerta de atenção no orçamento.
  observacao: z.string().max(1000, 'Observação até 1000 caracteres').optional(),
  // Diferimento total do ICMS nas vendas internas (a NF-e sai com CST 51).
  icmsDiferimento: z.boolean().optional(),
  // Cadastro fiscal (perfil usado pelo cálculo dos impostos da NF-e)
  indicadorIe: z.union([z.literal(1), z.literal(2), z.literal(9)]).nullable().optional(),
  consumidorFinal: z.boolean().optional(),
  optanteSimples: z.boolean().optional(),
  inscricaoSuframa: z.string().max(12).optional(),
  inscricaoMunicipal: z.string().max(20).optional(),
  aliquotaIcms: z.number().min(0).max(100).nullable().optional(),
  exterior: z.boolean().optional(),
  codigoPais: z.string().max(4).optional(),
  nomePais: z.string().max(60).optional(),
  documentoEstrangeiro: z.string().max(20).optional(),
  emailNfe: z.string().max(200).optional(),
})

const INDICADORES_IE = [
  { value: '', label: 'Automático (pela IE)' },
  { value: '1', label: '1 - Contribuinte do ICMS' },
  { value: '2', label: '2 - Contribuinte isento de IE' },
  { value: '9', label: '9 - Não contribuinte' },
]

type FormValues = z.infer<typeof schema>

interface Props { opened: boolean; onClose: () => void; editData?: any }

export default function ClienteModal({ opened, onClose, editData }: Props) {
  const queryClient = useQueryClient()
  const isEditing = !!editData
  const [sugestaoModalOpen, setSugestaoModalOpen] = useState(false)
  const [consultando, setConsultando] = useState(false)

  const temEndereco = !!(editData?.cep || editData?.cidade)
  const temCoordenadas = !!(editData?.latitude && editData?.longitude)

  // Buscar rotas disponíveis
  const { data: rotasResp } = useQuery<any>({
    queryKey: ['rotas-ativas'],
    queryFn: async () => { const { data } = await api.get('/rotas', { params: { status: 'true' } }); return data },
  })
  const rotaOptions = (rotasResp?.data || []).map((r: any) => ({ value: r.id, label: `${r.codigo} — ${r.descricao}` }))

  const criar = useMutation({
    mutationFn: async (body: any) => { const { data } = await api.post('/clientes', body); return data },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clientes'] }),
  })

  const atualizar = useMutation({
    mutationFn: async ({ id, ...body }: any) => { const { data } = await api.put(`/clientes/${id}`, body); return data },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clientes'] }),
  })

  const { control, handleSubmit, reset, setValue, getValues, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema) })

  useEffect(() => {
    if (editData) {
      reset({
        razaoSocial: editData.razaoSocial || '', nomeFantasia: editData.nomeFantasia || '',
        cpfCnpj: editData.cpfCnpj || '', inscEstadual: editData.inscEstadual || '',
        rotaId: editData.rotaId || null,
        logradouro: editData.logradouro || '', numero: editData.numero || '',
        complemento: editData.complemento || '', bairro: editData.bairro || '',
        cidade: editData.cidade || '', codigoMunicipio: editData.codigoMunicipio || '',
        uf: editData.uf || '', cep: editData.cep || '',
        telefone: editData.telefone || '', email: editData.email || '',
        shelfLifeMinimoExpedicaoDias: editData.shelfLifeMinimoExpedicaoDias ?? null,
        observacao: editData.observacao || '',
        icmsDiferimento: editData.icmsDiferimento === true,
        indicadorIe: editData.indicadorIe ?? null,
        consumidorFinal: editData.consumidorFinal === true,
        optanteSimples: editData.optanteSimples === true,
        inscricaoSuframa: editData.inscricaoSuframa || '',
        inscricaoMunicipal: editData.inscricaoMunicipal || '',
        aliquotaIcms: editData.aliquotaIcms != null ? Number(editData.aliquotaIcms) : null,
        exterior: editData.exterior === true,
        codigoPais: editData.codigoPais || '',
        nomePais: editData.nomePais || '',
        documentoEstrangeiro: editData.documentoEstrangeiro || '',
        emailNfe: editData.emailNfe || '',
      })
    } else {
      reset({ razaoSocial: '', cpfCnpj: '', rotaId: null, codigoMunicipio: '', observacao: '' })
    }
  }, [editData, reset, opened])

  async function consultarCnpj() {
    const cnpj = getValues('cpfCnpj')?.replace(/\D/g, '')
    if (!cnpj || cnpj.length < 14) {
      notifications.show({ title: 'Atenção', message: 'Informe um CNPJ válido com 14 dígitos', color: 'yellow' })
      return
    }
    setConsultando(true)
    try {
      const { data } = await api.get(`/empresas/consulta-cnpj/${cnpj}`)
      if (data) {
        if (data.razaoSocial) setValue('razaoSocial', data.razaoSocial)
        if (data.nomeFantasia) setValue('nomeFantasia', data.nomeFantasia)
        if (data.logradouro) setValue('logradouro', data.logradouro)
        if (data.numero) setValue('numero', data.numero)
        if (data.complemento) setValue('complemento', data.complemento)
        if (data.bairro) setValue('bairro', data.bairro)
        if (data.cidade || data.municipio) setValue('cidade', data.cidade || data.municipio)
        if (data.uf) setValue('uf', data.uf)
        if (data.cep) setValue('cep', data.cep.replace(/\D/g, ''))
        if (data.codigoMunicipio) setValue('codigoMunicipio', data.codigoMunicipio)
        if (data.telefone) setValue('telefone', data.telefone)
        if (data.email) setValue('email', data.email)
        notifications.show({ title: 'CNPJ consultado', message: `Dados de "${data.razaoSocial}" preenchidos`, color: 'green' })
      }
    } catch (err: any) {
      notifications.show({ title: 'Erro na consulta', message: err?.response?.data?.message || 'Não foi possível consultar o CNPJ', color: 'red' })
    } finally {
      setConsultando(false)
    }
  }

  async function onSubmit(data: FormValues) {
    try {
      if (isEditing) await atualizar.mutateAsync({ id: editData.id, ...data })
      else await criar.mutateAsync(data)
      notifications.show({ title: 'Sucesso', message: isEditing ? 'Cliente atualizado' : 'Cliente criado', color: 'green' })
      onClose()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar', color: 'red' })
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title={isEditing ? 'Editar Cliente' : 'Novo Cliente'} size="xl" centered closeOnClickOutside={false}>
      <form onSubmit={handleSubmit(onSubmit)}>
        {/* MAIN FIELDS - Always visible above tabs */}
        <div className="flex flex-col gap-4 mb-4">
          <Controller name="razaoSocial" control={control} render={({ field }) => (
            <TextInput label={<>Razão Social / Nome <span style={{ color: 'red' }}>*</span></>} error={errors.razaoSocial?.message} {...field} />
          )} />
          <Controller name="nomeFantasia" control={control} render={({ field }) => (
            <TextInput label="Nome Fantasia" {...field} />
          )} />
          <Controller name="cpfCnpj" control={control} render={({ field }) => (
            <TextInput
              label={<>CPF / CNPJ <span style={{ color: 'red' }}>*</span></>}
              placeholder="000.000.000-00 ou 00.000.000/0000-00"
              error={errors.cpfCnpj?.message}
              rightSection={
                <Tooltip label="Consultar CNPJ na Receita Federal">
                  <Button size="compact-xs" variant="light" loading={consultando} onClick={consultarCnpj}>
                    Consultar
                  </Button>
                </Tooltip>
              }
              rightSectionWidth={90}
              {...field}
            />
          )} />
        </div>

        {/* TABS - Secondary grouped fields */}
        <Tabs defaultValue="dados">
          <Tabs.List mb="md">
            <Tabs.Tab value="dados">Dados Cadastrais</Tabs.Tab>
            <Tabs.Tab value="endereco">Endereço</Tabs.Tab>
            <Tabs.Tab value="contato">Contato</Tabs.Tab>
            <Tabs.Tab value="fiscal">Fiscal</Tabs.Tab>
            {isEditing && <Tabs.Tab value="geolocalizacao">Geolocalização</Tabs.Tab>}
          </Tabs.List>

          <Tabs.Panel value="dados">
            <div className="flex flex-col gap-4">
              <Controller name="inscEstadual" control={control} render={({ field }) => (
                <TextInput label="Inscrição Estadual" placeholder="Isento ou número" {...field} />
              )} />
              <Controller name="rotaId" control={control} render={({ field }) => (
                <Select
                  label="Rota de Entrega"
                  placeholder="Selecione uma rota (opcional)"
                  data={rotaOptions}
                  searchable
                  clearable
                  value={field.value || null}
                  onChange={(v) => field.onChange(v || null)}
                  className="max-w-sm"
                />
              )} />
              <Controller name="observacao" control={control} render={({ field }) => (
                <Textarea
                  label="Observação"
                  placeholder="Observação sobre o cliente (exibida em destaque no orçamento)"
                  autosize
                  minRows={2}
                  maxLength={1000}
                  error={errors.observacao?.message}
                  {...field}
                  value={field.value ?? ''}
                />
              )} />
            </div>
          </Tabs.Panel>

          <Tabs.Panel value="endereco">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2">
                  <Controller name="logradouro" control={control} render={({ field }) => (
                    <TextInput label="Logradouro" placeholder="Rua, Av, etc." {...field} />
                  )} />
                </div>
                <Controller name="numero" control={control} render={({ field }) => (
                  <TextInput label="Número" placeholder="S/N" {...field} />
                )} />
              </div>
              <Controller name="complemento" control={control} render={({ field }) => (
                <TextInput label="Complemento" {...field} />
              )} />
              <div className="grid grid-cols-3 gap-4">
                <Controller name="bairro" control={control} render={({ field }) => (
                  <TextInput label="Bairro" {...field} />
                )} />
                <Controller name="cidade" control={control} render={({ field }) => (
                  <TextInput label="Cidade" {...field} />
                )} />
                <Controller name="uf" control={control} render={({ field }) => (
                  <Select label="UF" data={UFS} searchable clearable value={field.value || null} onChange={(v) => field.onChange(v || '')} />
                )} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Controller name="codigoMunicipio" control={control} render={({ field }) => (
                  <TextInput label="Cód. Município (IBGE)" placeholder="7 dígitos" maxLength={7} {...field} />
                )} />
                <Controller name="cep" control={control} render={({ field }) => (
                  <TextInput label="CEP" placeholder="00000-000" {...field} />
                )} />
              </div>
            </div>
          </Tabs.Panel>

          <Tabs.Panel value="contato">
            <div className="flex flex-col gap-4">
              <Controller name="telefone" control={control} render={({ field }) => (
                <TextInput label="Telefone" placeholder="(00) 00000-0000" {...field} />
              )} />
              <Controller name="email" control={control} render={({ field }) => (
                <TextInput label="E-mail" placeholder="contato@empresa.com" {...field} />
              )} />
              <Controller name="shelfLifeMinimoExpedicaoDias" control={control} render={({ field }) => (
                <Tooltip label="Dias mínimos de validade a vencer que este cliente exige para receber um produto. No picking (FEFO), lotes que vencem antes disso são pulados." multiline w={320}>
                  <NumberInput
                    label="Shelf life mínimo p/ expedição (dias)"
                    placeholder="Ex: 60"
                    min={0}
                    allowDecimal={false}
                    value={field.value ?? ''}
                    onChange={(v) => field.onChange(v === '' ? null : typeof v === 'number' ? v : null)}
                  />
                </Tooltip>
              )} />
              <Controller name="icmsDiferimento" control={control} render={({ field }) => (
                <Switch
                  mt="lg"
                  label="Diferimento do ICMS (vendas internas)"
                  description="A NF-e sai com CST 51 e ICMS diferido. Defina com a contabilidade."
                  checked={!!field.value}
                  onChange={(e) => field.onChange(e.currentTarget.checked)}
                />
              )} />
            </div>
          </Tabs.Panel>

          <Tabs.Panel value="fiscal">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-4">
                <Controller name="indicadorIe" control={control} render={({ field }) => (
                  <Select label="Indicador da IE" data={INDICADORES_IE} value={field.value != null ? String(field.value) : ''}
                    onChange={(v) => field.onChange(v ? (Number(v) as 1 | 2 | 9) : null)} allowDeselect={false} />
                )} />
                <Controller name="aliquotaIcms" control={control} render={({ field }) => (
                  <NumberInput label="Alíquota de ICMS própria (%)" description="Vazio = automática pela UF" min={0} max={100} decimalScale={2}
                    value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
                )} />
                <Controller name="inscricaoMunicipal" control={control} render={({ field }) => (
                  <TextInput label="Inscrição municipal" maxLength={20} {...field} />
                )} />
                <Controller name="inscricaoSuframa" control={control} render={({ field }) => (
                  <TextInput label="Inscrição Suframa" maxLength={12} {...field} />
                )} />
                <Controller name="emailNfe" control={control} render={({ field }) => (
                  <TextInput label="E-mail para NF-e" placeholder="vazio = e-mail do contato" {...field} />
                )} />
              </div>
              <div className="flex gap-6">
                <Controller name="optanteSimples" control={control} render={({ field }) => (
                  <Switch label="Optante do Simples Nacional" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                )} />
                <Controller name="consumidorFinal" control={control} render={({ field }) => (
                  <Switch label="Consumidor final" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                )} />
                <Controller name="exterior" control={control} render={({ field }) => (
                  <Switch label="Cliente no exterior" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                )} />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <Controller name="codigoPais" control={control} render={({ field }) => (
                  <TextInput label="Código do país (Bacen)" placeholder="0249 = EUA" maxLength={4} {...field} />
                )} />
                <Controller name="nomePais" control={control} render={({ field }) => (
                  <TextInput label="País" maxLength={60} {...field} />
                )} />
                <Controller name="documentoEstrangeiro" control={control} render={({ field }) => (
                  <TextInput label="Documento estrangeiro" description="idEstrangeiro na NF-e" maxLength={20} {...field} />
                )} />
              </div>
            </div>
          </Tabs.Panel>

          {isEditing && (
            <Tabs.Panel value="geolocalizacao">
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-4">
                  <TextInput label="Latitude" value={editData?.latitude ?? ''} readOnly disabled />
                  <TextInput label="Longitude" value={editData?.longitude ?? ''} readOnly disabled />
                </div>
                <Group>
                  <GeocodificarClienteButton
                    clienteId={editData.id}
                    temEndereco={temEndereco}
                    temCoordenadas={temCoordenadas}
                  />
                  <Tooltip
                    label={temCoordenadas ? 'Sugerir rota por proximidade' : 'Cliente precisa ser geocodificado primeiro'}
                  >
                    <span>
                      <Button
                        variant="light"
                        leftSection={<IconRoute size={16} />}
                        disabled={!temCoordenadas}
                        onClick={() => setSugestaoModalOpen(true)}
                      >
                        Sugerir Rota
                      </Button>
                    </span>
                  </Tooltip>
                </Group>
              </div>
            </Tabs.Panel>
          )}
        </Tabs>

        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={criar.isPending || atualizar.isPending}>Salvar</Button>
        </Group>
      </form>

      {isEditing && (
        <SugestaoRotaModal
          opened={sugestaoModalOpen}
          onClose={() => setSugestaoModalOpen(false)}
          clienteId={editData.id}
          onRotaSelecionada={(rotaId) => {
            setSugestaoModalOpen(false)
            atualizar.mutate(
              { id: editData.id, rotaId },
              {
                onSuccess: () => {
                  notifications.show({ title: 'Sucesso', message: 'Rota vinculada ao cliente', color: 'green' })
                },
              }
            )
          }}
        />
      )}
    </Modal>
  )
}
