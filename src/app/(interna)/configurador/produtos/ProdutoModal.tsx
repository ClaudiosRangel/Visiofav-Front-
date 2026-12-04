'use client'

import { Modal, TextInput, Button, Group, Select, NumberInput, Tabs, Text, Image, FileButton, ActionIcon, Stack, Tooltip, Badge, Table, LoadingOverlay, Switch, Alert, ScrollArea, Paper } from '@mantine/core'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { notifications } from '@mantine/notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconPhoto, IconTrash, IconUpload, IconInfoCircle, IconAlertCircle, IconWand } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { mapearModosBloqueio } from '@/lib/mapearModosBloqueio'
import { BloqueioConferenciaSection } from './BloqueioConferenciaSection'
import { AutocompleteCodigo, BuscaTabelaFiscal, CCLASSTRIB_COMUNS, CSTS_IBS_CBS, ENQUADRAMENTOS_IPI, SelectCodigo, SelectCst, TIPOS_ITEM_SPED, UNIDADES_COMERCIAIS } from '@/components/fiscal/CamposFiscais'
import { deveExibirAlertaEnriquecimentoSku } from '@/utils/produtoSku'
import { rlmPercentParaDias, estadoCamposShelfLife } from '@/utils/shelfLifeRlm'

const ORIGENS = [
  { value: '0', label: '0 - Nacional' },
  { value: '1', label: '1 - Estrangeira (importação direta)' },
  { value: '2', label: '2 - Estrangeira (mercado interno)' },
  { value: '3', label: '3 - Nacional com conteúdo importado > 40%' },
  { value: '5', label: '5 - Nacional com conteúdo importado ≤ 40%' },
  { value: '6', label: '6 - Estrangeira (importação direta, sem similar)' },
  { value: '7', label: '7 - Estrangeira (mercado interno, sem similar)' },
  { value: '8', label: '8 - Nacional com conteúdo importado > 70%' },
]

const produtoSchema = z.object({
  // Dados gerais
  codigo: z.string().min(1, 'Código é obrigatório'),
  nome: z.string().min(1, 'Nome é obrigatório'),
  descricao: z.string().optional(),
  unidade: z.string().min(1, 'Unidade é obrigatória'),
  precoBase: z.number().min(0).optional(),
  status: z.boolean().default(true),
  shelfLifeMinimo: z.number().int().positive().nullable().optional(),
  classificacaoPcp: z.string().nullable().optional(),
  tipoFisico: z.string().nullable().optional(),
  exigeLote: z.boolean().optional(),
  aceitarSenha: z.boolean().optional(),
  aceitarCcePendente: z.boolean().optional(),
  toleranciaQuantidadePercentual: z.number().min(0).max(100).nullable().optional(),
  // Hierarquia Mercadológica — vínculo ao nível folha (Família).
  familiaId: z.string().nullable().optional(),
  // Atributos Logísticos e Shelf Life (spec atributos-logisticos-shelf-life).
  periculosidade: z.string().nullable().optional(),
  shelfLifeTotalDias: z.number().int().positive().nullable().optional(),
  percentualVidaUtilMinimoRecebimento: z.number().min(0).max(100).nullable().optional(),
  diasQuarentenaVencimento: z.number().int().min(0).nullable().optional(),
  // Código de barras
  cEAN: z.string().max(14).optional(),
  // Fiscal
  ncm: z.string().max(8).optional(),
  cfopEstadual: z.string().max(4).optional(),
  cfopInterest: z.string().max(4).optional(),
  cst: z.string().max(3).optional(),
  csosn: z.string().max(4).optional(),
  aliqICMS: z.number().min(0).max(100).optional(),
  aliqIPI: z.number().min(0).max(100).optional(),
  cstPIS: z.string().max(2).optional(),
  aliqPIS: z.number().min(0).max(100).optional(),
  cstCOFINS: z.string().max(2).optional(),
  aliqCOFINS: z.number().min(0).max(100).optional(),
  origemProd: z.number().int().min(0).max(8).optional(),
  // Fiscal complementar (mesmos campos do cadastro fiscal do sistema de referência)
  cest: z.string().max(7).optional(),
  exTipi: z.string().max(3).optional(),
  ipiCst: z.string().max(2).optional(),
  ipiEnquadramento: z.string().max(3).optional(),
  cBenef: z.string().max(10).optional(),
  unidadeTributavel: z.string().max(6).optional(),
  fatorTributavel: z.number().positive().nullable().optional(),
  gtinTributavel: z.string().max(14).optional(),
  numeroFci: z.string().max(36).optional(),
  percentualImportado: z.number().min(0).max(100).nullable().optional(),
  escalaRelevante: z.boolean().optional(),
  cnpjFabricante: z.string().max(14).optional(),
  cstIbsCbs: z.string().max(3).optional(),
  cClassTrib: z.string().max(6).optional(),
  tipoItemSped: z.string().max(2).optional(),
})

type ProdutoForm = z.infer<typeof produtoSchema>

interface Props { opened: boolean; onClose: () => void; editData?: Record<string, any> | null }

