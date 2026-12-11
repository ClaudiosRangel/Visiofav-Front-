'use client'

import { Modal, TextInput, Button, Group, Select, Radio } from '@mantine/core'
import { SITUACOES_ENDERECO, ESTRATEGIAS_ENDERECO, TIPOS_ENDERECO } from '@/lib/enderecoDominios'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { notifications } from '@mantine/notifications'
import { useCriarEndereco } from '@/data/hooks/useEndereco'
import { useDepositos } from '@/data/hooks/useDeposito'
import { useCentrosDistribuicao } from '@/data/hooks/useCentroDistribuicao'

const schema = z.object({
  centroDistribuicaoId: z.string().min(1, 'CD é obrigatório'),
  depositoId: z.string().min(1, 'Depósito é obrigatório'),
  codigoDeposito: z.string().min(1), codigoZona: z.string().min(1),
  codigoRua: z.string().min(1, 'Rua é obrigatória'),
  codigoPredio: z.string().min(1, 'Prédio é obrigatório'),
  codigoNivel: z.string().min(1, 'Nível é obrigatório'),
  codigoApto: z.string().min(1, 'Apto é obrigatório'),
  tipo: z.string().min(1, 'Tipo é obrigatório'),
  areaArmazenagem: z.enum(['PULMAO', 'PICKING']),
  estrategia: z.enum(['FIXO', 'DINAMICO']),
  tipoEndereco: z.string().min(1),
})
type FormValues = z.infer<typeof schema>
const OPCOES_SITUACAO = [...SITUACOES_ENDERECO, { value: 'AVARIA', label: 'Avaria' }]
const PADRAO = { areaArmazenagem: 'PULMAO' as const, estrategia: 'DINAMICO' as const, tipoEndereco: 'INTEIRO' }

interface Props { opened: boolean; onClose: () => void; editData?: Record<string, any> | null }

export default function EnderecoModal({ opened, onClose, editData }: Props) {
  const criar = useCriarEndereco()
  const { data: cdsResp } = useCentrosDistribuicao({ limit: 100 })
  const { data: depsResp } = useDepositos({ limit: 100 })

  const cdOptions = (cdsResp?.data || []).map((c: any) => ({ value: c.id, label: c.nome || c.descricao || c.codigo || '—' }))
  const depOptions = (depsResp?.data || []).map((d: any) => ({ value: d.id, label: d.descricao || '—' }))

  const { control, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema) })

  useEffect(() => {
    if (editData) {
      reset({
        centroDistribuicaoId: editData.centroDistribuicaoId || '',
        depositoId: editData.depositoId || '',
        codigoDeposito: editData.codigoDeposito || '001',
        codigoZona: editData.codigoZona || '001',
        codigoRua: editData.codigoRua || '',
        codigoPredio: editData.codigoPredio || '',
        codigoNivel: editData.codigoNivel || '',
        codigoApto: editData.codigoApto || '',
        tipo: editData.tipo || 'ARMAZENAGEM',
        areaArmazenagem: editData.areaArmazenagem === 'PICKING' ? 'PICKING' : 'PULMAO',
        estrategia: editData.estrategia === 'FIXO' ? 'FIXO' : 'DINAMICO',
        tipoEndereco: editData.tipoEndereco || 'INTEIRO',
      })
    } else {
      reset({ centroDistribuicaoId: '', depositoId: '', codigoDeposito: '001', codigoZona: '001', codigoRua: '', codigoPredio: '', codigoNivel: '', codigoApto: '', tipo: 'ARMAZENAGEM', ...PADRAO })
    }
  }, [editData, reset, opened])

  async function onSubmit(data: FormValues) {
    try {
      await criar.mutateAsync(data)
      notifications.show({ title: 'Sucesso', message: 'Endereço criado', color: 'green' })
      onClose()
    } catch (err: any) {
      // Expor a mensagem real do backend (duplicidade, validação de formato,
      // FK inválida) em vez de um "Falha ao criar" genérico. Inclui os erros
      // de validação de formato quando presentes.
      const resp = err?.response?.data
      const msg = resp?.erros?.length
        ? `${resp.message}: ${resp.erros.join('; ')}`
        : resp?.message || 'Falha ao criar endereço'
      notifications.show({ title: 'Erro', message: msg, color: 'red' })
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title={editData ? 'Editar Endereço' : 'Novo Endereço'} size="lg">
      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="flex flex-col gap-4">
          <div className="flex gap-4 w-full">
            <Controller name="centroDistribuicaoId" control={control} render={({ field }) => (<Select label={<>CD <span style={{ color: 'red' }}>*</span></>} data={cdOptions} error={errors.centroDistribuicaoId?.message} className="w-6/12" searchable {...field} />)} />
            <Controller name="depositoId" control={control} render={({ field }) => (<Select label={<>Depósito <span style={{ color: 'red' }}>*</span></>} data={depOptions} error={errors.depositoId?.message} className="w-6/12" searchable {...field} />)} />
          </div>
          <div className="flex gap-4 w-full">
            <Controller name="codigoDeposito" control={control} render={({ field }) => (<TextInput label="Cód. Depósito" className="w-3/12" {...field} />)} />
            <Controller name="codigoZona" control={control} render={({ field }) => (<TextInput label="Cód. Zona" className="w-3/12" {...field} />)} />
            <Controller name="codigoRua" control={control} render={({ field }) => (<TextInput label={<>Rua <span style={{ color: 'red' }}>*</span></>} error={errors.codigoRua?.message} className="w-3/12" {...field} />)} />
            <Controller name="codigoPredio" control={control} render={({ field }) => (<TextInput label={<>Prédio <span style={{ color: 'red' }}>*</span></>} error={errors.codigoPredio?.message} className="w-3/12" {...field} />)} />
          </div>
          <div className="flex gap-4 w-full">
            <Controller name="codigoNivel" control={control} render={({ field }) => (<TextInput label={<>Nível <span style={{ color: 'red' }}>*</span></>} error={errors.codigoNivel?.message} className="w-3/12" {...field} />)} />
            <Controller name="codigoApto" control={control} render={({ field }) => (<TextInput label={<>Apto <span style={{ color: 'red' }}>*</span></>} error={errors.codigoApto?.message} className="w-3/12" {...field} />)} />
            <Controller name="tipo" control={control} render={({ field }) => (
              <Select label={<>Status do Endereço <span style={{ color: 'red' }}>*</span></>} data={OPCOES_SITUACAO}
                error={errors.tipo?.message} className="w-6/12" {...field} />
            )} />
          </div>
          <div className="flex gap-4 w-full items-end">
            <Controller name="areaArmazenagem" control={control} render={({ field }) => (
              <Radio.Group label="Tipo de Endereço" {...field} className="w-4/12">
                <Group mt="xs"><Radio value="PULMAO" label="Pulmão" /><Radio value="PICKING" label="Picking" /></Group>
              </Radio.Group>
            )} />
            <Controller name="estrategia" control={control} render={({ field }) => (
              <Radio.Group label="Estratégia do Endereço" {...field} className="w-4/12">
                <Group mt="xs">{ESTRATEGIAS_ENDERECO.map((o) => <Radio key={o.value} value={o.value} label={o.label} />)}</Group>
              </Radio.Group>
            )} />
            <Controller name="tipoEndereco" control={control} render={({ field }) => (
              <Select label="Fração da posição" data={TIPOS_ENDERECO} className="w-4/12" allowDeselect={false} {...field} />
            )} />
          </div>
        </div>
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={criar.isPending}>Salvar</Button>
        </Group>
      </form>
    </Modal>
  )
}
