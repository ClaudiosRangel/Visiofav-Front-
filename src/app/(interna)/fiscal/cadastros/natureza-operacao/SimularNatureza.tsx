'use client'

/** Simula a tributação de um produto para um cliente nesta natureza (cálculo do servidor, não grava). */
import { useState } from 'react'
import { Alert, Button, Group, Paper, SimpleGrid, Stack, Table, Text } from '@mantine/core'
import { api } from '@/lib/api'

import BuscaRegistro from './BuscaRegistro'

interface Resultado {
  cfop: string
  idDest: number
  cest: string | null
  cBenef: string | null
  origem: number
  excecoesAplicadas: string[]
  avisos: string[]
  regra: {
    icms: { cst: string; aliquota: number; reducao: number }
    ipi: { cst: string; aliquota: number }
    pis: { cst: string; aliquota: number }
    cofins: { cst: string; aliquota: number }
    fcp?: { aliquota: number }
  }
}

export default function SimularNatureza({ naturezaId }: { naturezaId: string }) {
  const [produtoId, setProdutoId] = useState<string | null>(null)
  const [clienteId, setClienteId] = useState<string | null>(null)
  const [r, setR] = useState<Resultado | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)

  const simular = async () => {
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.post(`/fiscal/cadastros/natureza-operacao/${naturezaId}/simular`, {
        ...(produtoId ? { produtoId } : {}),
        ...(clienteId ? { clienteId } : {}),
      })
      setR(data)
    } catch (err: any) {
      setR(null)
      setErro(err?.response?.data?.message || 'Falha ao simular')
    } finally {
      setCarregando(false)
    }
  }

  const linha = (nome: string, cst: string, aliq: number | string) => (
    <Table.Tr key={nome}>
      <Table.Td>{nome}</Table.Td>
      <Table.Td>{cst || '—'}</Table.Td>
      <Table.Td ta="right">{typeof aliq === 'number' ? `${aliq.toLocaleString('pt-BR')}%` : aliq}</Table.Td>
    </Table.Tr>
  )

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">Salve a natureza com o cenário ligado antes de simular. Nada é gravado.</Text>
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xs">
        <BuscaRegistro endpoint="/produtos" label="Produto" value={produtoId} onChange={(id) => setProdutoId(id)} />
        <BuscaRegistro endpoint="/clientes" label="Cliente" value={clienteId} onChange={(id) => setClienteId(id)} />
      </SimpleGrid>
      <Group justify="flex-end">
        <Button onClick={simular} loading={carregando}>Simular</Button>
      </Group>
      {erro && <Alert color="red" variant="light">{erro}</Alert>}
      {r && (
        <Paper withBorder p="sm" radius="md">
          <Group gap="lg" mb="xs">
            <Text size="sm">CFOP <b>{r.cfop}</b></Text>
            <Text size="sm">{r.idDest === 1 ? 'Interna' : r.idDest === 2 ? 'Interestadual' : 'Exterior'}</Text>
            <Text size="sm">Origem {r.origem}</Text>
            <Text size="sm">CEST {r.cest ?? '—'}</Text>
            <Text size="sm">cBenef {r.cBenef ?? 'pelo CST'}</Text>
            <Text size="sm">{r.excecoesAplicadas.length} exceção(ões) aplicada(s)</Text>
          </Group>
          <Table withTableBorder verticalSpacing={4}>
            <Table.Thead>
              <Table.Tr><Table.Th>Imposto</Table.Th><Table.Th>CST</Table.Th><Table.Th ta="right">Alíquota</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {linha('ICMS', r.regra.icms.cst, r.regra.icms.aliquota)}
              {r.regra.fcp ? linha('FCP', '', r.regra.fcp.aliquota) : null}
              {linha('IPI', r.regra.ipi.cst, r.regra.ipi.aliquota)}
              {linha('PIS', r.regra.pis.cst, r.regra.pis.aliquota)}
              {linha('COFINS', r.regra.cofins.cst, r.regra.cofins.aliquota)}
            </Table.Tbody>
          </Table>
          {r.avisos.map((a) => <Alert key={a} color="yellow" variant="light" mt="xs">{a}</Alert>)}
        </Paper>
      )}
    </Stack>
  )
}
