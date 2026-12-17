'use client'

/** MDF-e — cadastro de veículos (tração e reboque) e motoristas usados nos manifestos. */
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Button, Card, Checkbox, Group, Modal, NumberInput, Select, SimpleGrid, Stack, Table, Tabs, Text, TextInput, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus, IconSteeringWheel, IconTruck } from '@tabler/icons-react'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { api } from '@/lib/api'

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']
const RODADO = [['01', 'Truck'], ['02', 'Toco'], ['03', 'Cavalo mecânico'], ['04', 'VAN'], ['05', 'Utilitário'], ['06', 'Outros']].map(([value, label]) => ({ value, label }))
const CARROCERIA = [['00', 'Não aplicável'], ['01', 'Aberta'], ['02', 'Fechada/Baú'], ['03', 'Granelera'], ['04', 'Porta container'], ['05', 'Sider']].map(([value, label]) => ({ value, label }))
const erroMsg = (e: any) => e?.response?.data?.message ?? e?.message ?? 'Erro'

const veiculoVazio = { placa: '', descricao: '', renavam: '', tara: 0, capacidadeKg: 0, capacidadeM3: 0, tipoRodado: '02', tipoCarroceria: '02', uf: 'RJ', reboque: false, proprio: true, propCpfCnpj: '', propNome: '', propRntrc: '', propUf: '', propTipo: 2, status: true }
const motoristaVazio = { nome: '', cpf: '', cnh: '', validadeCnh: '', telefone: '', status: true }

