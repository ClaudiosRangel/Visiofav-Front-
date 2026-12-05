'use client'

import { useState, useEffect } from 'react'
import {
  Button,
  Group,
  Modal,
  TextInput,
  Select,
  Switch,
  ActionIcon,
  Tooltip,
  SimpleGrid,  Textarea,
}  from '@mantine/core'
import { IconEdit, IconTrash, IconPlus } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { ListagemFiscal, type ColumnDef } from '@/components/fiscal/ListagemFiscal'
import { naturezaOperacaoCrud, type NaturezaOperacao } from '@/data/hooks/fiscal/useCadastrosFiscais'
import { useCfopOptions } from '@/data/hooks/fiscal/useCfopOptions'
import { Alert, Badge, Checkbox, NumberInput, Stack, Tabs, Text } from '@mantine/core'
import {
  CSOSN, CST_ICMS, CST_IPI_SAIDA, CST_PIS_COFINS, FINALIDADES, corpoCenario, formDaNatureza, pendenciasCenario, type FormCenario,
} from './cenario-fiscal'
import ExcecoesNatureza from './ExcecoesNatureza'
import SimularNatureza from './SimularNatureza'
import ConfiguracaoNaturezas from './ConfiguracaoNaturezas'
import DifalIbpt from './DifalIbpt'

// Valores alinhados a TIPOS_OPERACAO em
// src/modules/fiscal/cadastros/natureza-operacao.service.ts (backend) — o
// backend rejeita qualquer valor fora dessa lista com "Dados inválidos".
const TIPO_OPERACAO_OPTIONS = [
  { value: 'VENDA', label: 'Venda' },
  { value: 'DEVOLUCAO', label: 'Devolução' },
  { value: 'TRANSFERENCIA', label: 'Transferência' },
  { value: 'REMESSA', label: 'Remessa' },
  { value: 'BONIFICACAO', label: 'Bonificação' },
  { value: 'CONSIGNACAO', label: 'Consignação' },
  { value: 'INDUSTRIALIZACAO', label: 'Industrialização' },
  { value: 'IMPORTACAO', label: 'Importação' },
  { value: 'EXPORTACAO', label: 'Exportação' },
  { value: 'AMOSTRA_GRATIS', label: 'Amostra Grátis' },
  { value: 'DEMONSTRACAO', label: 'Demonstração' },
  { value: 'CONSERTO', label: 'Conserto' },
  { value: 'OUTRAS', label: 'Outras' },
]

