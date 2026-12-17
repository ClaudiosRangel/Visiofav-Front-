'use client'

/**
 * Agrupa títulos do mesmo parceiro numa única fatura (ex.: transportadora que
 * manda um boleto para vários CT-e). Os originais ficam como SUBSTITUIDA,
 * com o histórico preservado; o agrupamento pode ser desfeito enquanto a
 * fatura estiver em aberto.
 */
import { useEffect, useState } from 'react'
import { Alert, Button, Group, Modal, Stack, Table, Text, TextInput } from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function AgruparTitulosModal({ tipo, titulos, opened, onClose, onSaved }: {
  tipo: 'PAGAR' | 'RECEBER'
  titulos: Array<{ id: string; descricao: string; valor: number; dataVencimento: string }>
  opened: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [venc, setVenc] = useState<Date | null>(null)
  const [numero, setNumero] = useState('')
  const [codigoBarras, setCodigoBarras] = useState('')
  const [descricao, setDescricao] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { if (opened) { setVenc(null); setNumero(''); setCodigoBarras(''); setDescricao('') } }, [opened])
  const total = titulos.reduce((s, t) => s + Number(t.valor), 0)

  const salvar = async () => {
    if (!venc) return
    setSalvando(true)
    try {
      const { data } = await api.post('/financeiro/controle/agrupar', {
        tipo,
        ids: titulos.map((t) => t.id),
        dataVencimento: venc.toISOString(),
        ...(numero ? { numeroDocumento: numero } : {}),
        ...(codigoBarras ? { codigoBarras } : {}),
        ...(descricao ? { descricao } : {}),
      })
      notifications.show({ color: 'green', message: `Fatura criada com ${data.originais} títulos (${brl(data.total)})` })
      onSaved()
      onClose()
    } catch (e: any) {
      notifications.show({ color: 'red', message: e?.response?.data?.message ?? 'Falha ao agrupar' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Agrupar em uma fatura" size="lg">
      <Stack>
        <Alert variant="light">
          Os {titulos.length} títulos abaixo serão substituídos por um único título de {brl(total)}. Todos precisam ser do mesmo {tipo === 'PAGAR' ? 'fornecedor' : 'cliente'} e estar em aberto.
        </Alert>
        <Table fz="sm" striped withTableBorder>
          <Table.Tbody>
            {titulos.map((t) => (
              <Table.Tr key={t.id}>
                <Table.Td>{t.descricao}</Table.Td>
                <Table.Td>{new Date(t.dataVencimento).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</Table.Td>
                <Table.Td ta="right">{brl(Number(t.valor))}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        <Group grow>
          <DateInput label="Vencimento da fatura" required value={venc} onChange={setVenc} valueFormat="DD/MM/YYYY" />
          <TextInput label="Nº da fatura" value={numero} onChange={(e) => setNumero(e.currentTarget.value)} />
        </Group>
        {tipo === 'PAGAR' && <TextInput label="Linha digitável / código de barras do boleto" value={codigoBarras} onChange={(e) => setCodigoBarras(e.currentTarget.value)} />}
        <TextInput label="Descrição (opcional)" value={descricao} onChange={(e) => setDescricao(e.currentTarget.value)} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button onClick={salvar} loading={salvando} disabled={!venc || titulos.length < 2}>Agrupar</Button>
        </Group>
        <Text size="xs" c="dimmed">Para desfazer, use "Desfazer agrupamento" na linha da fatura (enquanto ela não for baixada).</Text>
      </Stack>
    </Modal>
  )
}
