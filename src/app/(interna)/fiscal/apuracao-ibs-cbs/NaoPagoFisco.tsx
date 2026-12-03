'use client'

/**
 * Apuração assistida — o que não foi pago na competência (CBS):
 * débitos com saldo devedor depois do split payment/pagamentos, notas emitidas ainda não processadas pela
 * Receita e créditos de compra retidos aguardando o pagamento do fornecedor. Dados da conferência importada.
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Group, Loader, Paper, SimpleGrid, Stack, Table, Text } from '@mantine/core'
import { api } from '@/lib/api'

interface Item {
  chave: string
  numero?: number | null
  participante?: string | null
  apurado: number
  pago: number
  pendente: number
  situacao: 'SALDO_DEVEDOR' | 'NAO_PROCESSADO' | 'CREDITO_RETIDO'
}
interface Resumo {
  debitos: { apurado: number; extinto: number; saldoDevedor: number; naoProcessado: number; aRecolher: number; documentos: number }
  creditos: { apurado: number; apropriado: number; retido: number; documentos: number }
  itensDebito: Item[]
  itensCredito: Item[]
  avisos: string[]
}

const moeda = (v: number) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const ROTULO: Record<Item['situacao'], { t: string; c: string }> = {
  SALDO_DEVEDOR: { t: 'Saldo devedor', c: 'red' },
  NAO_PROCESSADO: { t: 'Não processada', c: 'yellow' },
  CREDITO_RETIDO: { t: 'Crédito retido', c: 'orange' },
}

function Cartao({ titulo, valor, cor }: { titulo: string; valor: number; cor?: string }) {
  return (
    <Paper withBorder p="sm" radius="md">
      <Text size="xs" c="dimmed">{titulo}</Text>
      <Text fw={700} c={cor}>{moeda(valor)}</Text>
    </Paper>
  )
}

function Tabela({ itens, participante }: { itens: Item[]; participante: string }) {
  if (itens.length === 0) return <Text size="sm" c="dimmed">Nada pendente.</Text>
  return (
    <Table withTableBorder striped verticalSpacing={4}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>Nota</Table.Th>
          <Table.Th>{participante}</Table.Th>
          <Table.Th ta="right">Apurado</Table.Th>
          <Table.Th ta="right">Pago / apropriado</Table.Th>
          <Table.Th ta="right">Pendente</Table.Th>
          <Table.Th>Situação</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {itens.map((i) => (
          <Table.Tr key={i.chave}>
            <Table.Td><Text size="xs" ff="monospace">{i.numero ? `${i.numero} · ` : ''}{i.chave.slice(0, 6)}…{i.chave.slice(-6)}</Text></Table.Td>
            <Table.Td><Text size="sm">{i.participante || '—'}</Text></Table.Td>
            <Table.Td ta="right">{moeda(i.apurado)}</Table.Td>
            <Table.Td ta="right">{moeda(i.pago)}</Table.Td>
            <Table.Td ta="right"><Text fw={600} size="sm">{moeda(i.pendente)}</Text></Table.Td>
            <Table.Td><Badge size="sm" variant="light" color={ROTULO[i.situacao].c}>{ROTULO[i.situacao].t}</Badge></Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}

export function NaoPagoFisco({ competencia }: { competencia: string }) {
  const [dados, setDados] = useState<Resumo | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)

  const carregar = useCallback(async () => {
    if (!competencia) return
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.get<Resumo>(`/fiscal/reforma-tributaria/nao-pago/${competencia}`)
      setDados(data)
    } catch (err: any) {
      setDados(null)
      setErro(err?.response?.data?.message || 'Falha ao carregar')
    } finally {
      setCarregando(false)
    }
  }, [competencia])
  useEffect(() => { void carregar() }, [carregar])

  if (carregando) return <Loader size="sm" />
  if (erro) return <Alert color="red" variant="light">{erro}</Alert>
  if (!dados) return null
  return (
    <Stack gap="md">
      {dados.avisos.map((a) => <Alert key={a} color="yellow" variant="light">{a}</Alert>)}
      <Text fw={600}>Débitos (notas emitidas)</Text>
      <SimpleGrid cols={{ base: 2, md: 4 }}>
        <Cartao titulo="Apurado pela Receita" valor={dados.debitos.apurado} />
        <Cartao titulo="Extinto (split payment / pagamentos)" valor={dados.debitos.extinto} cor="green" />
        <Cartao titulo="Saldo devedor a recolher" valor={dados.debitos.aRecolher} cor="red" />
        <Cartao titulo="Emitido e ainda não processado" valor={dados.debitos.naoProcessado} cor="yellow" />
      </SimpleGrid>
      <Tabela itens={dados.itensDebito} participante="Cliente" />
      <Group justify="space-between">
        <Text fw={600}>Créditos (notas de compra)</Text>
        <Text size="xs" c="dimmed">O crédito só é apropriado quando o fornecedor paga o tributo.</Text>
      </Group>
      <SimpleGrid cols={{ base: 2, md: 3 }}>
        <Cartao titulo="Apurado pela Receita" valor={dados.creditos.apurado} />
        <Cartao titulo="Apropriado" valor={dados.creditos.apropriado} cor="green" />
        <Cartao titulo="Retido (fornecedor não pagou)" valor={dados.creditos.retido} cor="orange" />
      </SimpleGrid>
      <Tabela itens={dados.itensCredito} participante="Fornecedor" />
    </Stack>
  )
}
