'use client'

import { useEffect, useState } from 'react'
import { Modal, Tabs, Stack, Select, NumberInput, TextInput, Textarea, Button, Group, Alert, Text, SegmentedControl, SimpleGrid } from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { notifications } from '@mantine/notifications'
import { IconArrowDownCircle, IconArrowUpCircle, IconArrowsExchange, IconClipboardCheck, IconInfoCircle } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { brl4, msgErro, qtd, type LocalRef } from '../_lib'
import { OpSelect, ProdutoSelect, type ProdutoOpcao } from './Seletores'

type Aba = 'entrada' | 'saida' | 'transferencia' | 'ajuste'

export function LancamentoModal({
  opened,
  onClose,
  onDone,
  locais,
  abaInicial = 'entrada',
  produtoInicial,
}: {
  opened: boolean
  onClose: () => void
  onDone: () => void
  locais: LocalRef[]
  abaInicial?: Aba
  produtoInicial?: { id: string; codigo: string; nome: string } | null
}) {
  const [aba, setAba] = useState<Aba>(abaInicial)
  const [salvando, setSalvando] = useState(false)
  const [localId, setLocalId] = useState<string | null>(null)
  const [destinoId, setDestinoId] = useState<string | null>(null)
  const [produtoId, setProdutoId] = useState<string | null>(null)
  const [produto, setProduto] = useState<ProdutoOpcao | null>(null)
  const [quantidade, setQuantidade] = useState<number | string>('')
  const [custo, setCusto] = useState<number | string>('')
  const [lote, setLote] = useState('')
  const [validade, setValidade] = useState<Date | null>(null)
  const [documento, setDocumento] = useState('')
  const [fornecedor, setFornecedor] = useState('')
  const [tipoEntrada, setTipoEntrada] = useState('ENTRADA_COMPRA')
  const [motivo, setMotivo] = useState('CONSUMO')
  const [opId, setOpId] = useState<string | null>(null)
  const [setor, setSetor] = useState('')
  const [solicitante, setSolicitante] = useState('')
  const [obs, setObs] = useState('')

  useEffect(() => {
    if (!opened) return
    setAba(abaInicial)
    setProdutoId(produtoInicial?.id ?? null)
    setProduto(null)
    setQuantidade(''); setCusto(''); setLote(''); setValidade(null); setDocumento(''); setFornecedor('')
    setOpId(null); setSetor(''); setSolicitante(''); setObs(''); setMotivo('CONSUMO'); setTipoEntrada('ENTRADA_COMPRA')
    setLocalId((atual) => atual ?? locais[0]?.id ?? null)
  }, [opened, abaInicial, produtoInicial?.id, locais.length])

  const dataLocais = locais.map((l) => ({ value: l.id, label: `${l.codigo} — ${l.nome}` }))
  const q = Number(quantidade) || 0

  async function enviar() {
    setSalvando(true)
    try {
      if (aba === 'entrada') {
        await api.post('/almoxarifado/movimentos/entrada', {
          localId, produtoId, quantidade: q, tipo: tipoEntrada,
          custoUnitario: custo === '' ? null : Number(custo),
          lote: lote || null, validade: validade ? validade.toISOString() : null,
          documento: documento || null, fornecedorNome: fornecedor || null, observacao: obs || null,
        })
      } else if (aba === 'saida') {
        await api.post('/almoxarifado/movimentos/saida', {
          localId, produtoId, quantidade: q, motivo,
          ordemProducaoId: opId, setor: setor || null, solicitanteNome: solicitante || null, observacao: obs || null,
        })
      } else if (aba === 'transferencia') {
        await api.post('/almoxarifado/movimentos/transferencia', { origemId: localId, destinoId, produtoId, quantidade: q, observacao: obs || null })
      } else {
        await api.post('/almoxarifado/movimentos/ajuste', { localId, produtoId, quantidadeContada: Number(quantidade), observacao: obs })
      }
      notifications.show({ title: 'Lançamento registrado', message: 'O saldo e o histórico foram atualizados.', color: 'teal' })
      onDone()
      onClose()
    } catch (e) {
      notifications.show({ title: 'Não foi possível lançar', message: msgErro(e), color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  const pronto =
    !!localId && !!produtoId && quantidade !== '' &&
    (aba === 'ajuste' ? Number(quantidade) >= 0 && obs.trim().length >= 5 : q > 0) &&
    (aba !== 'transferencia' || (!!destinoId && destinoId !== localId))

  return (
    <Modal opened={opened} onClose={onClose} title="Novo lançamento" size="lg" centered>
      <Tabs value={aba} onChange={(v) => setAba((v as Aba) ?? 'entrada')}>
        <Tabs.List grow mb="md">
          <Tabs.Tab value="entrada" leftSection={<IconArrowDownCircle size={16} />}>Entrada</Tabs.Tab>
          <Tabs.Tab value="saida" leftSection={<IconArrowUpCircle size={16} />}>Saída</Tabs.Tab>
          <Tabs.Tab value="transferencia" leftSection={<IconArrowsExchange size={16} />}>Transferência</Tabs.Tab>
          <Tabs.Tab value="ajuste" leftSection={<IconClipboardCheck size={16} />}>Inventário</Tabs.Tab>
        </Tabs.List>

        <Stack gap="sm">
          <Select
            label={aba === 'transferencia' ? 'Local de origem' : 'Local de estoque'}
            required data={dataLocais} value={localId} onChange={setLocalId} allowDeselect={false}
          />
          {aba === 'transferencia' && (
            <Select label="Local de destino" required data={dataLocais.filter((d) => d.value !== localId)} value={destinoId} onChange={setDestinoId} />
          )}
          <ProdutoSelect
            required
            value={produtoId}
            localId={localId}
            onChange={(id, p) => { setProdutoId(id); setProduto(p) }}
          />
          {produto && (
            <Text size="xs" c="dimmed">
              Saldo {qtd(produto.saldo)} {produto.unidade} · reservado {qtd(produto.reservado)} · disponível {qtd(produto.disponivel)} · custo médio {brl4(produto.custoMedio)}
            </Text>
          )}

          <NumberInput
            label={aba === 'ajuste' ? 'Quantidade contada (física)' : 'Quantidade'}
            required min={0} decimalScale={4} thousandSeparator="." decimalSeparator=","
            value={quantidade} onChange={setQuantidade}
          />

          {aba === 'entrada' && (
            <>
              <SegmentedControl
                fullWidth value={tipoEntrada} onChange={setTipoEntrada}
                data={[
                  { value: 'ENTRADA_COMPRA', label: 'Compra' },
                  { value: 'ENTRADA_DEVOLUCAO', label: 'Devolução' },
                  { value: 'SALDO_INICIAL', label: 'Saldo inicial' },
                ]}
              />
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <NumberInput label="Custo unitário (R$)" description="Vazio = usa o custo médio atual" min={0} decimalScale={6} decimalSeparator="," thousandSeparator="." value={custo} onChange={setCusto} />
                <TextInput label="Documento / NF" value={documento} onChange={(e) => setDocumento(e.currentTarget.value)} />
                <TextInput label="Fornecedor" value={fornecedor} onChange={(e) => setFornecedor(e.currentTarget.value)} />
                <TextInput label="Lote" value={lote} onChange={(e) => setLote(e.currentTarget.value)} />
                <DateInput label="Validade" valueFormat="DD/MM/YYYY" clearable value={validade} onChange={(v) => setValidade(v ? new Date(v) : null)} />
              </SimpleGrid>
            </>
          )}

          {aba === 'saida' && (
            <>
              <SegmentedControl
                fullWidth value={motivo} onChange={setMotivo}
                data={[{ value: 'CONSUMO', label: 'Consumo' }, { value: 'PERDA', label: 'Perda / avaria' }]}
              />
              {motivo === 'CONSUMO' && (
                <>
                  <OpSelect value={opId} onChange={(id) => setOpId(id)} description="Para qual OP o material vai" />
                  <SimpleGrid cols={{ base: 1, sm: 2 }}>
                    <TextInput label="Setor / centro" placeholder="Ex.: Impressão" value={setor} onChange={(e) => setSetor(e.currentTarget.value)} />
                    <TextInput label="Quem retirou" value={solicitante} onChange={(e) => setSolicitante(e.currentTarget.value)} />
                  </SimpleGrid>
                </>
              )}
            </>
          )}

          {aba === 'ajuste' && (
            <Alert icon={<IconInfoCircle size={16} />} color="blue" variant="light">
              Informe o que foi contado. O sistema lança só a diferença em relação ao saldo atual e registra o motivo no histórico.
            </Alert>
          )}

          <Textarea
            label={aba === 'ajuste' ? 'Motivo do ajuste' : motivo === 'PERDA' && aba === 'saida' ? 'Motivo da perda' : 'Observação'}
            required={aba === 'ajuste' || (aba === 'saida' && motivo === 'PERDA')}
            minRows={2} autosize value={obs} onChange={(e) => setObs(e.currentTarget.value)}
          />
        </Stack>
      </Tabs>

      <Group justify="flex-end" mt="lg">
        <Button variant="default" onClick={onClose}>Cancelar</Button>
        <Button onClick={enviar} loading={salvando} disabled={!pronto}>Lançar</Button>
      </Group>
    </Modal>
  )
}
