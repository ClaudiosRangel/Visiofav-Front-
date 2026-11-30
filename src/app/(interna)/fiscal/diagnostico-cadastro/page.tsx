'use client'
/**
 * Diagnóstico do cadastro para emissão de NF-e: mostra o que impede a emissão (erros) e o que faz a nota sair
 * diferente do esperado (avisos), em clientes, produtos, empresa e configuração fiscal.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Badge, Button, Card, Group, Loader, Paper, SegmentedControl, SimpleGrid, Stack, Table, Text, TextInput } from '@mantine/core'
import { IconRefresh } from '@tabler/icons-react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'

interface Linha {
  id: string
  nome: string
  codigo?: string
  documento?: string
  erros: string[]
  avisos: string[]
}
interface Diagnostico {
  resumo: {
    clientesAtivos: number
    clientesComErro: number
    clientesComAviso: number
    produtosAtivos: number
    produtosComErro: number
    produtosComAviso: number
    regrasTributarias: number
  }
  empresa: string[]
  fiscal: string[]
  clientes: Linha[]
  produtos: Linha[]
}

export default function DiagnosticoCadastroPage() {
  const router = useRouter()
  const [dados, setDados] = useState<Diagnostico | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [visao, setVisao] = useState<'clientes' | 'produtos'>('clientes')
  const [so, setSo] = useState<'erros' | 'todos'>('erros')
  const [busca, setBusca] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.get<Diagnostico>('/fiscal/diagnostico-cadastro')
      setDados(data)
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível montar o diagnóstico')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const linhas = useMemo(() => {
    const base = (visao === 'clientes' ? dados?.clientes : dados?.produtos) ?? []
    const t = busca.trim().toLowerCase()
    return base
      .filter((l) => (so === 'erros' ? l.erros.length > 0 : true))
      .filter((l) => !t || `${l.nome} ${l.codigo ?? ''} ${l.documento ?? ''}`.toLowerCase().includes(t))
  }, [dados, visao, so, busca])

  const abrir = (l: Linha) => router.push(visao === 'clientes' ? `/configurador/clientes?editar=${l.id}` : `/configurador/produtos?editar=${l.id}`)
  const r = dados?.resumo

  return (
    <Stack gap="md">
      <div>
        <Text size="xs" c="dimmed">Fiscal / Diagnóstico do cadastro</Text>
        <Text size="xl" fw={600}>Diagnóstico do cadastro para NF-e</Text>
        <Text size="sm" c="dimmed">Erros impedem a emissão (a nota é barrada antes de ir à SEFAZ). Avisos não impedem, mas a nota sai diferente do esperado.</Text>
      </div>
      <Group>
        <Button leftSection={<IconRefresh size={16} />} variant="light" onClick={() => void carregar()} loading={carregando}>Atualizar</Button>
      </Group>
      {erro && <Alert color="red">{erro}</Alert>}
      {carregando && !dados && <Group><Loader size="sm" /><Text size="sm">Analisando o cadastro…</Text></Group>}

      {dados && (dados.empresa.length > 0 || dados.fiscal.length > 0) && (
        <Alert color="orange" title="Empresa e configuração fiscal">
          <Stack gap={2}>
            {[...dados.empresa, ...dados.fiscal].map((p) => <Text key={p} size="sm">• {p}</Text>)}
          </Stack>
        </Alert>
      )}

      {r && (
        <SimpleGrid cols={{ base: 2, md: 4 }}>
          <Card withBorder><Text size="xs" c="dimmed">Clientes com erro</Text><Text fw={700} c={r.clientesComErro ? 'red' : 'green'}>{r.clientesComErro} de {r.clientesAtivos}</Text></Card>
          <Card withBorder><Text size="xs" c="dimmed">Clientes só com aviso</Text><Text fw={700}>{r.clientesComAviso}</Text></Card>
          <Card withBorder><Text size="xs" c="dimmed">Produtos com erro</Text><Text fw={700} c={r.produtosComErro ? 'red' : 'green'}>{r.produtosComErro} de {r.produtosAtivos}</Text></Card>
          <Card withBorder><Text size="xs" c="dimmed">Regras tributárias</Text><Text fw={700}>{r.regrasTributarias}</Text></Card>
        </SimpleGrid>
      )}

      <Group>
        <SegmentedControl value={visao} onChange={(v) => setVisao(v as 'clientes' | 'produtos')} data={[{ value: 'clientes', label: 'Clientes' }, { value: 'produtos', label: 'Produtos' }]} />
        <SegmentedControl value={so} onChange={(v) => setSo(v as 'erros' | 'todos')} data={[{ value: 'erros', label: 'Só com erro' }, { value: 'todos', label: 'Erros e avisos' }]} />
        <TextInput placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.currentTarget.value)} w={260} />
      </Group>

      <Paper withBorder p="sm">
        {linhas.length === 0 ? (
          <Text size="sm" c="dimmed">Nada a corrigir nesta lista.</Text>
        ) : (
          <Table.ScrollContainer minWidth={800}>
            <Table striped highlightOnHover verticalSpacing={4}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{visao === 'clientes' ? 'Cliente' : 'Produto'}</Table.Th>
                  <Table.Th>O que corrigir</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {linhas.slice(0, 500).map((l) => (
                  <Table.Tr key={l.id}>
                    <Table.Td>
                      <Text size="sm">{l.codigo ? `${l.codigo} · ` : ''}{l.nome}</Text>
                      {l.documento && <Text size="xs" c="dimmed">{l.documento}</Text>}
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4}>
                        {l.erros.map((e) => <Badge key={e} color="red" variant="light" size="sm">{e}</Badge>)}
                        {l.avisos.map((a) => <Badge key={a} color="yellow" variant="light" size="sm">{a}</Badge>)}
                      </Group>
                    </Table.Td>
                    <Table.Td><Button size="compact-xs" variant="subtle" onClick={() => abrir(l)}>Abrir</Button></Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            {linhas.length > 500 && <Text size="xs" c="dimmed" mt="xs">Mostrando 500 de {linhas.length}. Use a busca para filtrar.</Text>}
          </Table.ScrollContainer>
        )}
      </Paper>
    </Stack>
  )
}
