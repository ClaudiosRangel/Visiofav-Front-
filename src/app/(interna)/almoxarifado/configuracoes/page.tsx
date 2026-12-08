'use client'

import { useCallback, useEffect, useState } from 'react'
import { Title, Text, Stack, Group, Button, Table, Badge, Paper, Modal, TextInput, Select, Switch, NumberInput, SegmentedControl, TagsInput, ActionIcon, Loader, Center, Divider, SimpleGrid, Alert } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus, IconPencil, IconInfoCircle } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { TIPOS_LOCAL, brl, msgErro } from '../_lib'

interface Local { id: string; codigo: string; nome: string; tipo: string; status: boolean; itens: number; valor: number }
interface Config {
  custoMetodo: 'MEDIO' | 'PEPS'
  aprovacao: { modo: 'NUNCA' | 'SEMPRE' | 'POR_REGRA'; valorMax: number; qtdMax: number }
  permiteSaldoNegativo: boolean
  exigeDestino: boolean
  perfisAprovadores: string[]
  custoPadraoFonte: 'ULTIMA_ENTRADA' | 'PRECO_BASE_PRODUTO'
}

export default function ConfiguracoesAlmoxarifado() {
  useEffect(() => { document.title = 'Almoxarifado - Configurações' }, [])
  const [locais, setLocais] = useState<Local[]>([])
  const [cfg, setCfg] = useState<Config | null>(null)
  const [modal, setModal] = useState<Partial<Local> | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [salvandoCfg, setSalvandoCfg] = useState(false)

  const carregar = useCallback(() => {
    api.get('/almoxarifado/locais').then(({ data }) => setLocais(data))
    api.get('/almoxarifado/config').then(({ data }) => setCfg(data))
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function salvarLocal() {
    if (!modal) return
    setSalvando(true)
    try {
      const corpo = { codigo: modal.codigo, nome: modal.nome, tipo: modal.tipo ?? 'INSUMOS', status: modal.status ?? true }
      if (modal.id) await api.put(`/almoxarifado/locais/${modal.id}`, corpo)
      else await api.post('/almoxarifado/locais', corpo)
      setModal(null); carregar()
    } catch (e) {
      notifications.show({ title: 'Erro', message: msgErro(e), color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  async function salvarCfg() {
    if (!cfg) return
    setSalvandoCfg(true)
    try {
      const { data } = await api.put('/almoxarifado/config', cfg)
      setCfg(data)
      notifications.show({ title: 'Regras salvas', message: 'Valem para os próximos lançamentos e requisições.', color: 'teal' })
    } catch (e) {
      notifications.show({ title: 'Não foi possível salvar', message: msgErro(e), color: 'red' })
    } finally {
      setSalvandoCfg(false)
    }
  }

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>Configurações do almoxarifado</Title>
        <Text size="sm" c="dimmed">Locais de estoque e regras de aprovação, custo e saída.</Text>
      </div>

      <Paper withBorder p="md" radius="lg">
        <Group justify="space-between" mb="sm">
          <Text fw={700}>Locais de estoque</Text>
          <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setModal({ tipo: 'INSUMOS', status: true })}>Novo local</Button>
        </Group>
        <Table verticalSpacing="xs">
          <Table.Thead><Table.Tr><Table.Th>Código</Table.Th><Table.Th>Nome</Table.Th><Table.Th>Tipo</Table.Th><Table.Th ta="right">Itens</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th>Status</Table.Th><Table.Th /></Table.Tr></Table.Thead>
          <Table.Tbody>
            {locais.map((l) => (
              <Table.Tr key={l.id}>
                <Table.Td fw={600}>{l.codigo}</Table.Td>
                <Table.Td>{l.nome}</Table.Td>
                <Table.Td><Badge variant="light" color="gray">{TIPOS_LOCAL.find((t) => t.value === l.tipo)?.label ?? l.tipo}</Badge></Table.Td>
                <Table.Td ta="right">{l.itens}</Table.Td>
                <Table.Td ta="right">{brl(l.valor)}</Table.Td>
                <Table.Td><Badge color={l.status ? 'green' : 'gray'} variant="light">{l.status ? 'Ativo' : 'Inativo'}</Badge></Table.Td>
                <Table.Td><ActionIcon variant="subtle" onClick={() => setModal(l)}><IconPencil size={16} /></ActionIcon></Table.Td>
              </Table.Tr>
            ))}
            {locais.length === 0 && <Table.Tr><Table.Td colSpan={7}><Text ta="center" c="dimmed" py="md">Nenhum local. Crie o primeiro (ex.: "Almoxarifado Insumos").</Text></Table.Td></Table.Tr>}
          </Table.Tbody>
        </Table>
      </Paper>

      {!cfg ? <Center py="lg"><Loader /></Center> : (
        <Paper withBorder p="md" radius="lg">
          <Text fw={700} mb="sm">Regras</Text>
          <Stack gap="md">
            <div>
              <Text size="sm" fw={600}>Aprovação de requisições</Text>
              <SegmentedControl mt={6} value={cfg.aprovacao.modo} onChange={(v) => setCfg({ ...cfg, aprovacao: { ...cfg.aprovacao, modo: v as Config['aprovacao']['modo'] } })}
                data={[{ value: 'NUNCA', label: 'Nunca exigir' }, { value: 'POR_REGRA', label: 'Por valor / quantidade' }, { value: 'SEMPRE', label: 'Sempre exigir' }]} />
              {cfg.aprovacao.modo === 'POR_REGRA' && (
                <SimpleGrid cols={{ base: 1, sm: 2 }} mt="sm" maw={560}>
                  <NumberInput label="Exigir aprovação acima de (R$)" description="0 desativa este critério" min={0} thousandSeparator="." decimalSeparator="," value={cfg.aprovacao.valorMax}
                    onChange={(v) => setCfg({ ...cfg, aprovacao: { ...cfg.aprovacao, valorMax: Number(v) || 0 } })} />
                  <NumberInput label="Ou quando um item passar de (quantidade)" description="0 desativa este critério" min={0} decimalSeparator="," value={cfg.aprovacao.qtdMax}
                    onChange={(v) => setCfg({ ...cfg, aprovacao: { ...cfg.aprovacao, qtdMax: Number(v) || 0 } })} />
                </SimpleGrid>
              )}
              <TagsInput mt="sm" maw={560} label="Perfis que podem aprovar" description="SUPER_ADMIN sempre pode. Quem solicitou não aprova a própria requisição (exceto ADMIN)."
                value={cfg.perfisAprovadores} onChange={(v) => setCfg({ ...cfg, perfisAprovadores: v.map((p) => p.toUpperCase()) })} />
            </div>

            <Divider />
            <div>
              <Text size="sm" fw={600}>Custo</Text>
              <Text size="xs" c="dimmed" mb={6}>O sistema guarda os dois métodos em todo movimento. Aqui você escolhe qual vira o valor "oficial" nos totais.</Text>
              <SegmentedControl value={cfg.custoMetodo} onChange={(v) => setCfg({ ...cfg, custoMetodo: v as Config['custoMetodo'] })} data={[{ value: 'MEDIO', label: 'Custo médio' }, { value: 'PEPS', label: 'PEPS (primeiro a entrar)' }]} />
              <Select mt="sm" maw={420} label="Custo quando a entrada vem sem valor" allowDeselect={false} value={cfg.custoPadraoFonte}
                onChange={(v) => setCfg({ ...cfg, custoPadraoFonte: (v as Config['custoPadraoFonte']) ?? 'ULTIMA_ENTRADA' })}
                data={[{ value: 'ULTIMA_ENTRADA', label: 'Usar o custo médio atual do item' }, { value: 'PRECO_BASE_PRODUTO', label: 'Usar o preço base do cadastro do produto' }]} />
              <Alert mt="xs" maw={560} variant="light" color="blue" icon={<IconInfoCircle size={16} />}>
                Ligação com a tabela de preços de matéria-prima do orçamento: fica para uma próxima etapa, depois de definirmos como casar produto e preço.
              </Alert>
            </div>

            <Divider />
            <div>
              <Text size="sm" fw={600} mb={6}>Saídas</Text>
              <Stack gap="xs">
                <Switch checked={cfg.exigeDestino} onChange={(e) => setCfg({ ...cfg, exigeDestino: e.currentTarget.checked })}
                  label="Exigir OP, centro ou setor em toda saída e requisição" description="Garante que todo material tenha destino registrado." />
                <Switch checked={cfg.permiteSaldoNegativo} onChange={(e) => setCfg({ ...cfg, permiteSaldoNegativo: e.currentTarget.checked })}
                  label="Permitir saldo negativo" description="Desligado: o sistema recusa saídas acima do disponível (recomendado)." />
              </Stack>
            </div>
            <Group><Button onClick={salvarCfg} loading={salvandoCfg}>Salvar regras</Button></Group>
          </Stack>
        </Paper>
      )}

      <Modal opened={!!modal} onClose={() => setModal(null)} title={modal?.id ? 'Editar local' : 'Novo local'} centered>
        <Stack>
          <TextInput label="Código" required maxLength={20} value={modal?.codigo ?? ''} onChange={(e) => setModal({ ...modal, codigo: e.currentTarget.value })} />
          <TextInput label="Nome" required maxLength={120} value={modal?.nome ?? ''} onChange={(e) => setModal({ ...modal, nome: e.currentTarget.value })} />
          <Select label="Tipo" allowDeselect={false} data={TIPOS_LOCAL} value={modal?.tipo ?? 'INSUMOS'} onChange={(v) => setModal({ ...modal, tipo: v ?? 'INSUMOS' })} />
          {(modal?.tipo === 'TERCEIROS_NOSSO' || modal?.tipo === 'NOSSO_EM_TERCEIROS') && (
            <Alert color="yellow" variant="light">Estes tipos ficam apenas cadastrados. As regras de estoque de terceiros ainda não foram implementadas.</Alert>
          )}
          <Switch label="Ativo" checked={modal?.status ?? true} onChange={(e) => setModal({ ...modal, status: e.currentTarget.checked })} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setModal(null)}>Cancelar</Button>
            <Button loading={salvando} disabled={!modal?.codigo?.trim() || !modal?.nome?.trim()} onClick={salvarLocal}>Salvar</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
