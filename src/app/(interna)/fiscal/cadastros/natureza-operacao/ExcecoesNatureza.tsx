'use client'

/**
 * Exceções do cenário fiscal de uma natureza: condições (produto, prefixo de NCM, UF de destino, perfil do
 * cliente) e o que muda (CST, alíquotas, cBenef…). Todas as condições preenchidas precisam casar; a mais
 * específica vence (produto > NCM mais longo > UF > perfil).
 */
import { useCallback, useEffect, useState } from 'react'
import { ActionIcon, Badge, Button, Group, Modal, NumberInput, Select, SimpleGrid, Stack, Switch, Table, Text, Textarea, TextInput, Tooltip } from '@mantine/core'
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'
import type { ExcecaoFiscalNatureza } from '@/data/hooks/fiscal/useCadastrosFiscais'

import BuscaRegistro from './BuscaRegistro'
import { CSOSN, CST_ICMS, CST_IPI_SAIDA, CST_PIS_COFINS, PERFIS, textoCondicoes, textoSobrescritas } from './cenario-fiscal'

const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']

type Form = Omit<ExcecaoFiscalNatureza, 'id'>
const VAZIA: Form = {
  descricao: '', prioridade: 0, ativo: true, produtoId: null, ncmPrefixo: '', ufDestino: null, perfil: null,
  cfop: '', icmsCst: null, icmsCsosn: null, icmsAliquota: '', icmsReducao: '', fcpAliquota: '', icmsStMva: '',
  icmsStAliqInterna: '', ipiCst: null, ipiAliquota: '', ipiEnquadramento: '', pisCst: null, pisAliquota: '',
  cofinsCst: null, cofinsAliquota: '', cBenef: '', cstIbsCbs: '', cClassTrib: '', mensagemNfe: '',
}
const NUMS: (keyof Form)[] = ['icmsAliquota', 'icmsReducao', 'fcpAliquota', 'icmsStMva', 'icmsStAliqInterna', 'ipiAliquota', 'pisAliquota', 'cofinsAliquota']

function corpo(f: Form) {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(f)) {
    if (NUMS.includes(k as keyof Form)) out[k] = v === '' || v == null ? null : Number(v)
    else if (typeof v === 'string') out[k] = v.trim() === '' ? null : v.trim()
    else out[k] = v
  }
  return out
}