export default function CadastrosMdfePage() {
  useModuloGuard('FISCAL')
  useEffect(() => { document.title = 'Vizor - Fiscal - MDF-e - Cadastros' }, [])
  const qc = useQueryClient()
  const veiculos = useQuery<any[]>({ queryKey: ['mdfe', 'veiculos'], queryFn: async () => (await api.get('/fiscal/mdfe/veiculos')).data })
  const motoristas = useQuery<any[]>({ queryKey: ['mdfe', 'motoristas'], queryFn: async () => (await api.get('/fiscal/mdfe/motoristas')).data })
  const [veiculo, setVeiculo] = useState<any | null>(null)
  const [motorista, setMotorista] = useState<any | null>(null)
  const [salvando, setSalvando] = useState(false)

  const salvar = async (rota: 'veiculos' | 'motoristas', item: any) => {
    setSalvando(true)
    try {
      const { id, empresaId, criadoEm, ...corpo } = item
      const limpo = Object.fromEntries(Object.entries(corpo).map(([k, v]) => [k, v === '' ? null : v]))
      if (id) await api.put(`/fiscal/mdfe/${rota}/${id}`, limpo)
      else await api.post(`/fiscal/mdfe/${rota}`, limpo)
      notifications.show({ color: 'green', message: 'Salvo' })
      qc.invalidateQueries({ queryKey: ['mdfe', rota] })
      rota === 'veiculos' ? setVeiculo(null) : setMotorista(null)
    } catch (e) {
      notifications.show({ color: 'red', message: erroMsg(e) })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Stack>
      <div>
        <Text size="sm" c="dimmed">Início / Fiscal / MDF-e / Cadastros</Text>
        <Title order={3}>Veículos e motoristas do MDF-e</Title>
      </div>
      <Tabs defaultValue="veiculos">
        <Tabs.List>
          <Tabs.Tab value="veiculos" leftSection={<IconTruck size={16} />}>Veículos</Tabs.Tab>
          <Tabs.Tab value="motoristas" leftSection={<IconSteeringWheel size={16} />}>Motoristas</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="veiculos" pt="md">
          <Card withBorder>
            <Group justify="flex-end" mb="sm">
              <Button leftSection={<IconPlus size={16} />} onClick={() => setVeiculo({ ...veiculoVazio })}>Novo veículo</Button>
            </Group>
            <Table striped highlightOnHover>
              <Table.Thead><Table.Tr><Table.Th>Placa</Table.Th><Table.Th>Descrição</Table.Th><Table.Th>Tipo</Table.Th><Table.Th ta="right">Tara (kg)</Table.Th><Table.Th>UF</Table.Th><Table.Th>Propriedade</Table.Th><Table.Th /></Table.Tr></Table.Thead>
              <Table.Tbody>
                {(veiculos.data ?? []).map((v) => (
                  <Table.Tr key={v.id} style={{ cursor: 'pointer', opacity: v.status ? 1 : 0.5 }} onClick={() => setVeiculo({ ...veiculoVazio, ...v })}>
                    <Table.Td>{v.placa}</Table.Td>
                    <Table.Td>{v.descricao}</Table.Td>
                    <Table.Td>{v.reboque ? 'Reboque' : RODADO.find((r) => r.value === v.tipoRodado)?.label}</Table.Td>
                    <Table.Td ta="right">{v.tara}</Table.Td>
                    <Table.Td>{v.uf}</Table.Td>
                    <Table.Td>{v.proprio ? 'Próprio' : `Terceiro (${v.propNome ?? ''})`}</Table.Td>
                    <Table.Td>{!v.status && <Badge color="gray">inativo</Badge>}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Card>
        </Tabs.Panel>
        <Tabs.Panel value="motoristas" pt="md">
          <Card withBorder>
            <Group justify="flex-end" mb="sm">
              <Button leftSection={<IconPlus size={16} />} onClick={() => setMotorista({ ...motoristaVazio })}>Novo motorista</Button>
            </Group>
            <Table striped highlightOnHover>
              <Table.Thead><Table.Tr><Table.Th>Nome</Table.Th><Table.Th>CPF</Table.Th><Table.Th>CNH</Table.Th><Table.Th>Validade CNH</Table.Th><Table.Th /></Table.Tr></Table.Thead>
              <Table.Tbody>
                {(motoristas.data ?? []).map((m) => {
                  const vencida = m.validadeCnh && new Date(m.validadeCnh) < new Date()
                  return (
                    <Table.Tr key={m.id} style={{ cursor: 'pointer', opacity: m.status ? 1 : 0.5 }} onClick={() => setMotorista({ ...motoristaVazio, ...m, validadeCnh: m.validadeCnh ? String(m.validadeCnh).slice(0, 10) : '' })}>
                      <Table.Td>{m.nome}</Table.Td>
                      <Table.Td>{m.cpf}</Table.Td>
                      <Table.Td>{m.cnh}</Table.Td>
                      <Table.Td>{m.validadeCnh ? new Date(m.validadeCnh).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—'}{vencida && <Badge ml={6} color="red" size="xs">vencida</Badge>}</Table.Td>
                      <Table.Td>{!m.status && <Badge color="gray">inativo</Badge>}</Table.Td>
                    </Table.Tr>
                  )
                })}
              </Table.Tbody>
            </Table>
          </Card>
        </Tabs.Panel>
      </Tabs>

      <Modal opened={!!veiculo} onClose={() => setVeiculo(null)} title={veiculo?.id ? `Veículo ${veiculo.placa}` : 'Novo veículo'} size="lg">
        {veiculo && (
          <Stack>
            <SimpleGrid cols={3}>
              <TextInput label="Placa" required value={veiculo.placa} onChange={(e) => setVeiculo({ ...veiculo, placa: e.currentTarget.value.toUpperCase() })} />
              <TextInput label="RENAVAM" value={veiculo.renavam ?? ''} onChange={(e) => setVeiculo({ ...veiculo, renavam: e.currentTarget.value.replace(/\D/g, '') })} />
              <Select label="UF de licenciamento" data={UFS} value={veiculo.uf} onChange={(v) => setVeiculo({ ...veiculo, uf: v ?? 'RJ' })} />
            </SimpleGrid>
            <TextInput label="Descrição" placeholder="Ex.: Ford Cargo toco" value={veiculo.descricao ?? ''} onChange={(e) => setVeiculo({ ...veiculo, descricao: e.currentTarget.value })} />
            <SimpleGrid cols={3}>
              <NumberInput label="Tara (kg)" required value={veiculo.tara} onChange={(v) => setVeiculo({ ...veiculo, tara: Number(v) || 0 })} min={0} />
              <NumberInput label="Capacidade (kg)" value={veiculo.capacidadeKg ?? 0} onChange={(v) => setVeiculo({ ...veiculo, capacidadeKg: Number(v) || 0 })} min={0} />
              <NumberInput label="Capacidade (m³)" value={veiculo.capacidadeM3 ?? 0} onChange={(v) => setVeiculo({ ...veiculo, capacidadeM3: Number(v) || 0 })} min={0} />
            </SimpleGrid>
            <SimpleGrid cols={2}>
              <Select label="Tipo de rodado" data={RODADO} value={veiculo.tipoRodado} onChange={(v) => setVeiculo({ ...veiculo, tipoRodado: v ?? '02' })} disabled={veiculo.reboque} />
              <Select label="Tipo de carroceria" data={CARROCERIA} value={veiculo.tipoCarroceria} onChange={(v) => setVeiculo({ ...veiculo, tipoCarroceria: v ?? '02' })} />
            </SimpleGrid>
            <Group>
              <Checkbox label="É reboque/semirreboque" checked={veiculo.reboque} onChange={(e) => setVeiculo({ ...veiculo, reboque: e.currentTarget.checked })} />
              <Checkbox label="Veículo próprio da empresa" checked={veiculo.proprio} onChange={(e) => setVeiculo({ ...veiculo, proprio: e.currentTarget.checked })} />
              <Checkbox label="Ativo" checked={veiculo.status} onChange={(e) => setVeiculo({ ...veiculo, status: e.currentTarget.checked })} />
            </Group>
            {!veiculo.proprio && (
              <SimpleGrid cols={2}>
                <TextInput label="CPF/CNPJ do proprietário" value={veiculo.propCpfCnpj ?? ''} onChange={(e) => setVeiculo({ ...veiculo, propCpfCnpj: e.currentTarget.value })} />
                <TextInput label="Nome do proprietário" value={veiculo.propNome ?? ''} onChange={(e) => setVeiculo({ ...veiculo, propNome: e.currentTarget.value })} />
                <TextInput label="RNTRC do proprietário" value={veiculo.propRntrc ?? ''} onChange={(e) => setVeiculo({ ...veiculo, propRntrc: e.currentTarget.value })} />
                <Select label="UF do proprietário" data={UFS} value={veiculo.propUf || null} onChange={(v) => setVeiculo({ ...veiculo, propUf: v })} />
                <Select label="Tipo do proprietário" data={[{ value: '0', label: 'TAC agregado' }, { value: '1', label: 'TAC independente' }, { value: '2', label: 'Outros' }]} value={String(veiculo.propTipo ?? 2)} onChange={(v) => setVeiculo({ ...veiculo, propTipo: Number(v ?? 2) })} />
              </SimpleGrid>
            )}
            <Group justify="flex-end">
              <Button loading={salvando} onClick={() => salvar('veiculos', veiculo)}>Salvar</Button>
            </Group>
          </Stack>
        )}
      </Modal>

      <Modal opened={!!motorista} onClose={() => setMotorista(null)} title={motorista?.id ? motorista.nome : 'Novo motorista'}>
        {motorista && (
          <Stack>
            <TextInput label="Nome" required value={motorista.nome} onChange={(e) => setMotorista({ ...motorista, nome: e.currentTarget.value })} maxLength={60} />
            <TextInput label="CPF" required value={motorista.cpf} onChange={(e) => setMotorista({ ...motorista, cpf: e.currentTarget.value.replace(/\D/g, '').slice(0, 11) })} />
            <SimpleGrid cols={2}>
              <TextInput label="CNH" value={motorista.cnh ?? ''} onChange={(e) => setMotorista({ ...motorista, cnh: e.currentTarget.value })} />
              <TextInput label="Validade da CNH" type="date" value={motorista.validadeCnh ?? ''} onChange={(e) => setMotorista({ ...motorista, validadeCnh: e.currentTarget.value })} />
            </SimpleGrid>
            <TextInput label="Telefone" value={motorista.telefone ?? ''} onChange={(e) => setMotorista({ ...motorista, telefone: e.currentTarget.value })} />
            <Checkbox label="Ativo" checked={motorista.status} onChange={(e) => setMotorista({ ...motorista, status: e.currentTarget.checked })} />
            <Group justify="flex-end">
              <Button loading={salvando} onClick={() => salvar('motoristas', motorista)}>Salvar</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  )
}
