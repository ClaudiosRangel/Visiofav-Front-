'use client'
/**
 * Notas de compra com crédito de IBS/CBS aguardando a extinção do débito do fornecedor (Fase 5.3).
 * O usuário informa como o débito foi extinto (LC 214, art. 27) e a data; o crédito entra na apuração da
 * competência dessa data. Títulos a pagar quitados do mesmo fornecedor e número aparecem como pista.
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Group, Loader, Modal, Paper, Select, Stack, Table, Text, TextInput } from '@mantine/core'
import { IconAlertCircle } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

interface TituloPago {
  id: string
  numeroDocumento: string | null
  dataPagamento: string | null
  valor: number
  formaPagamento: string | null
}
interface Pendente {
  chaveAcesso: string
  numero: number
  emitenteCnpj: string
  emitenteRazao: string
  dataEmissao: string
  competencia: string
  itens: number
  valorIbs: number
  valorCbs: number
  titulosPagos: TituloPago[]
}

const MODOS = [
  { value: 'PAGAMENTO_FORNECEDOR', label: 'Fornecedor recolheu o imposto' },
  { value: 'SPLIT_PAYMENT', label: 'Split payment (retido na liquidação do pagamento)' },
  { value: 'RECOLHIMENTO_ADQUIRENTE', label: 'A empresa recolheu o imposto do fornecedor' },
  { value: 'COMPENSACAO', label: 'Fornecedor compensou com créditos dele' },
  { value: 'RESPONSAVEL', label: 'Pagamento por responsável' },
]
const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)

export function LiberacaoCreditos({ onAlterado }: { onAlterado: () => void }) {
  const [lista, setLista] = useState<Pendente[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [alvo, setAlvo] = useState<Pendente | null>(null)
  const [modo, setModo] = useState<string | null>(null)
  const [data, setData] = useState(hoje())
  const [referencia, setReferencia] = useState('')
  const [tituloId, setTituloId] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const { data: d } = await api.get<Pendente[]>('/fiscal/reforma-tributaria/creditos/pendentes-liberacao')
      setLista(d)
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível carregar as notas pendentes')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const abrir = (p: Pendente) => {
    const t = p.titulosPagos[0]
    setAlvo(p)
    setModo(null)
    setTituloId(t?.id ?? null)
    setData(t?.dataPagamento ? t.dataPagamento.slice(0, 10) : hoje())
    setReferencia('')
  }

  const liberar = async () => {
    if (!alvo || !modo) return
    setSalvando(true)
    try {
      const { data: r } = await api.post<{ itens: number; competenciaApropriacao: string }>(
        `/fiscal/reforma-tributaria/creditos/nota/${alvo.chaveAcesso}/liberar`,
        { modo, dataExtincao: data, referencia: referencia || null, contaPagarId: tituloId },
      )
      notifications.show({ title: 'Crédito liberado', message: `${r.itens} item(ns) entram na apuração de ${r.competenciaApropriacao}`, color: 'green' })
      setAlvo(null)
      await carregar()
      onAlterado()
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao liberar', color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        A partir de 2027 o crédito só vale depois que o débito do fornecedor for extinto (LC 214, arts. 27 e 47). Título pago ao
        fornecedor não basta sozinho: sem split payment, é preciso confirmar que ele recolheu o imposto.
      </Text>
      {erro && <Alert color="red" icon={<IconAlertCircle size={16} />}>{erro}</Alert>}
      <Paper withBorder p="sm">
        {carregando ? (
          <Group><Loader size="sm" /><Text size="sm">Carregando…</Text></Group>
        ) : lista.length === 0 ? (
          <Text size="sm" c="dimmed">Nenhuma nota aguardando pagamento do fornecedor.</Text>
        ) : (
          <Table.ScrollContainer minWidth={900}>
            <Table striped highlightOnHover verticalSpacing={4}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Emissão</Table.Th>
                  <Table.Th>Nota</Table.Th>
                  <Table.Th>Fornecedor</Table.Th>
                  <Table.Th ta="right">IBS</Table.Th>
                  <Table.Th ta="right">CBS</Table.Th>
                  <Table.Th>Título pago</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {lista.map((p) => (
                  <Table.Tr key={p.chaveAcesso}>
                    <Table.Td>{new Date(p.dataEmissao).toLocaleDateString('pt-BR')}</Table.Td>
                    <Table.Td>{p.numero} <Text span size="xs" c="dimmed">({p.itens} itens)</Text></Table.Td>
                    <Table.Td><Text size="sm" lineClamp={1}>{p.emitenteRazao}</Text><Text size="xs" c="dimmed">{p.emitenteCnpj}</Text></Table.Td>
                    <Table.Td ta="right">{moeda(p.valorIbs)}</Table.Td>
                    <Table.Td ta="right">{moeda(p.valorCbs)}</Table.Td>
                    <Table.Td>
                      {p.titulosPagos.length > 0 ? (
                        <Badge color="green" variant="light">
                          Pago {p.titulosPagos[0].dataPagamento ? new Date(p.titulosPagos[0].dataPagamento).toLocaleDateString('pt-BR') : ''}
                        </Badge>
                      ) : (
                        <Text size="xs" c="dimmed">—</Text>
                      )}
                    </Table.Td>
                    <Table.Td><Button size="compact-xs" onClick={() => abrir(p)}>Liberar</Button></Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Paper>

      <Modal opened={!!alvo} onClose={() => setAlvo(null)} title={`Liberar crédito da nota ${alvo?.numero ?? ''}`}>
        <Stack>
          <Text size="sm">{alvo?.emitenteRazao} · IBS {moeda(alvo?.valorIbs ?? 0)} · CBS {moeda(alvo?.valorCbs ?? 0)}</Text>
          <Select label="Como o débito foi extinto" placeholder="Selecione" data={MODOS} value={modo} onChange={setModo} />
          <TextInput label="Data da extinção" type="date" value={data} onChange={(e) => setData(e.currentTarget.value)} />
          {alvo && alvo.titulosPagos.length > 0 && (
            <Select
              label="Título a pagar relacionado"
              clearable
              value={tituloId}
              onChange={setTituloId}
              data={alvo.titulosPagos.map((t) => ({ value: t.id, label: `${t.numeroDocumento ?? '—'} · ${moeda(t.valor)}${t.dataPagamento ? ` · pago ${new Date(t.dataPagamento).toLocaleDateString('pt-BR')}` : ''}` }))}
            />
          )}
          <TextInput label="Referência" placeholder="Ex.: nº da guia ou do comprovante" value={referencia} onChange={(e) => setReferencia(e.currentTarget.value)} maxLength={100} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setAlvo(null)}>Cancelar</Button>
            <Button onClick={() => void liberar()} loading={salvando} disabled={!modo || !data}>Liberar</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
