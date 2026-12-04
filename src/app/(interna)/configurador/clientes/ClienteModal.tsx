'use client'

import { Modal, TextInput, Button, Group, Select, Tabs, Tooltip, NumberInput, Textarea, Switch, Paper, Stack, Text, ScrollArea, Loader } from '@mantine/core'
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
import { AgentesComissaoCliente } from './AgentesComissaoCliente'
import { MunicipioAutocomplete } from '@/components/fiscal/MunicipioAutocomplete'
import { AutocompleteCodigo, ENQUADRAMENTOS_IPI, PAISES_BACEN, SelectCst } from '@/components/fiscal/CamposFiscais'
import { EnderecosAdicionaisCliente, useEnderecosCliente } from './EnderecosAdicionaisCliente'
import { ContatosCliente, useContatosCliente } from './ContatosCliente'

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
  // Cadastro complementar
  celular: z.string().max(20).optional(),
  fax: z.string().max(20).optional(),
  site: z.string().max(200).optional(),
  naoContribuinteIpi: z.boolean().optional(),
  clientePrincipal: z.boolean().optional(),
  agencia: z.boolean().optional(),
  clienteTemporario: z.boolean().optional(),
  agrupamento: z.enum(['SEM', 'MATRIZ', 'COLIGADA']).optional(),
  clienteMatrizId: z.string().nullable().optional(),
  codigoExterno: z.string().max(40).optional(),
  entregaNaTransportadora: z.boolean().optional(),
  bancoCobranca: z.string().max(10).nullable().optional(),
  contatoCobrancaId: z.string().nullable().optional(),
  transportadoraId: z.string().nullable().optional(),
  prazoPagamentoPadraoId: z.string().nullable().optional(),
  contatoOrcamentoId: z.string().nullable().optional(),
  codigoContabil: z.string().max(40).optional(),
  prazoProducaoDias: z.number().int().min(0).nullable().optional(),
  excedenteOpPerc: z.number().min(0).max(100).nullable().optional(),
  excedenteFatPerc: z.number().min(0).max(100).nullable().optional(),
  naoAbaterExcedente: z.boolean().optional(),
  creditoRestrito: z.boolean().optional(),
  limiteCredito: z.number().min(0).nullable().optional(),
  validadeCredito: z.string().nullable().optional(),
  localidadeFrete: z.string().max(80).optional(),
  incentivoSuframaIpi: z.boolean().optional(),
  ipiCst: z.string().max(2).optional(),
  ipiEnquadramento: z.string().max(3).optional(),
  enviarEmailNfe: z.boolean().optional(),
  emailNfeDanfe: z.boolean().optional(),
  emailNfeXml: z.boolean().optional(),
  contatoNfeId: z.string().nullable().optional(),
})

const BANCOS = [
  ['001', 'Banco do Brasil'], ['033', 'Santander'], ['104', 'Caixa Econômica Federal'], ['237', 'Bradesco'], ['341', 'Itaú'],
  ['756', 'Sicoob'], ['748', 'Sicredi'], ['041', 'Banrisul'], ['070', 'BRB'], ['004', 'Banco do Nordeste'], ['422', 'Safra'],
  ['077', 'Inter'], ['260', 'Nubank'], ['336', 'C6 Bank'], ['208', 'BTG Pactual'], ['000', 'Caixa interno (sem banco)'],
].map(([value, nome]) => ({ value, label: `${value} - ${nome}` }))