export default function NaturezaOperacaoPage() {
  useModuloGuard('FISCAL')
  useEffect(() => { document.title = 'Vizor - Fiscal - Natureza de Operação' }, [])

  const [modalOpen, setModalOpen] = useState(false)
  const [editando, setEditando] = useState<NaturezaOperacao | null>(null)

  // Form state
  const [descricao, setDescricao] = useState('')
  const [cfopEntrada, setCfopEntrada] = useState('')
  const [cfopSaida, setCfopSaida] = useState('')
  const [tipoOperacao, setTipoOperacao] = useState<string | null>(null)
  const [ativo, setAtivo] = useState(true)
  const [cenario, setCenario] = useState<FormCenario>(formDaNatureza(null))
  const setC = (p: Partial<FormCenario>) => setCenario((c) => ({ ...c, ...p }))

  const criar = naturezaOperacaoCrud.useCriar()
  const atualizar = naturezaOperacaoCrud.useAtualizar()
  const excluir = naturezaOperacaoCrud.useExcluir()

  const { options: cfopEntradaOptions, isLoading: cfopEntradaLoading } = useCfopOptions('ENTRADA')
  const { options: cfopSaidaOptions, isLoading: cfopSaidaLoading } = useCfopOptions('SAIDA')

  function resetForm() {
    setDescricao('')
    setCfopEntrada('')
    setCfopSaida('')
    setTipoOperacao(null)
    setAtivo(true)
    setCenario(formDaNatureza(null))
  }

  function abrirNovo() {
    setEditando(null)
    resetForm()
    setModalOpen(true)
  }

  function abrirEditar(item: NaturezaOperacao) {
    setEditando(item)
    setDescricao(item.descricao || '')
    setCfopEntrada(item.cfopEntrada || '')
    setCfopSaida(item.cfopSaida || '')
    setTipoOperacao(item.tipoOperacao || null)
    setAtivo(item.ativo ?? true)
    setCenario(formDaNatureza(item))
    setModalOpen(true)
  }

  function fecharModal() {
    setModalOpen(false)
    setEditando(null)
  }

  function handleSalvar() {
    const payload: any = {
      descricao,
      cfopEntrada: cfopEntrada || null,
      cfopSaida: cfopSaida || null,
      tipoOperacao: tipoOperacao || '',
      ativo,
      ...corpoCenario(cenario),
    }

    if (editando) {
      atualizar.mutate(
        { id: editando.id, ...payload },
        {
          onSuccess: () => {
            notifications.show({ title: 'Sucesso', message: 'Natureza de Operação atualizada', color: 'green' })
            fecharModal()
          },
          onError: (err: any) => {
            notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao atualizar Natureza de Operação', color: 'red' })
          },
        },
      )
    } else {
      criar.mutate(payload, {
        onSuccess: () => {
          notifications.show({ title: 'Sucesso', message: 'Natureza de Operação criada', color: 'green' })
          fecharModal()
        },
        onError: (err: any) => {
          notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao criar Natureza de Operação', color: 'red' })
        },
      })
    }
  }

  function handleExcluir(item: NaturezaOperacao) {
    if (!confirm(`Excluir Natureza de Operação "${item.descricao}"?`)) return
    excluir.mutate(item.id, {
      onSuccess: () => {
        notifications.show({ title: 'Sucesso', message: 'Natureza de Operação excluída', color: 'green' })
      },
      onError: (err: any) => {
        notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao excluir Natureza de Operação', color: 'red' })
      },
    })
  }

  const columns: ColumnDef<NaturezaOperacao>[] = [
    { key: 'id', label: 'Código', render: (value: string) => value?.slice(0, 8) || '—' },
    { key: 'descricao', label: 'Descrição' },
    {
      key: 'cfopEntrada',
      label: 'CFOP padrão',
      render: (_value: string | null, item: NaturezaOperacao) => {
        const parts: string[] = []
        if (item.cfopEntrada) parts.push(`E: ${item.cfopEntrada}`)
        if (item.cfopSaida) parts.push(`S: ${item.cfopSaida}`)
        return parts.length > 0 ? parts.join(' / ') : '—'
      },
    },
    {
      key: 'tipoOperacao',
      label: 'Tipo',
      render: (value: string) => {
        const map = new Map(TIPO_OPERACAO_OPTIONS.map((o) => [o.value, o.label]))
        return map.get(value) || value || '—'
      },
    },
    {
      key: 'usaCenarioFiscal',
      label: 'Cálculo dos impostos',
      render: (value: boolean | undefined) =>
        value ? <Badge size="sm" color="green" variant="light">Por esta natureza</Badge> : <Badge size="sm" color="gray" variant="light">Regras por NCM</Badge>,
    },
  ]

  const isFormValid = descricao.trim().length > 0 && tipoOperacao !== null && pendenciasCenario(cenario).length === 0

  return (
    <div>
      <Group justify="flex-end" mb="sm">
        <Button leftSection={<IconPlus size={16} />} onClick={abrirNovo}>
          Nova Natureza de Operação
        </Button>
      </Group>
      <ConfiguracaoNaturezas />
      <DifalIbpt />

      <ListagemFiscal<NaturezaOperacao>
        queryKey={['fiscal-natureza-operacao']}
        endpoint="/fiscal/cadastros/natureza-operacao"
        columns={columns}
        title="Cadastro de Natureza de Operação"
        breadcrumb="Início / Fiscal / Cadastros / Natureza de Operação"
        actions={(item) => (
          <Group gap={4}>
            <Tooltip label="Editar">
              <ActionIcon variant="light" color="blue" onClick={() => abrirEditar(item)}>
                <IconEdit size={16} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Excluir">
              <ActionIcon variant="light" color="red" onClick={() => handleExcluir(item)}>
                <IconTrash size={16} />
              </ActionIcon>
            </Tooltip>
          </Group>
        )}
      />

      {/* Modal Criar/Editar Natureza de Operação */}
      <Modal
        opened={modalOpen}
        onClose={fecharModal}
        title={editando ? 'Editar Natureza de Operação' : 'Nova Natureza de Operação'}
        size="xl"
        centered
      >
        <Tabs defaultValue="geral" keepMounted={false}>
          <Tabs.List mb="sm">
            <Tabs.Tab value="geral">Geral</Tabs.Tab>
            <Tabs.Tab value="tributacao" rightSection={cenario.usaCenarioFiscal ? <Badge size="xs" color="green">ligado</Badge> : null}>
              Tributação
            </Tabs.Tab>
            <Tabs.Tab value="excecoes" disabled={!editando}>Exceções</Tabs.Tab>
            <Tabs.Tab value="simular" disabled={!editando}>Simular</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="tributacao">
            <Stack gap="sm">
              <Switch
                label="Usar esta natureza para calcular os impostos da NF-e (motor por operação)"
                description="Desligado: a NF-e segue as regras tributárias por NCM. Ligado: CFOP e CSTs saem daqui, IPI e CEST do produto e a alíquota de ICMS pela UF e pelo cliente."
                checked={cenario.usaCenarioFiscal}
                onChange={(e) => setC({ usaCenarioFiscal: e.currentTarget.checked })}
              />
              {pendenciasCenario(cenario).length > 0 && (
                <Alert color="yellow" variant="light">{pendenciasCenario(cenario).join(' ')}</Alert>
              )}
              <SimpleGrid cols={{ base: 2, md: 4 }} spacing="xs">
                <Select label="Finalidade" data={FINALIDADES} value={cenario.finalidade} onChange={(v) => setC({ finalidade: v ?? '1' })} />
                <TextInput label="CFOP interno" value={cenario.cfopInterno} maxLength={4} onChange={(e) => setC({ cfopInterno: e.currentTarget.value.replace(/\D/g, '') })} />
                <TextInput label="CFOP interestadual" value={cenario.cfopInterestadual} maxLength={4} onChange={(e) => setC({ cfopInterestadual: e.currentTarget.value.replace(/\D/g, '') })} />
                <TextInput label="CFOP exterior" value={cenario.cfopExterior} maxLength={4} onChange={(e) => setC({ cfopExterior: e.currentTarget.value.replace(/\D/g, '') })} />
              </SimpleGrid>
              <Text fw={600} size="sm">ICMS</Text>
              <SimpleGrid cols={{ base: 2, md: 5 }} spacing="xs">
                <Select label="CST" data={CST_ICMS} value={cenario.icmsCst} onChange={(v) => setC({ icmsCst: v })} clearable />
                <Select label="CSOSN (Simples)" data={CSOSN} value={cenario.icmsCsosn} onChange={(v) => setC({ icmsCsosn: v })} clearable />
                <NumberInput label="Alíquota interna %" description="Interestadual é automática" value={cenario.icmsAliquotaInterna} onChange={(v) => setC({ icmsAliquotaInterna: v })} min={0} max={100} decimalSeparator="," />
                <NumberInput label="FCP interno %" value={cenario.fcpAliquota} onChange={(v) => setC({ fcpAliquota: v })} min={0} max={100} decimalSeparator="," />
                <NumberInput label="Redução da base %" value={cenario.icmsReducao} onChange={(v) => setC({ icmsReducao: v })} min={0} max={100} decimalSeparator="," />
              </SimpleGrid>
              <Text fw={600} size="sm">IPI, PIS e COFINS</Text>
              <SimpleGrid cols={{ base: 2, md: 4 }} spacing="xs">
                <Select label="CST IPI" description="Alíquota vem do produto" data={CST_IPI_SAIDA} value={cenario.ipiCst} onChange={(v) => setC({ ipiCst: v })} clearable />
                <TextInput label="Enquadramento IPI" value={cenario.ipiEnquadramento} maxLength={3} onChange={(e) => setC({ ipiEnquadramento: e.currentTarget.value.replace(/\D/g, '') })} />
                <Select label="CST PIS" data={CST_PIS_COFINS} value={cenario.pisCst} onChange={(v) => setC({ pisCst: v })} clearable />
                <NumberInput label="PIS %" value={cenario.pisAliquota} onChange={(v) => setC({ pisAliquota: v })} min={0} max={100} decimalSeparator="," decimalScale={4} />
                <Select label="CST COFINS" data={CST_PIS_COFINS} value={cenario.cofinsCst} onChange={(v) => setC({ cofinsCst: v })} clearable />
                <NumberInput label="COFINS %" value={cenario.cofinsAliquota} onChange={(v) => setC({ cofinsAliquota: v })} min={0} max={100} decimalSeparator="," decimalScale={4} />
                <TextInput label="cBenef" description="Vazio = pelo CST (Reforma)" value={cenario.cBenef} maxLength={10} onChange={(e) => setC({ cBenef: e.currentTarget.value.toUpperCase() })} />
              </SimpleGrid>
              <Text fw={600} size="sm">Reforma tributária (IBS/CBS)</Text>
              <SimpleGrid cols={{ base: 2, md: 4 }} spacing="xs">
                <TextInput label="CST IBS/CBS" description="Vazio = do produto ou da configuração" value={cenario.cstIbsCbs} maxLength={3}
                  onChange={(e) => setC({ cstIbsCbs: e.currentTarget.value.replace(/\D/g, '') })} />
                <TextInput label="cClassTrib" description="Ex.: 000001 tributação integral" value={cenario.cClassTrib} maxLength={6}
                  onChange={(e) => setC({ cClassTrib: e.currentTarget.value.replace(/\D/g, '') })} />
              </SimpleGrid>
              <Textarea
                label="Mensagem na NF-e (informações complementares)"
                description="Texto legal impresso em toda nota desta natureza (ex.: suspensão/isenção do IPI ou do ICMS). A nota também traz o local de cobrança, o valor aproximado dos impostos e a observação do pedido."
                value={cenario.mensagemNfe}
                onChange={(e) => setC({ mensagemNfe: e.currentTarget.value })}
                autosize
                minRows={2}
                maxLength={2000}
              />
              <Group gap="lg">
                <Checkbox label="Devolução" checked={cenario.devolucao} onChange={(e) => setC({ devolucao: e.currentTarget.checked })} />
                <Checkbox label="Exportação" checked={cenario.exportacao} onChange={(e) => setC({ exportacao: e.currentTarget.checked })} />
                <Checkbox label="Exige nota referenciada" checked={cenario.referenciaNota} onChange={(e) => setC({ referenciaNota: e.currentTarget.checked })} />
                <Checkbox label="Movimenta estoque" checked={cenario.movimentaEstoque} onChange={(e) => setC({ movimentaEstoque: e.currentTarget.checked })} />
                <Checkbox label="Gera financeiro" checked={cenario.geraFinanceiro} onChange={(e) => setC({ geraFinanceiro: e.currentTarget.checked })} />
              </Group>
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="excecoes">
            {editando && <ExcecoesNatureza naturezaId={editando.id} />}
          </Tabs.Panel>

          <Tabs.Panel value="simular">
            {editando && <SimularNatureza naturezaId={editando.id} />}
          </Tabs.Panel>

          <Tabs.Panel value="geral">
        <SimpleGrid cols={1} spacing="sm" mb="sm">
          <TextInput
            label="Descrição *"
            placeholder="Ex: Venda de mercadoria"
            value={descricao}
            onChange={(e) => setDescricao(e.currentTarget.value)}
          />
          <Select
            label="Tipo de Operação *"
            placeholder="Selecione o tipo"
            data={TIPO_OPERACAO_OPTIONS}
            value={tipoOperacao}
            onChange={setTipoOperacao}
          />
          <Select
            label="CFOP Entrada"
            placeholder="Selecione o CFOP de entrada (opcional)"
            data={cfopEntradaOptions}
            value={cfopEntrada || null}
            onChange={(v) => setCfopEntrada(v || '')}
            searchable
            clearable
            disabled={cfopEntradaLoading}
            nothingFoundMessage="Nenhum CFOP de entrada encontrado"
          />
          <Select
            label="CFOP Saída"
            placeholder="Selecione o CFOP de saída (opcional)"
            data={cfopSaidaOptions}
            value={cfopSaida || null}
            onChange={(v) => setCfopSaida(v || '')}
            searchable
            clearable
            disabled={cfopSaidaLoading}
            nothingFoundMessage="Nenhum CFOP de saída encontrado"
          />
          <Switch
            label="Ativo"
            checked={ativo}
            onChange={(e) => setAtivo(e.currentTarget.checked)}
          />
        </SimpleGrid>
          </Tabs.Panel>
        </Tabs>

        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={fecharModal}>Cancelar</Button>
          <Button
            onClick={handleSalvar}
            loading={criar.isPending || atualizar.isPending}
            disabled={!isFormValid}
          >
            {editando ? 'Salvar' : 'Criar'}
          </Button>
        </Group>
      </Modal>
    </div>
  )
}