export default function ProdutoModal({ opened, onClose, editData }: Props) {
  const queryClient = useQueryClient()
  const isEditing = !!editData
  const [imagemUrl, setImagemUrl] = useState<string | null>(null)
  const [uploadingImg, setUploadingImg] = useState(false)

  // Buscar produto completo (com campos de bloqueio) em modo edição
  const { data: produtoCompleto } = useQuery({
    queryKey: ['produto-detalhe', editData?.id],
    queryFn: async () => {
      const { data } = await api.get(`/produtos/${editData?.id}`)
      return data
    },
    enabled: !!editData?.id && opened,
    staleTime: 0, // Sempre buscar fresco ao abrir
  })

  // Buscar saldos/lotes do produto (apenas em modo edição)
  const { data: saldosResp, isLoading: saldosLoading } = useQuery({
    queryKey: ['saldos-produto', editData?.id],
    queryFn: async () => {
      const { data } = await api.get('/saldos', { params: { search: editData?.codigo, limit: 100 } })
      // Filtrar apenas saldos deste produto (search pode retornar outros)
      const saldos = (data?.data || []).filter((s: any) => s.produtoId === editData?.id)
      return saldos
    },
    enabled: !!editData?.id,
    staleTime: 1000 * 30,
  })

  const criar = useMutation({
    mutationFn: async (body: any) => { const { data } = await api.post('/produtos', body); return data },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['produtos'] }),
  })

  const atualizar = useMutation({
    mutationFn: async ({ id, ...body }: any) => { const { data } = await api.put(`/produtos/${id}`, body); return data },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['produtos'] })
      queryClient.invalidateQueries({ queryKey: ['produto-detalhe', variables.id] })
    },
  })

  // Hierarquia Mercadológica — carrega TODOS os níveis ativos para montar a
  // classificação guiada em cascata (Departamento → Seção → Categoria → Família).
  // O vínculo persistido é sempre a Família (nível folha) via familiaId.
  const { data: niveisResp } = useQuery<any>({
    queryKey: ['hierarquia-todos'],
    queryFn: async () => { const { data } = await api.get('/hierarquia-mercadologica', { params: { status: true, limit: 2000 } }); return data },
    enabled: opened,
    staleTime: 1000 * 60,
  })
  const todosNiveis: any[] = niveisResp?.data || []
  const niveisPorTipo = (tipo: string, paiId: string | null) =>
    todosNiveis
      .filter((n) => n.tipo === tipo && (paiId === null ? true : n.paiId === paiId))
      .map((n) => ({ value: n.id, label: `${n.codigoHierarquico} — ${n.descricao}` }))
  const nivelById = (id: string | null) => (id ? todosNiveis.find((n) => n.id === id) : null)

  // Estado da cascata (ids selecionados por nível).
  const [depId, setDepId] = useState<string | null>(null)
  const [secId, setSecId] = useState<string | null>(null)
  const [catId, setCatId] = useState<string | null>(null)

  const { control, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<ProdutoForm>({
    resolver: zodResolver(produtoSchema),
    defaultValues: { codigo: '', nome: '', unidade: 'UN', precoBase: 0, status: true, shelfLifeMinimo: null, classificacaoPcp: null, tipoFisico: null, exigeLote: false, aceitarSenha: false, aceitarCcePendente: false, toleranciaQuantidadePercentual: null, origemProd: 0, aliqICMS: 0, aliqIPI: 0, aliqPIS: 0, aliqCOFINS: 0 },
  })

  // Ocorrência 8 do relatório 3: Shelf-Life Mínimo (dias) × RLM Recebimento (%)
  // são a mesma trava de recebimento (padrão SAP). Preencher dias inibe o %;
  // preencher o % calcula os dias (exige o shelf life total).
  const shelfLifeMinimoWatch = watch('shelfLifeMinimo')
  const rlmPercentWatch = watch('percentualVidaUtilMinimoRecebimento')
  const shelfLifeTotalWatch = watch('shelfLifeTotalDias')
  const { diasDesabilitado, rlmDesabilitado } = estadoCamposShelfLife(
    shelfLifeMinimoWatch ?? null,
    rlmPercentWatch ?? null,
  )

  useEffect(() => {
    if (!opened) return

    if (editData) {
      // Aguardar produtoCompleto para ter os campos de bloqueio corretos
      const dados = produtoCompleto ?? editData
      const bloqueio = mapearModosBloqueio(dados)
      reset({
        codigo: dados.codigo || '',
        nome: dados.nome || dados.descricao || '',
        descricao: dados.descricao || '',
        unidade: dados.unidade || 'UN',
        precoBase: Number(dados.precoBase) || 0,
        status: dados.status ?? true,
        shelfLifeMinimo: dados.shelfLifeMinimo ?? null,
        classificacaoPcp: dados.classificacaoPcp || null,
        tipoFisico: dados.tipoFisico || null,
        exigeLote: dados.exigeLote ?? false,
        aceitarSenha: bloqueio.aceitarSenha,
        aceitarCcePendente: bloqueio.aceitarCcePendente,
        toleranciaQuantidadePercentual: dados.toleranciaQuantidadePercentual ?? null,
        cEAN: dados.cEAN || dados.codigoBarra || '',
        ncm: dados.ncm || '',
        cfopEstadual: dados.cfopEstadual || '',
        cfopInterest: dados.cfopInterest || '',
        cst: dados.cst || '',
        csosn: dados.csosn || '',
        aliqICMS: Number(dados.aliqICMS) || 0,
        aliqIPI: Number(dados.aliqIPI) || 0,
        cstPIS: dados.cstPIS || '',
        aliqPIS: Number(dados.aliqPIS) || 0,
        cstCOFINS: dados.cstCOFINS || '',
        aliqCOFINS: Number(dados.aliqCOFINS) || 0,
        origemProd: dados.origemProd ?? 0,
        cest: dados.cest || '',
        exTipi: dados.exTipi || '',
        ipiCst: dados.ipiCst || '',
        ipiEnquadramento: dados.ipiEnquadramento || '',
        cBenef: dados.cBenef || '',
        unidadeTributavel: dados.unidadeTributavel || '',
        fatorTributavel: dados.fatorTributavel != null ? Number(dados.fatorTributavel) : null,
        gtinTributavel: dados.gtinTributavel || '',
        numeroFci: dados.numeroFci || '',
        percentualImportado: dados.percentualImportado != null ? Number(dados.percentualImportado) : null,
        escalaRelevante: dados.escalaRelevante ?? true,
        cnpjFabricante: dados.cnpjFabricante || '',
        cstIbsCbs: dados.cstIbsCbs || '',
        cClassTrib: dados.cClassTrib || '',
        tipoItemSped: dados.tipoItemSped || '',
        familiaId: dados.familiaId ?? null,
        periculosidade: dados.periculosidade ?? null,
        shelfLifeTotalDias: dados.shelfLifeTotalDias ?? null,
        percentualVidaUtilMinimoRecebimento: dados.percentualVidaUtilMinimoRecebimento != null ? Number(dados.percentualVidaUtilMinimoRecebimento) : null,
        diasQuarentenaVencimento: dados.diasQuarentenaVencimento ?? null,
      })
      setImagemUrl(dados.imagemUrl || null)
    } else {
      reset({ codigo: '', nome: '', unidade: 'UN', precoBase: 0, status: true, shelfLifeMinimo: null, classificacaoPcp: null, tipoFisico: null, exigeLote: false, aceitarSenha: false, aceitarCcePendente: false, toleranciaQuantidadePercentual: null, origemProd: 0, aliqICMS: 0, aliqIPI: 0, aliqPIS: 0, aliqCOFINS: 0, familiaId: null })
      setImagemUrl(null)
    }
  }, [editData, produtoCompleto, reset, opened])

  // Pré-preenche a cascata (Departamento/Seção/Categoria) subindo a árvore a
  // partir da Família salva no produto. SEMPRE reseta primeiro — sem isso, ao
  // abrir outro produto, os níveis do produto anterior "grudavam" na tela.
  useEffect(() => {
    if (!opened) return

    // Reset base: modal fechado/aberto ou troca de produto começa limpo.
    setDepId(null); setSecId(null); setCatId(null)

    const familiaId = (produtoCompleto ?? editData)?.familiaId
    if (!familiaId || todosNiveis.length === 0) {
      setValue('familiaId', familiaId ?? null, { shouldDirty: false })
      return
    }

    // familiaId aponta para a SUBCATEGORIA (folha). Sobe a árvore:
    // subcategoria → categoria → seção → departamento.
    const subcategoria = nivelById(familiaId)
    const categoria = nivelById(subcategoria?.paiId ?? null)
    const secao = nivelById(categoria?.paiId ?? null)
    const departamento = nivelById(secao?.paiId ?? null)
    setDepId(departamento?.id ?? null)
    setSecId(secao?.id ?? null)
    setCatId(categoria?.id ?? null)
    setValue('familiaId', familiaId, { shouldDirty: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, editData?.id, produtoCompleto?.id, niveisResp])

  async function onSubmit(data: ProdutoForm) {
    try {
      if (isEditing) {
        await atualizar.mutateAsync({ id: editData!.id, ...data })
      } else {
        await criar.mutateAsync(data)
      }
      notifications.show({ title: 'Sucesso', message: isEditing ? 'Produto atualizado' : 'Produto criado', color: 'green' })
      onClose()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar', color: 'red' })
    }
  }

  async function handleUploadImagem(file: File | null) {
    if (!file || !editData?.id) return
    setUploadingImg(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const { data } = await api.post(`/produtos/${editData.id}/imagem`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setImagemUrl(data.imagemUrl)
      queryClient.invalidateQueries({ queryKey: ['produtos'] })
      notifications.show({ title: 'Sucesso', message: 'Imagem enviada', color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao enviar imagem', color: 'red' })
    } finally {
      setUploadingImg(false)
    }
  }

  async function handleRemoverImagem() {
    if (!editData?.id) return
    try {
      await api.delete(`/produtos/${editData.id}/imagem`)
      setImagemUrl(null)
      queryClient.invalidateQueries({ queryKey: ['produtos'] })
      notifications.show({ title: 'Sucesso', message: 'Imagem removida', color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: 'Falha ao remover imagem', color: 'red' })
    }
  }

  // Sugere o próximo código sequencial (6 dígitos) e preenche o campo Código.
  // Não consome o contador (só prévia); o código definitivo é resolvido no save.
  const [gerandoCodigo, setGerandoCodigo] = useState(false)
  async function handleGerarCodigo() {
    setGerandoCodigo(true)
    try {
      const { data } = await api.get('/produtos/proximo-codigo')
      setValue('codigo', data.codigo, { shouldValidate: true, shouldDirty: true })
    } catch (err: any) {
      notifications.show({
        title: 'Erro',
        message: err?.response?.data?.message || 'Falha ao gerar código automático',
        color: 'red',
      })
    } finally {
      setGerandoCodigo(false)
    }
  }

  // Todas as abas no mesmo tamanho (o modal não cresce nem encolhe ao trocar de aba).
  const ALTURA_ABA = 470
  const campo = (rotulo: string) => <Text size="xs" fw={600} c="dimmed" tt="uppercase" mb={6}>{rotulo}</Text>

  return (
    <Modal opened={opened} onClose={onClose} title={isEditing ? 'Editar Produto' : 'Novo Produto'} size={1180} centered closeOnClickOutside={false}>
      <form onSubmit={handleSubmit(onSubmit)}>
        {/* ===== ALERTA DE ENRIQUECIMENTO DE SKU — sempre visível, independente da aba selecionada ===== */}
        {deveExibirAlertaEnriquecimentoSku(produtoCompleto?.motivoFalhaEnriquecimentoSku) && (
          <Alert icon={<IconAlertCircle size={16} />} color="orange" variant="light" mb="sm">
            O SKU deste produto não foi enriquecido automaticamente: {produtoCompleto.motivoFalhaEnriquecimentoSku}.
            Verifique os dados logísticos na aba &quot;Estoque / Lotes&quot;.
          </Alert>
        )}

        {/* ===== CABEÇALHO COMPACTO — sempre visível acima das abas ===== */}
        <Paper withBorder radius="md" p="sm" mb="sm">
          <Group align="flex-start" wrap="nowrap" gap="md">
            {isEditing && (
              <Stack gap={4} align="center">
                {imagemUrl ? (
                  <Image src={imagemUrl} alt="Imagem do produto" w={72} h={72} fit="contain" radius="md" style={{ border: '1px solid var(--mantine-color-default-border)' }} />
                ) : (
                  <div className="w-[72px] h-[72px] rounded-md flex items-center justify-center border border-dashed border-gray-400">
                    <IconPhoto size={28} className="text-gray-400" />
                  </div>
                )}
                <Group gap={4}>
                  <FileButton onChange={handleUploadImagem} accept="image/png,image/jpeg,image/webp,image/gif">
                    {(props) => (
                      <Tooltip label="Imagem até 2MB (JPEG, PNG, WebP)">
                        <ActionIcon size="sm" variant="light" loading={uploadingImg} aria-label={imagemUrl ? 'Trocar imagem' : 'Enviar imagem'} {...props}>
                          <IconUpload size={14} />
                        </ActionIcon>
                      </Tooltip>
                    )}
                  </FileButton>
                  {imagemUrl && (
                    <ActionIcon size="sm" variant="light" color="red" onClick={handleRemoverImagem} aria-label="Remover imagem">
                      <IconTrash size={14} />
                    </ActionIcon>
                  )}
                </Group>
              </Stack>
            )}
            <div className="flex-1 grid grid-cols-12 gap-3">
              <div className="col-span-2">
                <Controller name="codigo" control={control} render={({ field }) => (
                  <TextInput
                    label={<>Código <span style={{ color: 'red' }}>*</span></>}
                    placeholder="PROD001"
                    error={errors.codigo?.message}
                    {...field}
                    rightSectionWidth={!isEditing ? 40 : undefined}
                    rightSection={!isEditing ? (
                      <Tooltip label="Gerar código automático">
                        <ActionIcon variant="light" loading={gerandoCodigo} onClick={handleGerarCodigo} aria-label="Gerar código automático">
                          <IconWand size={16} />
                        </ActionIcon>
                      </Tooltip>
                    ) : undefined}
                  />
                )} />
              </div>
              <div className="col-span-5">
                <Controller name="nome" control={control} render={({ field }) => (
                  <TextInput label={<>Nome <span style={{ color: 'red' }}>*</span></>} placeholder="Nome do produto" error={errors.nome?.message} {...field} />
                )} />
              </div>
              <div className="col-span-5">
                <Controller name="descricao" control={control} render={({ field }) => (
                  <TextInput label="Descrição detalhada" placeholder="Descrição completa do produto" {...field} />
                )} />
              </div>
            </div>
          </Group>
        </Paper>

        {/* ===== ABAS — mesma altura para todas ===== */}
        <Tabs defaultValue="geral" keepMounted>
          <Tabs.List mb="sm">
            <Tabs.Tab value="geral">Dados Gerais</Tabs.Tab>
            <Tabs.Tab value="fiscal">Fiscal / NF-e</Tabs.Tab>
            <Tabs.Tab value="logistica">Logística e Validade</Tabs.Tab>
            <Tabs.Tab value="classificacao">Hierarquia e Conferência</Tabs.Tab>
            {isEditing && <Tabs.Tab value="estoque">Estoque / Lotes</Tabs.Tab>}
          </Tabs.List>

          {/* ABA GERAL */}
          <Tabs.Panel value="geral">
            <ScrollArea h={ALTURA_ABA} type="auto" offsetScrollbars>
              <div className="grid grid-cols-4 gap-4">
                <Controller name="unidade" control={control} render={({ field }) => (
                  <SelectCodigo label={<>Unidade <span style={{ color: 'red' }}>*</span></>} opcoes={UNIDADES_COMERCIAIS} clearable={false} error={errors.unidade?.message} value={field.value} onChange={field.onChange} />
                )} />
                <Controller name="precoBase" control={control} render={({ field }) => (
                  <NumberInput label="Preço Base" prefix="R$ " decimalScale={4} min={0} value={field.value} onChange={(v) => field.onChange(typeof v === 'number' ? v : 0)} />
                )} />
                <Controller name="cEAN" control={control} render={({ field }) => (
                  <TextInput label="EAN / GTIN" placeholder="7891234560012" maxLength={14} {...field} />
                )} />
                <Controller name="status" control={control} render={({ field }) => (
                  <Select label="Status" data={[{ value: 'true', label: 'Ativo' }, { value: 'false', label: 'Inativo' }]} value={String(field.value)} onChange={(v) => field.onChange(v === 'true')} />
                )} />
                <Controller name="exigeLote" control={control} render={({ field }) => (
                  <div className="flex flex-col justify-end">
                    <Text size="sm" fw={500} mb={4}>Exige Lote</Text>
                    <Switch
                      checked={field.value ?? false}
                      onChange={(e) => field.onChange(e.currentTarget.checked)}
                      label={field.value ? 'Obrigatório' : 'Opcional'}
                      color="teal"
                    />
                    <Text size="xs" c="dimmed" mt={2}>Obriga informar lote na conferência</Text>
                  </div>
                )} />
                {isEditing && editData?.curvaAbc && (
                  <div className="flex flex-col justify-end">
                    <Text size="sm" fw={500} mb={4}>Curva ABC</Text>
                    <Badge color={editData.curvaAbc === 'A' ? 'green' : editData.curvaAbc === 'B' ? 'yellow' : 'red'} variant="light" size="lg">
                      Curva {editData.curvaAbc}
                    </Badge>
                    <Text size="xs" c="dimmed" mt={2}>Calculado automaticamente</Text>
                  </div>
                )}
              </div>
            </ScrollArea>
          </Tabs.Panel>

          {/* ABA FISCAL — três colunas, tudo visível sem rolar */}
          <Tabs.Panel value="fiscal">
            <ScrollArea h={ALTURA_ABA} type="auto" offsetScrollbars>
              <div className="grid grid-cols-3 gap-3">
                <Stack gap="sm">
                  <Paper withBorder radius="md" p="sm">
                    {campo('Classificação')}
                    <div className="grid grid-cols-2 gap-2">
                      <Controller name="ncm" control={control} render={({ field }) => (
                        <BuscaTabelaFiscal tabela="ncm" size="xs" label={<>NCM <span style={{ color: 'red' }}>*</span></>} placeholder="código ou descrição" value={field.value} onChange={field.onChange}
                          onSelecionar={(n) => { const ipi = Number(n?.aliqIPI ?? 0); if (ipi > 0 && !Number(watch('aliqIPI'))) setValue('aliqIPI', ipi, { shouldDirty: true }) }} />
                      )} />
                      <Controller name="exTipi" control={control} render={({ field }) => (
                        <TextInput size="xs" label="EX TIPI" maxLength={3} {...field} />
                      )} />
                      <Controller name="cest" control={control} render={({ field }) => (
                        <BuscaTabelaFiscal tabela="cest" size="xs" label="CEST" placeholder="código ou descrição" filtro={{ ncm: watch('ncm') || undefined }} value={field.value} onChange={field.onChange} />
                      )} />
                      <Controller name="tipoItemSped" control={control} render={({ field }) => (
                        <SelectCodigo size="xs" label="Tipo do item (SPED)" opcoes={TIPOS_ITEM_SPED} placeholder="04 = acabado" value={field.value} onChange={field.onChange} />
                      )} />
                      <div className="col-span-2">
                        <Controller name="origemProd" control={control} render={({ field }) => (
                          <Select size="xs" label="Origem da mercadoria" data={ORIGENS} value={String(field.value ?? 0)} onChange={(v) => field.onChange(parseInt(v || '0'))} />
                        )} />
                      </div>
                      <div className="col-span-2">
                        <Controller name="cBenef" control={control} render={({ field }) => (
                          <TextInput size="xs" label="Benefício fiscal (cBenef)" placeholder="vazio = pelo CST" maxLength={10} {...field} />
                        )} />
                      </div>
                    </div>
                  </Paper>
                  <Paper withBorder radius="md" p="sm">
                    {campo('CFOP padrão de venda')}
                    <div className="grid grid-cols-2 gap-2">
                      <Controller name="cfopEstadual" control={control} render={({ field }) => (
                        <BuscaTabelaFiscal tabela="cfop" size="xs" label="Dentro do estado" placeholder="5101" filtro={{ tipo: 'SAIDA', ambito: 'ESTADUAL' }} value={field.value} onChange={field.onChange} />
                      )} />
                      <Controller name="cfopInterest" control={control} render={({ field }) => (
                        <BuscaTabelaFiscal tabela="cfop" size="xs" label="Fora do estado" placeholder="6101" filtro={{ tipo: 'SAIDA', ambito: 'INTERESTADUAL' }} value={field.value} onChange={field.onChange} />
                      )} />
                    </div>
                    <Text size="xs" c="dimmed" mt={6}>Com a natureza de venda ligada, o CFOP vem da natureza.</Text>
                  </Paper>
                </Stack>

                <Stack gap="sm">
                  <Paper withBorder radius="md" p="sm">
                    {campo('ICMS')}
                    <div className="grid grid-cols-3 gap-2">
                      <Controller name="cst" control={control} render={({ field }) => (
                        <SelectCst tipo="ICMS" size="xs" label="CST" placeholder="00" value={field.value} onChange={field.onChange} />
                      )} />
                      <Controller name="csosn" control={control} render={({ field }) => (
                        <SelectCst tipo="CSOSN" size="xs" label="CSOSN" placeholder="102" value={field.value} onChange={field.onChange} />
                      )} />
                      <Controller name="aliqICMS" control={control} render={({ field }) => (
                        <NumberInput size="xs" label="Alíquota %" min={0} max={100} decimalScale={2} value={field.value} onChange={(v) => field.onChange(typeof v === 'number' ? v : 0)} />
                      )} />
                    </div>
                  </Paper>
                  <Paper withBorder radius="md" p="sm">
                    {campo('IPI')}
                    <div className="grid grid-cols-3 gap-2">
                      <Controller name="aliqIPI" control={control} render={({ field }) => (
                        <NumberInput size="xs" label="Alíquota %" min={0} max={100} decimalScale={2} value={field.value} onChange={(v) => field.onChange(typeof v === 'number' ? v : 0)} />
                      )} />
                      <Controller name="ipiCst" control={control} render={({ field }) => (
                        <SelectCst tipo="IPI" size="xs" label="CST" placeholder="da natureza" value={field.value} onChange={field.onChange} />
                      )} />
                      <Controller name="ipiEnquadramento" control={control} render={({ field }) => (
                        <AutocompleteCodigo size="xs" label="Enquadramento" placeholder="999" maxLength={3} opcoes={ENQUADRAMENTOS_IPI} value={field.value} onChange={field.onChange} />
                      )} />
                    </div>
                  </Paper>
                  <Paper withBorder radius="md" p="sm">
                    {campo('PIS / COFINS')}
                    <div className="grid grid-cols-2 gap-2">
                      <Controller name="cstPIS" control={control} render={({ field }) => (
                        <SelectCst tipo="PIS" size="xs" label="CST PIS" placeholder="01" value={field.value} onChange={field.onChange} />
                      )} />
                      <Controller name="aliqPIS" control={control} render={({ field }) => (
                        <NumberInput size="xs" label="PIS %" min={0} max={100} decimalScale={2} value={field.value} onChange={(v) => field.onChange(typeof v === 'number' ? v : 0)} />
                      )} />
                      <Controller name="cstCOFINS" control={control} render={({ field }) => (
                        <SelectCst tipo="COFINS" size="xs" label="CST COFINS" placeholder="01" value={field.value} onChange={field.onChange} />
                      )} />
                      <Controller name="aliqCOFINS" control={control} render={({ field }) => (
                        <NumberInput size="xs" label="COFINS %" min={0} max={100} decimalScale={2} value={field.value} onChange={(v) => field.onChange(typeof v === 'number' ? v : 0)} />
                      )} />
                    </div>
                  </Paper>
                  <Paper withBorder radius="md" p="sm">
                    {campo('Reforma tributária (IBS/CBS)')}
                    <div className="grid grid-cols-2 gap-2">
                      <Controller name="cstIbsCbs" control={control} render={({ field }) => (
                        <SelectCodigo size="xs" label="CST IBS/CBS" placeholder="da configuração" opcoes={CSTS_IBS_CBS} value={field.value} onChange={field.onChange} />
                      )} />
                      <Controller name="cClassTrib" control={control} render={({ field }) => (
                        <AutocompleteCodigo size="xs" label="cClassTrib" placeholder="da configuração" maxLength={6} opcoes={CCLASSTRIB_COMUNS} value={field.value} onChange={field.onChange} />
                      )} />
                    </div>
                  </Paper>
                </Stack>

                <Stack gap="sm">
                  <Paper withBorder radius="md" p="sm">
                    {campo('Unidade tributável')}
                    <div className="grid grid-cols-2 gap-2">
                      <Controller name="unidadeTributavel" control={control} render={({ field }) => (
                        <SelectCodigo size="xs" label="Unidade" placeholder="igual à comercial" opcoes={UNIDADES_COMERCIAIS} value={field.value} onChange={field.onChange} />
                      )} />
                      <Controller name="fatorTributavel" control={control} render={({ field }) => (
                        <NumberInput size="xs" label="Fator" min={0} decimalScale={6} value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
                      )} />
                      <div className="col-span-2">
                        <Controller name="gtinTributavel" control={control} render={({ field }) => (
                          <TextInput size="xs" label="GTIN tributável" maxLength={14} {...field} />
                        )} />
                      </div>
                    </div>
                  </Paper>
                  <Paper withBorder radius="md" p="sm">
                    {campo('Conteúdo de importação e fabricante')}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="col-span-2">
                        <Controller name="numeroFci" control={control} render={({ field }) => (
                          <TextInput size="xs" label="Número da FCI" maxLength={36} {...field} />
                        )} />
                      </div>
                      <Controller name="percentualImportado" control={control} render={({ field }) => (
                        <NumberInput size="xs" label="% importado" min={0} max={100} decimalScale={2} value={field.value ?? ''} onChange={(v) => field.onChange(typeof v === 'number' ? v : null)} />
                      )} />
                      <Controller name="cnpjFabricante" control={control} render={({ field }) => (
                        <TextInput size="xs" label="CNPJ do fabricante" maxLength={14} {...field} />
                      )} />
                      <div className="col-span-2">
                        <Controller name="escalaRelevante" control={control} render={({ field }) => (
                          <Switch size="xs" label="Produzido em escala relevante" checked={field.value ?? true} onChange={(e) => field.onChange(e.currentTarget.checked)} />
                        )} />
                      </div>
                    </div>
                  </Paper>
                </Stack>
              </div>
            </ScrollArea>
          </Tabs.Panel>

          {/* ABA LOGÍSTICA E VALIDADE */}
          <Tabs.Panel value="logistica">
            <ScrollArea h={ALTURA_ABA} type="auto" offsetScrollbars>
              <div className="grid grid-cols-4 gap-4">
                <Controller name="periculosidade" control={control} render={({ field }) => (
                  <Select
                    label="Periculosidade"
                    placeholder="Selecione"
                    clearable
                    data={[
                      { value: 'ISENTO', label: 'Isento' },
                      { value: 'CARGA_GERAL', label: 'Carga Geral' },
                      { value: 'PERIGOSO', label: 'Perigoso' },
                      { value: 'INFLAMAVEL', label: 'Inflamável' },
                    ]}
                    value={field.value ?? null}
                    onChange={(v) => field.onChange(v)}
                  />
                )} />
                <Controller name="shelfLifeTotalDias" control={control} render={({ field }) => (
                  <Tooltip label="Prazo de validade total do fabricante (dias). Usado para calcular o vencimento a partir da data de fabricação e o RLM %." multiline w={300}>
                    <NumberInput
                      label={<Group gap={4}><Text size="sm">Shelf Life Total (dias)</Text><IconInfoCircle size={14} className="text-zinc-400" /></Group>}
                      placeholder="Ex: 365"
                      min={1}
                      allowDecimal={false}
                      value={field.value ?? ''}
                      onChange={(v) => field.onChange(v === '' ? null : typeof v === 'number' ? v : null)}
                    />
                  </Tooltip>
                )} />
                <Controller name="shelfLifeMinimo" control={control} render={({ field }) => (
                  <Tooltip label="Quantidade mínima de dias de validade restante para aceitar o produto no recebimento. Inibe o RLM (%) quando preenchido." multiline w={300}>
                    <NumberInput
                      label={<Group gap={4}><Text size="sm">Shelf Life Mínimo (dias)</Text><IconInfoCircle size={14} className="text-zinc-400" /></Group>}
                      placeholder="Ex: 30"
                      min={1}
                      allowDecimal={false}
                      disabled={diasDesabilitado}
                      value={field.value ?? ''}
                      onChange={(v) => field.onChange(v === '' ? null : typeof v === 'number' ? v : null)}
                    />
                  </Tooltip>
                )} />
                <Controller name="percentualVidaUtilMinimoRecebimento" control={control} render={({ field }) => (
                  <Tooltip label="RLM — % mínimo de vida útil restante para aceitar o lote no recebimento (ex.: 75%). Ao preencher, calcula o Shelf Life Mínimo (dias) a partir do Shelf Life Total." multiline w={320}>
                    <NumberInput
                      label={<Group gap={4}><Text size="sm">RLM Recebimento (%)</Text><IconInfoCircle size={14} className="text-zinc-400" /></Group>}
                      placeholder="Ex: 75"
                      min={0}
                      max={100}
                      suffix="%"
                      disabled={rlmDesabilitado}
                      value={field.value ?? ''}
                      onChange={(v) => {
                        const novoRlm = v === '' ? null : typeof v === 'number' ? v : null
                        field.onChange(novoRlm)
                        // Deriva os dias a partir do RLM% e do shelf life total (padrão SAP).
                        if (novoRlm != null) {
                          if (!shelfLifeTotalWatch) {
                            notifications.show({
                              title: 'Informe o Shelf Life Total',
                              message: 'Para calcular os dias a partir do RLM (%), preencha antes o Shelf Life Total (dias).',
                              color: 'orange',
                            })
                          } else {
                            const dias = rlmPercentParaDias(novoRlm, shelfLifeTotalWatch)
                            if (dias != null) setValue('shelfLifeMinimo', dias, { shouldDirty: true })
                          }
                        }
                      }}
                    />
                  </Tooltip>
                )} />
                <Controller name="diasQuarentenaVencimento" control={control} render={({ field }) => (
                  <Tooltip label="Faltando este nº de dias para vencer, o lote é bloqueado automaticamente para expedição." multiline w={300}>
                    <NumberInput
                      label={<Group gap={4}><Text size="sm">Quarentena (dias p/ vencer)</Text><IconInfoCircle size={14} className="text-zinc-400" /></Group>}
                      placeholder="Ex: 30"
                      min={0}
                      allowDecimal={false}
                      value={field.value ?? ''}
                      onChange={(v) => field.onChange(v === '' ? null : typeof v === 'number' ? v : null)}
                    />
                  </Tooltip>
                )} />
              </div>
            </ScrollArea>
          </Tabs.Panel>

          {/* ABA HIERARQUIA E CONFERÊNCIA */}
          <Tabs.Panel value="classificacao">
            <ScrollArea h={ALTURA_ABA} type="auto" offsetScrollbars>
              <div className="grid grid-cols-2 gap-4">
                <Paper withBorder radius="md" p="sm">
                  <Controller name="familiaId" control={control} render={({ field }) => {
                    const familiaSel = nivelById(field.value ?? null)
                    return (
                      <div>
                        {campo('Hierarquia mercadológica')}
                        <div className="grid grid-cols-2 gap-3">
                          <Select
                            label="Departamento"
                            placeholder="Selecione"
                            data={niveisPorTipo('DEPARTAMENTO', null)}
                            value={depId}
                            searchable clearable
                            onChange={(v) => { setDepId(v); setSecId(null); setCatId(null); field.onChange(null) }}
                          />
                          <Select
                            label="Seção"
                            placeholder={depId ? 'Selecione' : 'Escolha o departamento'}
                            data={niveisPorTipo('SECAO', depId)}
                            value={secId}
                            disabled={!depId}
                            searchable clearable
                            onChange={(v) => { setSecId(v); setCatId(null); field.onChange(null) }}
                          />
                          <Select
                            label="Categoria"
                            placeholder={secId ? 'Selecione' : 'Escolha a seção'}
                            data={niveisPorTipo('CATEGORIA', secId)}
                            value={catId}
                            disabled={!secId}
                            searchable clearable
                            onChange={(v) => { setCatId(v); field.onChange(null) }}
                          />
                          <Select
                            label="Subcategoria / Família"
                            placeholder={catId ? 'Selecione' : 'Escolha a categoria'}
                            data={niveisPorTipo('SUBCATEGORIA', catId)}
                            value={field.value ?? null}
                            disabled={!catId}
                            searchable clearable
                            onChange={field.onChange}
                          />
                        </div>
                        <Text size="xs" c="dimmed" mt={6}>
                          {familiaSel ? `Classificação: ${familiaSel.codigoHierarquico} — ${familiaSel.descricao}` : 'Sem hierarquia definida'}
                        </Text>
                      </div>
                    )
                  }} />
                </Paper>
                <Paper withBorder radius="md" p="sm">
                  {/* control tipado como any: o zodResolver infere input/output divergentes após familiaId nullable. */}
                  <BloqueioConferenciaSection control={control as any} />
                </Paper>
              </div>
            </ScrollArea>
          </Tabs.Panel>

          {/* ABA ESTOQUE / LOTES */}
          {isEditing && (
            <Tabs.Panel value="estoque">
              <ScrollArea h={ALTURA_ABA} type="auto" offsetScrollbars>
                <div className="relative min-h-[120px]">
                  <LoadingOverlay visible={saldosLoading} />
                  <Group justify="space-between" mb="sm">
                    <Text size="sm" c="dimmed">Código: {editData?.codigo} | Unidade: {editData?.unidade}</Text>
                    {editData?.shelfLifeMinimo && (
                      <Badge color="blue" variant="light">Shelf Life: {editData.shelfLifeMinimo} dias</Badge>
                    )}
                  </Group>

                  {(!saldosResp || saldosResp.length === 0) && !saldosLoading && (
                    <Text size="sm" c="dimmed" ta="center" py="xl">
                      Nenhum saldo em estoque para este produto.
                      <Text component="span" size="xs" c="dimmed" mt={4} display="block">Os saldos aparecem após o endereçamento na conferência de entrada.</Text>
                    </Text>
                  )}
                  {saldosResp && saldosResp.length > 0 && (
                    <Table striped withTableBorder>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Lote</Table.Th>
                          <Table.Th>Validade</Table.Th>
                          <Table.Th>Unidade</Table.Th>
                          <Table.Th>Endereço</Table.Th>
                          <Table.Th ta="right">Saldo Atual</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {saldosResp.map((saldo: any) => (
                          <Table.Tr key={saldo.id}>
                            <Table.Td fw={500}>{saldo.lote || '—'}</Table.Td>
                            <Table.Td>{saldo.validade ? new Date(saldo.validade).toLocaleDateString('pt-BR') : '—'}</Table.Td>
                            <Table.Td>{saldo.produto?.unidade || editData?.unidade || '—'}</Table.Td>
                            <Table.Td className="font-mono text-xs">{saldo.endereco?.enderecoCompleto || '—'}</Table.Td>
                            <Table.Td ta="right" fw={600}>{Number(saldo.quantidade)}</Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                      <Table.Tfoot>
                        <Table.Tr>
                          <Table.Td colSpan={4} fw={600}>Total</Table.Td>
                          <Table.Td ta="right" fw={700}>
                            {saldosResp.reduce((acc: number, s: any) => acc + Number(s.quantidade), 0)}
                          </Table.Td>
                        </Table.Tr>
                      </Table.Tfoot>
                    </Table>
                  )}
                </div>
              </ScrollArea>
            </Tabs.Panel>
          )}
        </Tabs>

        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={criar.isPending || atualizar.isPending}>Salvar</Button>
        </Group>
      </form>
    </Modal>
  )
}
