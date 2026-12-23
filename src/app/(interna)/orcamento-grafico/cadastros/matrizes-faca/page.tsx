'use client'

/**
 * Cadastro de matrizes/facas de corte e vinco: lista com busca e importação do documento
 * "Número de Facas - Corte Vinco" (.docx). Importar de novo atualiza as descrições e acrescenta
 * as novas, sem duplicar. As matrizes aparecem no campo "Nº da matriz" do Pedido/Proposta.
 */
import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, FileButton, Group, Loader, Pagination, SegmentedControl, Stack, Table, Text, TextInput, Title } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { IconSearch, IconUpload } from '@tabler/icons-react'
import { api } from '@/lib/api'

interface MatrizFaca { id: string; tipo: string; codigo: string; descricao: string | null }
const TIPOS = [
  { value: '', label: 'Todas' }, { value: 'MATRIZ', label: 'Matrizes' }, { value: 'SACOLA', label: 'Sacolas' },
  { value: 'PROVA', label: 'Facas de prova' }, { value: 'PILOTO', label: 'Facas piloto' },
]
const COR: Record<string, string> = { MATRIZ: 'blue', SACOLA: 'grape', PROVA: 'orange', PILOTO: 'teal' }
const ROTULO: Record<string, string> = { MATRIZ: 'Matriz', SACOLA: 'Sacola', PROVA: 'Prova', PILOTO: 'Piloto' }

export default function MatrizesFacaPage() {
  useEffect(() => { document.title = 'Orçamento - Matrizes (Corte e Vinco)' }, [])
  const [busca, setBusca] = useState('')
  const [buscaDeb] = useDebouncedValue(busca, 300)
  const [tipo, setTipo] = useState('')
  const [pagina, setPagina] = useState(1)
  const [lista, setLista] = useState<MatrizFaca[]>([])
  const [total, setTotal] = useState(0)
  const [paginas, setPaginas] = useState(1)
  const [carregando, setCarregando] = useState(true)
  const [importando, setImportando] = useState(false)
  const resetRef = useRef<() => void>(null)

  useEffect(() => { setPagina(1) }, [buscaDeb, tipo])

  const carregar = () => {
    setCarregando(true)
    api.get('/orcamento-grafico/matrizes-faca', { params: { busca: buscaDeb || undefined, tipo: tipo || undefined, page: pagina, limit: 50 } })
      .then(({ data }) => { setLista(data?.data ?? []); setTotal(data?.total ?? 0); setPaginas(data?.totalPages ?? 1) })
      .catch(() => { setLista([]); setTotal(0) })
      .finally(() => setCarregando(false))
  }
  useEffect(carregar, [buscaDeb, tipo, pagina]) // eslint-disable-line react-hooks/exhaustive-deps

  async function importar(file: File | null) {
    if (!file) return
    setImportando(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const { data } = await api.post('/orcamento-grafico/matrizes-faca/importar', fd)
      notifications.show({
        title: 'Matrizes importadas', color: 'green', autoClose: 8000,
        message: `${data.lidas} lidas no documento: ${data.criadas} novas, ${data.atualizadas} com descrição atualizada.`,
      })
      carregar()
    } catch (e: any) {
      notifications.show({ title: 'Importação', message: e?.response?.data?.message || 'Falha ao importar o documento.', color: 'red' })
    } finally {
      setImportando(false)
      resetRef.current?.()
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <div>
          <Title order={3}>Matrizes (Corte e Vinco)</Title>
          <Text size="sm" c="dimmed">Opções do campo “Nº da matriz” no Pedido/Proposta, na Pré-impressão e na Ficha Master.</Text>
        </div>
        <FileButton resetRef={resetRef} onChange={(f) => void importar(f)} accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document">
          {(props) => (
            <Button {...props} leftSection={<IconUpload size={16} />} loading={importando}>Importar documento (.docx)</Button>
          )}
        </FileButton>
      </Group>
      <Card withBorder>
        <Group mb="sm" wrap="wrap">
          <TextInput leftSection={<IconSearch size={14} />} placeholder="Código ou descrição" value={busca}
            onChange={(e) => setBusca(e.currentTarget.value)} style={{ flex: 1, minWidth: 220 }} />
          <SegmentedControl data={TIPOS} value={tipo} onChange={setTipo} />
        </Group>
        {carregando ? (
          <Group justify="center" p="lg"><Loader /></Group>
        ) : lista.length === 0 ? (
          <Text c="dimmed" ta="center" p="lg">
            {busca || tipo ? 'Nenhuma matriz encontrada.' : 'Nenhuma matriz cadastrada. Importe o documento “Número de Facas - Corte Vinco”.'}
          </Text>
        ) : (
          <Table striped highlightOnHover>
            <Table.Thead><Table.Tr><Table.Th w={120}>Código</Table.Th><Table.Th w={110}>Tipo</Table.Th><Table.Th>Descrição</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {lista.map((m) => (
                <Table.Tr key={m.id}>
                  <Table.Td fw={600}>{m.codigo}</Table.Td>
                  <Table.Td><Badge variant="light" color={COR[m.tipo] ?? 'gray'}>{ROTULO[m.tipo] ?? m.tipo}</Badge></Table.Td>
                  <Table.Td>{m.descricao || <Text span c="dimmed">—</Text>}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
        <Group justify="space-between" mt="sm">
          <Text size="xs" c="dimmed">{total} matriz(es)</Text>
          {paginas > 1 && <Pagination size="sm" total={paginas} value={pagina} onChange={setPagina} />}
        </Group>
      </Card>
    </Stack>
  )
}