export default function ExcecoesNatureza({ naturezaId }: { naturezaId: string }) {
  const [lista, setLista] = useState<ExcecaoFiscalNatureza[]>([])
  const [carregando, setCarregando] = useState(false)
  const [editando, setEditando] = useState<{ id: string | null; form: Form; produtoNome: string | null } | null>(null)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(() => {
    setCarregando(true)
    api
      .get(`/fiscal/cadastros/natureza-operacao/${naturezaId}/excecoes`)
      .then(({ data }) => setLista(Array.isArray(data) ? data : []))
      .catch(() => setLista([]))
      .finally(() => setCarregando(false))
  }, [naturezaId])
  useEffect(() => { carregar() }, [carregar])

  const salvar = async () => {
    if (!editando) return
    const f = editando.form
    if (!f.produtoId && !String(f.ncmPrefixo ?? '').trim() && !f.ufDestino && !f.perfil) {
      notifications.show({ title: 'Atenção', message: 'Informe ao menos uma condição.', color: 'yellow' })
      return
    }
    setSalvando(true)
    try {
      const url = `/fiscal/cadastros/natureza-operacao/${naturezaId}/excecoes`
      if (editando.id) await api.put(`${url}/${editando.id}`, corpo(f))
      else await api.post(url, corpo(f))
      setEditando(null)
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar a exceção', color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  const excluir = async (e: ExcecaoFiscalNatureza) => {
    if (!confirm('Excluir esta exceção?')) return
    try {
      await api.delete(`/fiscal/cadastros/natureza-operacao/${naturezaId}/excecoes/${e.id}`)
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao excluir', color: 'red' })
    }
  }

  const set = (p: Partial<Form>) => setEditando((x) => (x ? { ...x, form: { ...x.form, ...p } } : x))
  const f = editando?.form

  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">Todas as condições preenchidas precisam casar. A mais específica vence: produto, NCM mais longo, UF e perfil.</Text>
        <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setEditando({ id: null, form: { ...VAZIA }, produtoNome: null })}>
          Nova exceção
        </Button>
      </Group>
      <Table withTableBorder striped verticalSpacing={4}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Descrição</Table.Th>
            <Table.Th>Quando</Table.Th>
            <Table.Th>Muda</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {lista.length === 0 ? (
            <Table.Tr><Table.Td colSpan={4}><Text size="sm" c="dimmed">{carregando ? 'Carregando…' : 'Sem exceções.'}</Text></Table.Td></Table.Tr>
          ) : (
            lista.map((e) => (
              <Table.Tr key={e.id}>
                <Table.Td>
                  <Group gap={6}>
                    <Text size="sm">{e.descricao || '—'}</Text>
                    {!e.ativo && <Badge size="xs" color="gray">inativa</Badge>}
                  </Group>
                </Table.Td>
                <Table.Td><Text size="sm">{textoCondicoes(e)}</Text></Table.Td>
                <Table.Td><Text size="sm">{textoSobrescritas(e)}</Text></Table.Td>
                <Table.Td>
                  <Group gap={4} wrap="nowrap">
                    <Tooltip label="Editar">
                      <ActionIcon variant="light" onClick={() => setEditando({ id: e.id, form: { ...VAZIA, ...e }, produtoNome: e.produtoId ? 'Produto selecionado' : null })}>
                        <IconEdit size={14} />
                      </ActionIcon>
                    </Tooltip>
                    <Tooltip label="Excluir">
                      <ActionIcon variant="light" color="red" onClick={() => excluir(e)}><IconTrash size={14} /></ActionIcon>
                    </Tooltip>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))
          )}
        </Table.Tbody>
      </Table>

      {editando && f && (
        <Modal opened onClose={() => setEditando(null)} size="xl" centered title={editando.id ? 'Editar exceção' : 'Nova exceção'}>
          <Stack gap="sm">
            <Group grow align="flex-end">
              <TextInput label="Descrição" value={f.descricao ?? ''} onChange={(e) => set({ descricao: e.currentTarget.value })} maxLength={120} />
              <Switch label="Ativa" checked={f.ativo} onChange={(e) => set({ ativo: e.currentTarget.checked })} />
            </Group>
            <Text fw={600} size="sm">Quando (condições)</Text>
            <SimpleGrid cols={{ base: 1, md: 4 }} spacing="xs">
              <BuscaRegistro endpoint="/produtos" label="Produto" value={f.produtoId} rotuloAtual={editando.produtoNome}
                onChange={(id, nome) => setEditando((x) => (x ? { ...x, produtoNome: nome, form: { ...x.form, produtoId: id } } : x))} />
              <TextInput label="NCM (início)" placeholder="4819 ou 48192000" value={f.ncmPrefixo ?? ''} maxLength={8}
                onChange={(e) => set({ ncmPrefixo: e.currentTarget.value.replace(/\D/g, '') })} />
              <Select label="UF de destino" data={UFS} value={f.ufDestino} onChange={(v) => set({ ufDestino: v })} clearable searchable />
              <Select label="Perfil do cliente" data={PERFIS} value={f.perfil} onChange={(v) => set({ perfil: v })} clearable />
            </SimpleGrid>
            <Text fw={600} size="sm">Muda (vazio = mantém a natureza)</Text>
            <SimpleGrid cols={{ base: 2, md: 4 }} spacing="xs">
              <TextInput label="CFOP" value={f.cfop ?? ''} maxLength={4} onChange={(e) => set({ cfop: e.currentTarget.value.replace(/\D/g, '') })} />
              <Select label="CST ICMS" data={CST_ICMS} value={f.icmsCst} onChange={(v) => set({ icmsCst: v })} clearable />
              <Select label="CSOSN" data={CSOSN} value={f.icmsCsosn} onChange={(v) => set({ icmsCsosn: v })} clearable />
              <NumberInput label="ICMS %" value={f.icmsAliquota ?? ''} onChange={(v) => set({ icmsAliquota: v })} min={0} max={100} decimalSeparator="," />
              <NumberInput label="Redução da base %" value={f.icmsReducao ?? ''} onChange={(v) => set({ icmsReducao: v })} min={0} max={100} decimalSeparator="," />
              <NumberInput label="FCP %" value={f.fcpAliquota ?? ''} onChange={(v) => set({ fcpAliquota: v })} min={0} max={100} decimalSeparator="," />
              <NumberInput label="MVA ST %" value={f.icmsStMva ?? ''} onChange={(v) => set({ icmsStMva: v })} min={0} decimalSeparator="," />
              <NumberInput label="ICMS ST interno %" value={f.icmsStAliqInterna ?? ''} onChange={(v) => set({ icmsStAliqInterna: v })} min={0} max={100} decimalSeparator="," />
              <Select label="CST IPI" data={CST_IPI_SAIDA} value={f.ipiCst} onChange={(v) => set({ ipiCst: v })} clearable />
              <NumberInput label="IPI %" value={f.ipiAliquota ?? ''} onChange={(v) => set({ ipiAliquota: v })} min={0} max={100} decimalSeparator="," />
              <TextInput label="Enquadramento IPI" value={f.ipiEnquadramento ?? ''} maxLength={3} onChange={(e) => set({ ipiEnquadramento: e.currentTarget.value.replace(/\D/g, '') })} />
              <TextInput label="cBenef" value={f.cBenef ?? ''} maxLength={10} onChange={(e) => set({ cBenef: e.currentTarget.value.toUpperCase() })} />
              <Select label="CST PIS" data={CST_PIS_COFINS} value={f.pisCst} onChange={(v) => set({ pisCst: v })} clearable />
              <NumberInput label="PIS %" value={f.pisAliquota ?? ''} onChange={(v) => set({ pisAliquota: v })} min={0} max={100} decimalSeparator="," decimalScale={4} />
              <Select label="CST COFINS" data={CST_PIS_COFINS} value={f.cofinsCst} onChange={(v) => set({ cofinsCst: v })} clearable />
              <NumberInput label="COFINS %" value={f.cofinsAliquota ?? ''} onChange={(v) => set({ cofinsAliquota: v })} min={0} max={100} decimalSeparator="," decimalScale={4} />
              <TextInput label="CST IBS/CBS" placeholder="410 = imunidade" value={f.cstIbsCbs ?? ''} maxLength={3} onChange={(e) => set({ cstIbsCbs: e.currentTarget.value.replace(/\D/g, '') })} />
              <TextInput label="cClassTrib" placeholder="410004 = exportação" value={f.cClassTrib ?? ''} maxLength={6} onChange={(e) => set({ cClassTrib: e.currentTarget.value.replace(/\D/g, '') })} />
            </SimpleGrid>
            <Textarea
              label="Mensagem na NF-e (informações complementares)"
              description="Impressa na nota quando esta exceção é aplicada. Ex.: Saída com suspensão do IPI conforme Art. 29 da Lei 10.637/2002."
              value={f.mensagemNfe ?? ''}
              onChange={(e) => set({ mensagemNfe: e.currentTarget.value })}
              autosize
              minRows={2}
              maxLength={2000}
            />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setEditando(null)}>Cancelar</Button>
              <Button onClick={salvar} loading={salvando}>Salvar exceção</Button>
            </Group>
          </Stack>
        </Modal>
      )}
    </Stack>
  )
}