const num = (v: unknown) => (v == null || v === '' ? null : Number(v))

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

  const { control, handleSubmit, reset, setValue, getValues, watch, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema) })
  const ufWatch = watch('uf')
  const [buscandoCep, setBuscandoCep] = useState(false)
  const agrupamentoWatch = watch('agrupamento')
  const enviarEmailNfeWatch = watch('enviarEmailNfe')
  const enderecos = useEnderecosCliente(isEditing ? editData.id : undefined)
  const contatos = useContatosCliente(isEditing ? editData.id : undefined)

  const { data: transportadoras = [] } = useQuery<{ value: string; label: string }[]>({
    queryKey: ['transportadoras-opcoes'],
    queryFn: async () => {
      const { data } = await api.get('/transportadoras', { params: { limit: 500, status: 'true' } })
      return ((data?.data ?? data ?? []) as any[]).map((t) => ({ value: t.id, label: t.nomeFantasia || t.razaoSocial }))
    },
    enabled: opened,
  })
  const { data: prazos = [] } = useQuery<{ value: string; label: string }[]>({
    queryKey: ['prazos-pagamento-opcoes'],
    queryFn: async () => {
      const { data } = await api.get('/orcamento-grafico/pedidos-proposta/prazos-pagamento')
      return ((data ?? []) as any[]).map((p) => ({ value: p.id, label: p.descricao }))
    },
    enabled: opened,
  })
  const [buscaMatriz, setBuscaMatriz] = useState('')
  const { data: matrizes = [] } = useQuery<{ value: string; label: string }[]>({
    queryKey: ['clientes-matriz', buscaMatriz, editData?.clienteMatrizId],
    queryFn: async () => {
      const { data } = await api.get('/clientes', { params: { limit: 30, busca: buscaMatriz || undefined, status: 'true' } })
      const lista = ((data?.data ?? []) as any[]).filter((c) => c.id !== editData?.id).map((c) => ({ value: c.id, label: c.nomeFantasia || c.razaoSocial }))
      if (editData?.clienteMatrizId && !lista.some((o) => o.value === editData.clienteMatrizId)) {
        lista.unshift({ value: editData.clienteMatrizId, label: editData.clienteMatrizNome || '(matriz atual)' })
      }
      return lista
    },
    enabled: opened && agrupamentoWatch === 'COLIGADA',
  })

  /** CEP com 8 dígitos → preenche logradouro, bairro, cidade, UF e código IBGE (ViaCEP). */
  async function buscarCep(cep: string) {
    const d = (cep || '').replace(/\D/g, '')
    if (d.length !== 8) return
    setBuscandoCep(true)
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`)
      const e = await r.json()
      if (!r.ok || e?.erro) {
        notifications.show({ title: 'CEP', message: 'CEP não encontrado', color: 'yellow' })
        return
      }
      if (e.logradouro) setValue('logradouro', e.logradouro, { shouldDirty: true })
      if (e.bairro) setValue('bairro', e.bairro, { shouldDirty: true })
      if (e.localidade) setValue('cidade', e.localidade, { shouldDirty: true })
      if (e.uf) setValue('uf', e.uf, { shouldDirty: true })
      if (e.ibge) setValue('codigoMunicipio', String(e.ibge), { shouldDirty: true })
      if (e.complemento && !getValues('complemento')) setValue('complemento', e.complemento, { shouldDirty: true })
    } catch {
      notifications.show({ title: 'CEP', message: 'Não foi possível consultar o CEP agora; preencha o endereço manualmente.', color: 'yellow' })
    } finally {
      setBuscandoCep(false)
    }
  }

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
        celular: editData.celular || '', fax: editData.fax || '', site: editData.site || '',
        naoContribuinteIpi: editData.naoContribuinteIpi === true,
        clientePrincipal: editData.clientePrincipal !== false,
        agencia: editData.agencia === true,
        clienteTemporario: editData.clienteTemporario === true,
        agrupamento: editData.agrupamento || 'SEM',
        clienteMatrizId: editData.clienteMatrizId || null,
        codigoExterno: editData.codigoExterno || '',
        entregaNaTransportadora: editData.entregaNaTransportadora === true,
        bancoCobranca: editData.bancoCobranca || null,
        contatoCobrancaId: editData.contatoCobrancaId || null,
        transportadoraId: editData.transportadoraId || null,
        prazoPagamentoPadraoId: editData.prazoPagamentoPadraoId || null,
        contatoOrcamentoId: editData.contatoOrcamentoId || null,
        codigoContabil: editData.codigoContabil || '',
        prazoProducaoDias: editData.prazoProducaoDias ?? null,
        excedenteOpPerc: num(editData.excedenteOpPerc),
        excedenteFatPerc: num(editData.excedenteFatPerc),
        naoAbaterExcedente: editData.naoAbaterExcedente === true,
        creditoRestrito: editData.creditoRestrito === true,
        limiteCredito: num(editData.limiteCredito),
        validadeCredito: editData.validadeCredito ? String(editData.validadeCredito).slice(0, 10) : null,
        localidadeFrete: editData.localidadeFrete || '',
        incentivoSuframaIpi: editData.incentivoSuframaIpi === true,
        ipiCst: editData.ipiCst || '',
        ipiEnquadramento: editData.ipiEnquadramento || '',
        enviarEmailNfe: editData.enviarEmailNfe === true,
        emailNfeDanfe: editData.emailNfeDanfe !== false,
        emailNfeXml: editData.emailNfeXml !== false,
        contatoNfeId: editData.contatoNfeId || null,
      })
    } else {
      reset({ razaoSocial: '', cpfCnpj: '', rotaId: null, codigoMunicipio: '', observacao: '', clientePrincipal: true, agrupamento: 'SEM', emailNfeDanfe: true, emailNfeXml: true })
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
      const corpo = { ...data, validadeCredito: data.validadeCredito || null }
      if (isEditing) {
        // Contatos primeiro: os contatos padrão do cliente apontam para eles.
        if (contatos.alterado) await contatos.salvar()
        if (enderecos.alterado) await enderecos.salvar()
        await atualizar.mutateAsync({ id: editData.id, ...corpo })
      }
      else await criar.mutateAsync(corpo)
      notifications.show({ title: 'Sucesso', message: isEditing ? 'Cliente atualizado' : 'Cliente criado', color: 'green' })
      onClose()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar', color: 'red' })
    }
  }

  // Todas as abas no mesmo tamanho (o modal não cresce nem encolhe ao trocar de aba).
  const ALTURA_ABA = 380
  const titulo = (rotulo: string) => <Text size="xs" fw={600} c="dimmed" tt="uppercase" mb={6}>{rotulo}</Text>

  return (
    <Modal opened={opened} onClose={onClose} title={isEditing ? 'Editar Cliente' : 'Novo Cliente'} size={1100} centered closeOnClickOutside={false}>
      <form onSubmit={handleSubmit(onSubmit)}>
        {/* Identificação: sempre visível acima das abas */}
        <div className="grid grid-cols-12 gap-3 mb-3">
          <div className="col-span-5">
            <Controller name="razaoSocial" control={control} render={({ field }) => (
              <TextInput label={<>Razão Social / Nome <span style={{ color: 'red' }}>*</span></>} error={errors.razaoSocial?.message} {...field} />
            )} />
          </div>
          <div className="col-span-4">
            <Controller name="nomeFantasia" control={control} render={({ field }) => (
              <TextInput label="Nome Fantasia" {...field} />
            )} />
          </div>
          <div className="col-span-3">
            <Controller name="cpfCnpj" control={control} render={({ field }) => (
              <TextInput
                label={<>CPF / CNPJ <span style={{ color: 'red' }}>*</span></>}
                placeholder="CPF ou CNPJ"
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
        </div>

        <Tabs defaultValue="dados">
          <Tabs.List mb="sm">
            <Tabs.Tab value="dados">Dados Gerais</Tabs.Tab>
            <Tabs.Tab value="endereco">Endereço</Tabs.Tab>
            <Tabs.Tab value="entrega">Entrega e Cobrança</Tabs.Tab>
            <Tabs.Tab value="comercial">Comercial</Tabs.Tab>
            <Tabs.Tab value="fiscal">Fiscal / NF-e</Tabs.Tab>
            <Tabs.Tab value="faturamento">Faturamento</Tabs.Tab>
            <Tabs.Tab value="contatos">Contatos</Tabs.Tab>
            <Tabs.Tab value="logistica">Logística</Tabs.Tab>
            <Tabs.Tab value="comissoes">Comissões</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="dados">
            <ScrollArea h={ALTURA_ABA} offsetScrollbars>
              <div className="grid grid-cols-2 gap-4">
                <Paper withBorder p="sm" radius="md">
                  {titulo('Cadastro')}
                  <Stack gap="sm">
                    <Controller name="inscEstadual" control={control} render={({ field }) => (
                      <TextInput label="Inscrição Estadual" placeholder="Isento ou número" {...field} />
                    )} />
                    <Controller name="inscricaoMunicipal" control={control} render={({ field }) => (
                      <TextInput label="Inscrição municipal" maxLength={20} {...field} />
                    )} />
                    <Controller name="codigoExterno" control={control} render={({ field }) => (
                      <TextInput label="Código externo" description="código do cliente em outro sistema" maxLength={40} {...field} />
                    )} />
                  </Stack>
                </Paper>
                <Paper withBorder p="sm" radius="md">
                  {titulo('Contato')}
                  <Stack gap="sm">
                    <Controller name="telefone" control={control} render={({ field }) => (
                      <TextInput label="Telefone" placeholder="(00) 00000-0000" {...field} />
                    )} />
                    <Controller name="email" control={control} render={({ field }) => (
                      <TextInput label="E-mail" placeholder="contato@empresa.com" {...field} />
                    )} />
                    <div className="grid grid-cols-2 gap-2">
                      <Controller name="celular" control={control} render={({ field }) => (
                        <TextInput label="Celular" {...field} />
                      )} />
                      <Controller name="fax" control={control} render={({ field }) => (
                        <TextInput label="Fax" {...field} />
                      )} />
                    </div>
                    <Controller name="site" control={control} render={({ field }) => (
                      <TextInput label="Site" placeholder="www.empresa.com.br" {...field} />
                    )} />
                  </Stack>
                </Paper>
                <Paper withBorder p="sm" radius="md" className="col-span-2">
                  {titulo('Classificação')}
                  <div className="grid grid-cols-3 gap-4">
                    <Stack gap={8}>
                      <Controller name="clientePrincipal" control={control} render={({ field }) => (
                        <Switch label="Cliente principal (recebe orçamento)" checked={field.value !== false} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                      )} />
                      <Controller name="agencia" control={control} render={({ field }) => (
                        <Switch label="Agência" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                      )} />
                      <Controller name="clienteTemporario" control={control} render={({ field }) => (
                        <Switch label="Cliente temporário" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                      )} />
                    </Stack>
                    <Controller name="agrupamento" control={control} render={({ field }) => (
                      <Select label="Agrupamento gerencial" allowDeselect={false} value={field.value || 'SEM'}
                        data={[{ value: 'SEM', label: 'Sem agrupamento' }, { value: 'MATRIZ', label: 'Matriz ou pai' }, { value: 'COLIGADA', label: 'Coligada ou filho' }]}
                        onChange={(v) => { field.onChange(v || 'SEM'); if (v !== 'COLIGADA') setValue('clienteMatrizId', null, { shouldDirty: true }) }} />
                    )} />
                    {agrupamentoWatch === 'COLIGADA' && (
                      <Controller name="clienteMatrizId" control={control} render={({ field }) => (
                        <Select label="Cliente matriz" placeholder="buscar cliente" searchable clearable data={matrizes}
                          filter={({ options }) => options} onSearchChange={setBuscaMatriz}
                          value={field.value || null} onChange={(v) => field.onChange(v || null)} />
                      )} />
                    )}
                  </div>
                </Paper>
                <Paper withBorder p="sm" radius="md" className="col-span-2">
                  {titulo('Observação')}
                  <Controller name="observacao" control={control} render={({ field }) => (
                    <Textarea
                      placeholder="Observação sobre o cliente (exibida em destaque no orçamento)"
                      autosize
                      minRows={3}
                      maxRows={5}
                      maxLength={1000}
                      error={errors.observacao?.message}
                      {...field}
                      value={field.value ?? ''}
                    />
                  )} />
                </Paper>
              </div>
            </ScrollArea>
          </Tabs.Panel>

          <Tabs.Panel value="endereco">
            <ScrollArea h={ALTURA_ABA} offsetScrollbars>
              <Paper withBorder p="sm" radius="md">
                {titulo('Endereço principal')}
                <div className="grid grid-cols-12 gap-4">
                  <div className="col-span-2">
                    <Controller name="cep" control={control} render={({ field }) => (
                      <TextInput label="CEP" placeholder="00000-000" description="Preenche o endereço" {...field}
                        rightSection={buscandoCep ? <Loader size={14} /> : undefined}
                        onChange={(e) => { field.onChange(e); const v = e.currentTarget.value; if (v.replace(/\D/g, '').length === 8) void buscarCep(v) }}
                        onBlur={(e) => { field.onBlur(); void buscarCep(e.currentTarget.value) }} />
                    )} />
                  </div>
                  <div className="col-span-8">
                    <Controller name="logradouro" control={control} render={({ field }) => (
                      <TextInput label="Logradouro" placeholder="Rua, Av, etc." {...field} />
                    )} />
                  </div>
                  <div className="col-span-2">
                    <Controller name="numero" control={control} render={({ field }) => (
                      <TextInput label="Número" placeholder="S/N" {...field} />
                    )} />
                  </div>
                  <div className="col-span-6">
                    <Controller name="complemento" control={control} render={({ field }) => (
                      <TextInput label="Complemento" {...field} />
                    )} />
                  </div>
                  <div className="col-span-6">
                    <Controller name="bairro" control={control} render={({ field }) => (
                      <TextInput label="Bairro" {...field} />
                    )} />
                  </div>
                  <div className="col-span-6">
                    <Controller name="cidade" control={control} render={({ field }) => (
                      <MunicipioAutocomplete label="Cidade" uf={ufWatch || ''} value={field.value || ''} onChange={field.onChange}
                        onSelect={(m) => setValue('codigoMunicipio', m.codigo, { shouldDirty: true })} />
                    )} />
                  </div>
                  <div className="col-span-2">
                    <Controller name="uf" control={control} render={({ field }) => (
                      <Select label="UF" data={UFS} searchable clearable value={field.value || null} onChange={(v) => { if ((v || '') !== (field.value || '')) setValue('codigoMunicipio', '', { shouldDirty: true }); field.onChange(v || '') }} />
                    )} />
                  </div>
                  <div className="col-span-4">
                    <Controller name="codigoMunicipio" control={control} render={({ field }) => (
                      <TextInput label="Cód. Município (IBGE)" placeholder="escolha a cidade" description="Obrigatório na NF-e" maxLength={7} {...field} />
                    )} />
                  </div>
                </div>
              </Paper>
            </ScrollArea>
          </Tabs.Panel>

          <Tabs.Panel value="fiscal">
            <ScrollArea h={ALTURA_ABA} offsetScrollbars>
              <div className="grid grid-cols-3 gap-4">
                <Paper withBorder p="sm" radius="md">
                  {titulo('Contribuinte')}
                  <Stack gap="sm">
                    <Controller name="indicadorIe" control={control} render={({ field }) => (
                      <Select label="Indicador da IE" data={INDICADORES_IE} value={field.value != null ? String(field.value) : ''}
                        onChange={(v) => field.onChange(v ? (Number(v) as 1 | 2 | 9) : null)} allowDeselect={false} />
                    )} />
                    <Controller name="inscricaoSuframa" control={control} render={({ field }) => (
                      <TextInput label="Inscrição Suframa" maxLength={12} {...field} />
                    )} />
                    <Controller name="emailNfe" control={control} render={({ field }) => (
                      <TextInput label="E-mail para NF-e" placeholder="vazio = e-mail do contato" {...field} />
                    )} />
                  </Stack>
                </Paper>
                <Paper withBorder p="sm" radius="md">
                  {titulo('Regime e ICMS')}
                  <Stack gap="sm">
                    <Controller name="aliquotaIcms" control={control} render={({ field }) => (
                      <NumberInput label="Alíquota de ICMS própria (%)" description="Vazio = automática pela UF" min={0} max={100} decimalScale={2}
                        value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
                    )} />
                    <Controller name="optanteSimples" control={control} render={({ field }) => (
                      <Switch label="Optante do Simples Nacional" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                    )} />
                    <Controller name="consumidorFinal" control={control} render={({ field }) => (
                      <Switch label="Consumidor final" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                    )} />
                    <Controller name="icmsDiferimento" control={control} render={({ field }) => (
                      <Switch
                        label="Diferimento do ICMS (vendas internas)"
                        description="A NF-e sai com CST 51 e ICMS diferido. Defina com a contabilidade."
                        checked={!!field.value}
                        onChange={(e) => field.onChange(e.currentTarget.checked)}
                      />
                    )} />
                  </Stack>
                </Paper>
                <Paper withBorder p="sm" radius="md">
                  {titulo('Exterior')}
                  <Stack gap="sm">
                    <Controller name="exterior" control={control} render={({ field }) => (
                      <Switch label="Cliente no exterior" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                    )} />
                    <Controller name="codigoPais" control={control} render={({ field }) => (
                      <AutocompleteCodigo label="País (código Bacen)" placeholder="2496 = Estados Unidos" maxLength={4} opcoes={PAISES_BACEN} value={field.value} onChange={(cod: string) => {
                        field.onChange(cod)
                        const p = PAISES_BACEN.find((x) => x.value === cod)
                        if (p) setValue('nomePais', p.nome, { shouldDirty: true })
                      }} />
                    )} />
                    <Controller name="nomePais" control={control} render={({ field }) => (
                      <TextInput label="País" maxLength={60} {...field} />
                    )} />
                    <Controller name="documentoEstrangeiro" control={control} render={({ field }) => (
                      <TextInput label="Documento estrangeiro" description="idEstrangeiro na NF-e" maxLength={20} {...field} />
                    )} />
                  </Stack>
                </Paper>
              </div>
            </ScrollArea>
          </Tabs.Panel>

          <Tabs.Panel value="logistica">
            <ScrollArea h={ALTURA_ABA} offsetScrollbars>
              <div className="grid grid-cols-2 gap-4">
                <Paper withBorder p="sm" radius="md">
                  {titulo('Entrega e expedição')}
                  <Stack gap="sm">
                    <Controller name="rotaId" control={control} render={({ field }) => (
                      <Select
                        label="Rota de Entrega"
                        placeholder="Selecione uma rota (opcional)"
                        data={rotaOptions}
                        searchable
                        clearable
                        value={field.value || null}
                        onChange={(v) => field.onChange(v || null)}
                      />
                    )} />
                    <Controller name="shelfLifeMinimoExpedicaoDias" control={control} render={({ field }) => (
                      <NumberInput
                        label="Shelf life mínimo p/ expedição (dias)"
                        description="Lotes que vencem antes disso são pulados no picking (FEFO)."
                        placeholder="Ex: 60"
                        min={0}
                        allowDecimal={false}
                        value={field.value ?? ''}
                        onChange={(v) => field.onChange(v === '' ? null : typeof v === 'number' ? v : null)}
                      />
                    )} />
                  </Stack>
                </Paper>
                <Paper withBorder p="sm" radius="md">
                  {titulo('Geolocalização')}
                  {isEditing ? (
                    <Stack gap="sm">
                      <div className="grid grid-cols-2 gap-3">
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
                    </Stack>
                  ) : (
                    <Text size="sm" c="dimmed">Disponível depois de salvar o cliente.</Text>
                  )}
                </Paper>
              </div>
            </ScrollArea>
          </Tabs.Panel>
          <Tabs.Panel value="entrega">
            <ScrollArea h={ALTURA_ABA} offsetScrollbars>
              {isEditing ? (
                <Stack gap="md">
                  <Paper withBorder p="sm" radius="md">
                    <Group justify="space-between" mb={4}>
                      {titulo('Entrega')}
                      <Controller name="entregaNaTransportadora" control={control} render={({ field }) => (
                        <Switch size="xs" label="Entrega na transportadora" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                      )} />
                    </Group>
                    <EnderecosAdicionaisCliente tipo="ENTREGA" estado={enderecos} />
                  </Paper>
                  <Paper withBorder p="sm" radius="md">
                    {titulo('Cobrança')}
                    <div className="grid grid-cols-2 gap-3 mb-3">
                      <Controller name="bancoCobranca" control={control} render={({ field }) => (
                        <Select label="Banco de cobrança" data={BANCOS} searchable clearable value={field.value || null} onChange={(v) => field.onChange(v || null)} />
                      )} />
                      <Controller name="contatoCobrancaId" control={control} render={({ field }) => (
                        <Select label="Contato para e-mail de cobrança" data={contatos.opcoes} clearable placeholder={contatos.opcoes.length ? 'escolha o contato' : 'cadastre na aba Contatos'}
                          value={field.value || null} onChange={(v) => field.onChange(v || null)} />
                      )} />
                    </div>
                    <EnderecosAdicionaisCliente tipo="COBRANCA" estado={enderecos} />
                  </Paper>
                </Stack>
              ) : (
                <Text size="sm" c="dimmed">Disponível depois de salvar o cliente.</Text>
              )}
            </ScrollArea>
          </Tabs.Panel>

          <Tabs.Panel value="comercial">
            <ScrollArea h={ALTURA_ABA} offsetScrollbars>
              <div className="grid grid-cols-3 gap-3">
                <Paper withBorder p="sm" radius="md">
                  {titulo('Venda')}
                  <Stack gap="sm">
                    <Controller name="prazoPagamentoPadraoId" control={control} render={({ field }) => (
                      <Select label="Condição de pagamento" description="sugerida no orçamento" data={prazos} searchable clearable value={field.value || null} onChange={(v) => field.onChange(v || null)} />
                    )} />
                    <Controller name="contatoOrcamentoId" control={control} render={({ field }) => (
                      <Select label="Contato padrão do orçamento" data={contatos.opcoes} clearable placeholder={contatos.opcoes.length ? 'escolha o contato' : 'cadastre na aba Contatos'}
                        value={field.value || null} onChange={(v) => field.onChange(v || null)} />
                    )} />
                    <Controller name="transportadoraId" control={control} render={({ field }) => (
                      <Select label="Transportador" data={transportadoras} searchable clearable value={field.value || null} onChange={(v) => field.onChange(v || null)} />
                    )} />
                    <Controller name="localidadeFrete" control={control} render={({ field }) => (
                      <TextInput label="Localidade de frete" maxLength={80} {...field} />
                    )} />
                  </Stack>
                </Paper>
                <Paper withBorder p="sm" radius="md">
                  {titulo('Produção e excedente')}
                  <Stack gap="sm">
                    <Controller name="prazoProducaoDias" control={control} render={({ field }) => (
                      <NumberInput label="Prazo de produção / entrega (dias)" min={0} allowDecimal={false} value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
                    )} />
                    <Controller name="excedenteOpPerc" control={control} render={({ field }) => (
                      <NumberInput label="Excedente para OP (%)" min={0} max={100} decimalScale={2} value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
                    )} />
                    <Controller name="excedenteFatPerc" control={control} render={({ field }) => (
                      <NumberInput label="Excedente para faturamento / entrega (%)" min={0} max={100} decimalScale={2} value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
                    )} />
                    <Controller name="naoAbaterExcedente" control={control} render={({ field }) => (
                      <Switch label="Ao faturar excedente, não abater da próxima entrega" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                    )} />
                  </Stack>
                </Paper>
                <Paper withBorder p="sm" radius="md">
                  {titulo('Crédito e contabilidade')}
                  <Stack gap="sm">
                    <Controller name="creditoRestrito" control={control} render={({ field }) => (
                      <Switch label="Crédito restrito" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                    )} />
                    <Controller name="limiteCredito" control={control} render={({ field }) => (
                      <NumberInput label="Limite de crédito (R$)" min={0} decimalScale={2} thousandSeparator="." decimalSeparator="," value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
                    )} />
                    <Controller name="validadeCredito" control={control} render={({ field }) => (
                      <TextInput type="date" label="Validade do crédito" value={field.value ?? ''} onChange={(e) => field.onChange(e.currentTarget.value || null)} />
                    )} />
                    <Controller name="codigoContabil" control={control} render={({ field }) => (
                      <TextInput label="Código contábil" maxLength={40} {...field} />
                    )} />
                  </Stack>
                </Paper>
              </div>
            </ScrollArea>
          </Tabs.Panel>

          <Tabs.Panel value="faturamento">
            <ScrollArea h={ALTURA_ABA} offsetScrollbars>
              <div className="grid grid-cols-2 gap-3">
                <Paper withBorder p="sm" radius="md">
                  {titulo('IPI do cliente')}
                  <Stack gap="sm">
                    <Controller name="ipiCst" control={control} render={({ field }) => (
                      <SelectCst tipo="IPI" label="CST IPI" placeholder="vazio = do produto / natureza" value={field.value} onChange={field.onChange} />
                    )} />
                    <Controller name="ipiEnquadramento" control={control} render={({ field }) => (
                      <AutocompleteCodigo label="Código de enquadramento do IPI" placeholder="vazio = do produto" maxLength={3} opcoes={ENQUADRAMENTOS_IPI} value={field.value} onChange={field.onChange} />
                    )} />
                    <Controller name="naoContribuinteIpi" control={control} render={({ field }) => (
                      <Switch label="Não contribuinte de IPI" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                    )} />
                    <Controller name="incentivoSuframaIpi" control={control} render={({ field }) => (
                      <Switch label="Incentivo Suframa para IPI" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                    )} />
                  </Stack>
                </Paper>
                <Paper withBorder p="sm" radius="md">
                  {titulo('E-mail da NF-e')}
                  <Stack gap="sm">
                    <Controller name="enviarEmailNfe" control={control} render={({ field }) => (
                      <Switch label="Enviar aviso por e-mail após a emissão da NF-e" checked={!!field.value} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                    )} />
                    <Group>
                      <Controller name="emailNfeDanfe" control={control} render={({ field }) => (
                        <Switch size="xs" label="Anexar DANFE" disabled={!enviarEmailNfeWatch} checked={field.value !== false} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                      )} />
                      <Controller name="emailNfeXml" control={control} render={({ field }) => (
                        <Switch size="xs" label="Anexar XML" disabled={!enviarEmailNfeWatch} checked={field.value !== false} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                      )} />
                    </Group>
                    <Controller name="contatoNfeId" control={control} render={({ field }) => (
                      <Select label="Contato que recebe a NF-e" data={contatos.opcoes} clearable placeholder={contatos.opcoes.length ? 'escolha o contato' : 'cadastre na aba Contatos'}
                        value={field.value || null} onChange={(v) => field.onChange(v || null)} />
                    )} />
                    <Text size="xs" c="dimmed">O e-mail para NF-e da aba Fiscal / NF-e continua valendo como destinatário principal.</Text>
                  </Stack>
                </Paper>
              </div>
            </ScrollArea>
          </Tabs.Panel>

          <Tabs.Panel value="contatos">
            <ScrollArea h={ALTURA_ABA} offsetScrollbars>
              {isEditing ? <ContatosCliente estado={contatos} /> : <Text size="sm" c="dimmed">Disponível depois de salvar o cliente.</Text>}
            </ScrollArea>
          </Tabs.Panel>

          <Tabs.Panel value="comissoes">
            <ScrollArea h={ALTURA_ABA} offsetScrollbars>
              {isEditing ? (
                <AgentesComissaoCliente clienteId={editData.id} />
              ) : (
                <Text size="sm" c="dimmed">Disponível depois de salvar o cliente.</Text>
              )}
            </ScrollArea>
          </Tabs.Panel>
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
