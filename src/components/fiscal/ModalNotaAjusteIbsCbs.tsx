'use client'
/**
 * Nota de crédito (finNFe 5) ou de débito (finNFe 6) de IBS/CBS a partir de uma NF-e autorizada (NT 2025.002).
 * Mostra a prévia (base, IBS, CBS) antes de transmitir. CST e classificação tributária devem ser compatíveis com o
 * tipo escolhido (confirmar com a contabilidade).
 */
import { useEffect, useState } from 'react'
import { Alert, Button, Group, Modal, NumberInput, SegmentedControl, Select, Stack, Text, TextInput, Textarea } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

interface Previa {
  previa: true
  numero: number
  itens: number
  totais: { base: number; ibs: number; cbs: number }
}

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function ModalNotaAjusteIbsCbs({ documentoId, onClose, onEmitida }: { documentoId: string | null; onClose: () => void; onEmitida: () => void }) {
  const [tipos, setTipos] = useState<{ debito: Record<string, string>; credito: Record<string, string> } | null>(null)
  const [tipo, setTipo] = useState<'CREDITO' | 'DEBITO'>('CREDITO')
  const [codigo, setCodigo] = useState<string | null>(null)
  const [percentual, setPercentual] = useState<number>(100)
  const [cst, setCst] = useState('000')
  const [cClassTrib, setCClassTrib] = useState('000001')
  const [obs, setObs] = useState('')
  const [previa, setPrevia] = useState<Previa | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    if (!documentoId) return
    setPrevia(null)
    setCodigo(null)
    api.get('/fiscal/reforma-tributaria/notas-ajuste/tipos').then((r) => setTipos(r.data)).catch(() => setTipos(null))
  }, [documentoId])

  const corpo = (p: boolean) => ({ documentoFiscalId: documentoId, tipo, codigo, percentual, cst, cClassTrib, infAdicionais: obs || undefined, previa: p })

  const verPrevia = async () => {
    setOcupado(true)
    try {
      const { data } = await api.post<Previa>('/fiscal/reforma-tributaria/notas-ajuste', corpo(true))
      setPrevia(data)
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Não foi possível montar a nota', color: 'red' })
    } finally {
      setOcupado(false)
    }
  }

  const emitir = async () => {
    setOcupado(true)
    try {
      const { data } = await api.post('/fiscal/reforma-tributaria/notas-ajuste', corpo(false))
      notifications.show({ title: 'Nota enviada à SEFAZ', message: `Situação: ${data?.status ?? 'processada'}`, color: data?.status === 'AUTORIZADO' ? 'green' : 'yellow' })
      onEmitida()
      onClose()
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao emitir', color: 'red' })
    } finally {
      setOcupado(false)
    }
  }

  const lista = tipos ? (tipo === 'DEBITO' ? tipos.debito : tipos.credito) : {}
  return (
    <Modal opened={!!documentoId} onClose={onClose} title="Nota de crédito ou débito de IBS/CBS" size="lg">
      <Stack>
        <SegmentedControl
          value={tipo}
          onChange={(v) => { setTipo(v as 'CREDITO' | 'DEBITO'); setCodigo(null); setPrevia(null) }}
          data={[{ value: 'CREDITO', label: 'Nota de crédito (reduz o imposto)' }, { value: 'DEBITO', label: 'Nota de débito (aumenta o imposto)' }]}
        />
        <Select label="Motivo" placeholder="Selecione" data={Object.entries(lista).map(([v, l]) => ({ value: v, label: `${v} — ${l}` }))} value={codigo} onChange={(v) => { setCodigo(v); setPrevia(null) }} />
        <Group grow>
          <NumberInput label="Percentual da nota original (%)" min={0.01} max={tipo === 'CREDITO' ? 100 : 1000} decimalScale={4} decimalSeparator="," value={percentual} onChange={(v) => { setPercentual(Number(v) || 0); setPrevia(null) }} />
          <TextInput label="CST IBS/CBS" maxLength={3} value={cst} onChange={(e) => { setCst(e.currentTarget.value); setPrevia(null) }} />
          <TextInput label="Classificação tributária" maxLength={6} value={cClassTrib} onChange={(e) => { setCClassTrib(e.currentTarget.value); setPrevia(null) }} />
        </Group>
        <Textarea label="Informações complementares" maxLength={2000} value={obs} onChange={(e) => setObs(e.currentTarget.value)} />
        <Alert variant="light" color="yellow">
          A nota leva só o IBS/CBS (sem ICMS, IPI, PIS e Cofins). Confirme com a contabilidade a classificação tributária compatível com o motivo; a SEFAZ rejeita combinações inválidas.
        </Alert>
        {previa && (
          <Alert variant="light" color="blue" title={`Prévia — NF-e nº ${previa.numero} (${previa.itens} item(ns))`}>
            <Text size="sm">Base {moeda(previa.totais.base)} · IBS {moeda(previa.totais.ibs)} · CBS {moeda(previa.totais.cbs)}</Text>
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button variant="light" onClick={() => void verPrevia()} loading={ocupado && !previa} disabled={!codigo || percentual <= 0}>Ver prévia</Button>
          <Button onClick={() => void emitir()} loading={ocupado && !!previa} disabled={!previa}>Emitir</Button>
        </Group>
      </Stack>
    </Modal>
  )
}
