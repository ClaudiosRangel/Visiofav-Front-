'use client'
/**
 * Conferência com a apuração assistida da CBS (Fase 5.4). O usuário importa os arquivos JSON de débitos e
 * créditos baixados das APIs da Receita e vê, por documento, o que confere e o que diverge do Vizor.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Card, FileButton, Group, Loader, Paper, SegmentedControl, SimpleGrid, Stack, Table, Text } from '@mantine/core'
import { IconUpload } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

type Situacao = 'CONFERE' | 'DIVERGE' | 'SO_VIZOR' | 'SO_FISCO'
interface Item {
  chave: string
  situacao: Situacao
  vizor: number
  fisco: number
  diferenca: number
  fiscoRealizado: number
  fiscoAApropriar: number
  fiscoSaldo: number
  outrasOrigens: number
  numero?: number | null
  modelo?: string
  destinatario?: string | null
  fornecedor?: string
  status?: string
}
interface Bloco {
  resumo: { vizor: number; fisco: number; diferenca: number; porSituacao: Record<Situacao, number> }
  itens: Item[]
}
interface Conferencia {
  competencia: string
  importadoEm: { debitos: string | null; creditos: string | null }
  debitos: Bloco
  creditos: Bloco
  avisos: string[]
}

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const SIT: Record<Situacao, { texto: string; cor: string }> = {
  DIVERGE: { texto: 'Diverge', cor: 'red' },
  SO_FISCO: { texto: 'Só na Receita', cor: 'orange' },
  SO_VIZOR: { texto: 'Só no Vizor', cor: 'yellow' },
  CONFERE: { texto: 'Confere', cor: 'green' },
}
const MODELO: Record<string, string> = { '55': 'NF-e', '65': 'NFC-e', '57': 'CT-e' }

export function ConferenciaFisco({ competencia }: { competencia: string }) {
  const [dados, setDados] = useState<Conferencia | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [visao, setVisao] = useState<'debitos' | 'creditos'>('debitos')
  const [enviando, setEnviando] = useState(false)
  const resetRef = useRef<() => void>(null)

  const carregar = useCallback(async () => {
    if (!/^\d{4}-\d{2}$/.test(competencia)) return
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.get<Conferencia>(`/fiscal/reforma-tributaria/conferencia/${competencia}`)
      setDados(data)
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível montar a conferência')
    } finally {
      setCarregando(false)
    }
  }, [competencia])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const importar = async (arquivos: File[]) => {
    if (!arquivos.length) return
    setEnviando(true)
    try {
      for (const f of arquivos) {
        const conteudo = await f.text()
        const { data } = await api.post<{ tipo: string; linhas: number; competencias: string[] }>('/fiscal/reforma-tributaria/fisco/importar', { conteudo })
        notifications.show({
          title: `${f.name}: ${data.tipo === 'CREDITO' ? 'créditos' : 'débitos'}`,
          message: `${data.linhas} documento(s)${data.competencias.length ? ` · ${data.competencias.join(', ')}` : ''}`,
          color: 'green',
        })
      }
      await carregar()
    } catch (e: any) {
      notifications.show({ title: 'Erro ao importar', message: e?.response?.data?.message || 'Falha ao importar o arquivo', color: 'red' })
    } finally {
      setEnviando(false)
      resetRef.current?.()
    }
  }

  const bloco = dados?.[visao]
  return (
    <Stack gap="sm">
      <Group justify="space-between" align="flex-end">
        <Text size="sm" c="dimmed" maw={700}>
          Importe os arquivos JSON de débitos e de créditos baixados das APIs da apuração assistida da Receita (pode
          ser mais de um: as consultas são incrementais e cada arquivo atualiza o anterior).
        </Text>
        <FileButton resetRef={resetRef} onChange={(f) => void importar(f)} accept="application/json,.json" multiple>
          {(props) => (
            <Button {...props} leftSection={<IconUpload size={16} />} loading={enviando} variant="light">
              Importar arquivos da Receita
            </Button>
          )}
        </FileButton>
      </Group>

      {erro && <Alert color="red">{erro}</Alert>}
      {dados?.avisos.map((a) => (
        <Alert key={a} color="yellow" variant="light">{a}</Alert>
      ))}

      <SegmentedControl
        w={360}
        value={visao}
        onChange={(v) => setVisao(v as 'debitos' | 'creditos')}
        data={[
          { value: 'debitos', label: 'Débitos (vendas)' },
          { value: 'creditos', label: 'Créditos (compras)' },
        ]}
      />

      {bloco && (
        <SimpleGrid cols={{ base: 2, md: 4 }}>
          <Card withBorder><Text size="xs" c="dimmed">CBS no Vizor</Text><Text fw={700}>{moeda(bloco.resumo.vizor)}</Text></Card>
          <Card withBorder><Text size="xs" c="dimmed">CBS na Receita</Text><Text fw={700}>{moeda(bloco.resumo.fisco)}</Text></Card>
          <Card withBorder>
            <Text size="xs" c="dimmed">Diferença</Text>
            <Text fw={700} c={Math.abs(bloco.resumo.diferenca) > 0.01 ? 'red' : 'green'}>{moeda(bloco.resumo.diferenca)}</Text>
          </Card>
          <Card withBorder>
            <Group gap={4}>
              {(Object.keys(SIT) as Situacao[]).map((s) => (
                <Badge key={s} color={SIT[s].cor} variant="light">{SIT[s].texto}: {bloco.resumo.porSituacao[s]}</Badge>
              ))}
            </Group>
          </Card>
        </SimpleGrid>
      )}

      <Paper withBorder p="sm">
        {carregando && !dados ? (
          <Group><Loader size="sm" /><Text size="sm">Conferindo…</Text></Group>
        ) : !bloco || bloco.itens.length === 0 ? (
          <Text size="sm" c="dimmed">Nenhum documento com CBS nesta competência.</Text>
        ) : (
          <Table.ScrollContainer minWidth={1000}>
            <Table striped highlightOnHover verticalSpacing={4}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Situação</Table.Th>
                  <Table.Th>Documento</Table.Th>
                  <Table.Th>{visao === 'debitos' ? 'Destinatário' : 'Fornecedor'}</Table.Th>
                  <Table.Th ta="right">Vizor</Table.Th>
                  <Table.Th ta="right">Receita</Table.Th>
                  <Table.Th ta="right">Diferença</Table.Th>
                  <Table.Th ta="right">{visao === 'debitos' ? 'Extinto' : 'Apropriado'}</Table.Th>
                  {visao === 'creditos' && <Table.Th ta="right">A apropriar</Table.Th>}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {bloco.itens.map((i) => (
                  <Table.Tr key={i.chave}>
                    <Table.Td>
                      <Badge color={SIT[i.situacao].cor} variant="light">{SIT[i.situacao].texto}</Badge>
                      {i.outrasOrigens > 0 && <Text size="xs" c="dimmed">+{i.outrasOrigens} ajuste(s) da Receita</Text>}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{i.modelo ? `${MODELO[i.modelo] ?? i.modelo} ${i.numero ?? ''}` : (Number(i.chave.slice(25, 34)) || '—')}</Text>
                      <Text size="xs" c="dimmed" ff="monospace">{i.chave}</Text>
                    </Table.Td>
                    <Table.Td><Text size="sm" lineClamp={1}>{(visao === 'debitos' ? i.destinatario : i.fornecedor) ?? '—'}</Text></Table.Td>
                    <Table.Td ta="right">{moeda(i.vizor)}</Table.Td>
                    <Table.Td ta="right">{moeda(i.fisco)}</Table.Td>
                    <Table.Td ta="right" c={Math.abs(i.diferenca) > 0.01 ? 'red' : undefined}>{moeda(i.diferenca)}</Table.Td>
                    <Table.Td ta="right">{moeda(i.fiscoRealizado)}</Table.Td>
                    {visao === 'creditos' && <Table.Td ta="right">{moeda(i.fiscoAApropriar)}</Table.Td>}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Paper>
    </Stack>
  )
}
