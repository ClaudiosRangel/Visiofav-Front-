'use client'

/**
 * Importação dos títulos em aberto do sistema anterior na data de corte da
 * implantação. Primeiro simula (nada é gravado), mostra o que será criado e
 * os erros por linha; depois importa. Linhas já importadas são ignoradas.
 */
import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, Code, FileButton, Group, Select, SimpleGrid, Stack, Table, Text, Title } from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { notifications } from '@mantine/notifications'
import { IconFileUpload, IconPlayerPlay, IconUpload } from '@tabler/icons-react'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { api } from '@/lib/api'

const brl = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const MODELO = 'tipo;documento;nome;numero_documento;emissao;vencimento;valor;descricao;parcela\nPAGAR;12.345.678/0001-90;Fornecedor A;NF 1234;01/12/2026;15/01/2027;1.234,56;Papel cartão;1\nRECEBER;98.765.432/0001-10;Cliente B;NF 5678;10/12/2026;20/01/2027;9.876,00;Cartuchos;2'

export default function ImportarTitulosPage() {
  useModuloGuard('FINANCEIRO')
  useEffect(() => { document.title = 'Vizor - Financeiro - Importar títulos em aberto' }, [])
  const [conteudo, setConteudo] = useState<string | null>(null)
  const [arquivo, setArquivo] = useState<string>('')
  const [corte, setCorte] = useState<Date | null>(new Date())
  const [tipoPadrao, setTipoPadrao] = useState<string | null>(null)
  const [resultado, setResultado] = useState<any | null>(null)
  const [carregando, setCarregando] = useState(false)

  const ler = (f: File | null) => {
    if (!f) return
    setArquivo(f.name)
    setResultado(null)
    const r = new FileReader()
    r.onload = () => {
      const buf = r.result as ArrayBuffer
      // Planilhas exportadas no Windows costumam vir em ISO-8859-1: tenta UTF-8 e cai para latin1
      let txt = new TextDecoder('utf-8').decode(buf)
      if (txt.includes('\uFFFD')) txt = new TextDecoder('iso-8859-1').decode(buf)
      setConteudo(txt)
    }
    r.readAsArrayBuffer(f)
  }

  const enviar = async (simular: boolean) => {
    if (!conteudo || !corte) return
    setCarregando(true)
    try {
      const { data } = await api.post('/financeiro/controle/importar-titulos', {
        conteudo, dataCorte: corte.toISOString(), simular, ...(tipoPadrao ? { tipoPadrao } : {}),
      })
      setResultado(data)
      if (!simular) notifications.show({ color: 'green', message: `${data.criar} título(s) importado(s)` })
    } catch (e: any) {
      notifications.show({ color: 'red', message: e?.response?.data?.message ?? 'Falha na importação' })
    } finally {
      setCarregando(false)
    }
  }

  return (
    <Stack>
      <div>
        <Text size="sm" c="dimmed">Início / Financeiro / Importar títulos em aberto</Text>
        <Title order={3}>Importar títulos em aberto (data de corte)</Title>
      </div>
      <Alert variant="light">
        Extraia do sistema anterior a relação de contas a pagar e a receber <b>em aberto</b> na data de corte e salve como CSV (separador ; ou ,).
        As colunas podem vir em qualquer ordem; o parceiro é localizado pelo CNPJ/CPF. Títulos importados ficam marcados como "importado" e
        aparecem no relatório de controles.
      </Alert>
      <Card withBorder>
        <SimpleGrid cols={{ base: 1, md: 3 }}>
          <DateInput label="Data de corte" required value={corte} onChange={setCorte} valueFormat="DD/MM/YYYY" />
          <Select label="Tipo padrão (se o arquivo não tiver a coluna tipo)" clearable value={tipoPadrao} onChange={setTipoPadrao} data={[{ value: 'PAGAR', label: 'Contas a pagar' }, { value: 'RECEBER', label: 'Contas a receber' }]} />
          <div>
            <Text size="sm" fw={500} mb={4}>Arquivo CSV</Text>
            <FileButton onChange={ler} accept=".csv,text/csv,text/plain">
              {(props) => <Button {...props} variant="light" leftSection={<IconFileUpload size={16} />}>{arquivo || 'Escolher arquivo'}</Button>}
            </FileButton>
          </div>
        </SimpleGrid>
        <Text size="xs" c="dimmed" mt="md">Modelo:</Text>
        <Code block>{MODELO}</Code>
        <Group justify="flex-end" mt="md">
          <Button variant="light" leftSection={<IconPlayerPlay size={16} />} disabled={!conteudo || !corte} loading={carregando} onClick={() => enviar(true)}>Simular</Button>
          <Button leftSection={<IconUpload size={16} />} disabled={!resultado?.simulacao || !resultado?.criar} loading={carregando} onClick={() => enviar(false)}>
            Importar {resultado?.simulacao ? `${resultado.criar} título(s)` : ''}
          </Button>
        </Group>
      </Card>

      {resultado && (
        <Card withBorder>
          <Group mb="sm" gap="xl">
            <Badge size="lg" color={resultado.simulacao ? 'blue' : 'green'}>{resultado.simulacao ? 'Simulação' : 'Importado'}</Badge>
            <Text size="sm">Linhas válidas: <b>{resultado.linhasValidas}</b></Text>
            <Text size="sm">A criar: <b>{resultado.criar}</b></Text>
            <Text size="sm">Já importados: <b>{resultado.jaImportados}</b></Text>
            <Text size="sm">Sem cadastro do parceiro: <b>{resultado.semCadastro}</b></Text>
            <Text size="sm">A pagar: <b>{brl(resultado.totalPagar)}</b></Text>
            <Text size="sm">A receber: <b>{brl(resultado.totalReceber)}</b></Text>
          </Group>
          {resultado.erros?.length > 0 && (
            <Alert color="red" mb="sm" title={`${resultado.erros.length} linha(s) com erro (não serão importadas)`}>
              <ul style={{ margin: 0, paddingLeft: 18 }}>{resultado.erros.slice(0, 50).map((e: any) => <li key={e.linha}>Linha {e.linha}: {e.erro}</li>)}</ul>
            </Alert>
          )}
          <Table striped fz="sm">
            <Table.Thead><Table.Tr><Table.Th>Linha</Table.Th><Table.Th>Tipo</Table.Th><Table.Th>Parceiro</Table.Th><Table.Th>Documento</Table.Th><Table.Th>Vencimento</Table.Th><Table.Th ta="right">Valor</Table.Th><Table.Th>Situação</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {(resultado.linhas ?? []).map((l: any) => (
                <Table.Tr key={l.linha}>
                  <Table.Td>{l.linha}</Table.Td>
                  <Table.Td>{l.tipo}</Table.Td>
                  <Table.Td>{l.nome ?? l.documento}{!l.parceiroId && <Badge ml={6} size="xs" color="orange">sem cadastro</Badge>}</Table.Td>
                  <Table.Td>{l.numeroDocumento ?? '—'}</Table.Td>
                  <Table.Td>{new Date(l.vencimento).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</Table.Td>
                  <Table.Td ta="right">{brl(l.valor)}</Table.Td>
                  <Table.Td><Badge color={l.situacao === 'CRIAR' ? 'blue' : 'gray'}>{l.situacao === 'CRIAR' ? 'criar' : 'já importado'}</Badge></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>
      )}
    </Stack>
  )
}
