'use client'

/** Natureza usada na venda (NF-e do pedido) e dados da exportação direta (UF e local de embarque). */
import { useEffect, useState } from 'react'
import { Button, Group, Paper, Select, Text, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

interface Cfg { naturezaVendaId: string; ufEmbarque: string; localEmbarque: string; localDespacho: string }
const VAZIA: Cfg = { naturezaVendaId: '', ufEmbarque: '', localEmbarque: '', localDespacho: '' }

export default function ConfiguracaoNaturezas() {
  const [cfg, setCfg] = useState<Cfg>(VAZIA)
  const [naturezas, setNaturezas] = useState<Array<{ value: string; label: string }>>([])
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    api.get('/fiscal/cadastros/natureza-operacao-configuracao').then(({ data }) => setCfg({ ...VAZIA, ...data })).catch(() => {})
    api
      .get('/fiscal/cadastros/natureza-operacao', { params: { pageSize: 100 } })
      .then(({ data }) => {
        const lista = (data?.data ?? []) as Array<{ id: string; descricao: string; usaCenarioFiscal?: boolean }>
        setNaturezas(lista.filter((n) => n.usaCenarioFiscal).map((n) => ({ value: n.id, label: n.descricao })))
      })
      .catch(() => setNaturezas([]))
  }, [])

  const salvar = async () => {
    setSalvando(true)
    try {
      await api.put('/fiscal/cadastros/natureza-operacao-configuracao', cfg)
      notifications.show({ title: 'Salvo', message: 'Configuração atualizada', color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar', color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Paper withBorder p="sm" radius="md" mb="sm">
      <Text fw={600} size="sm" mb="xs">Configuração</Text>
      <Group align="flex-end" gap="sm" wrap="wrap">
        <Select
          w={320}
          label="Natureza usada na NF-e de venda"
          description="Só aparecem as naturezas com o cálculo ligado. Vazio = a 1ª natureza de venda ligada."
          data={naturezas}
          value={cfg.naturezaVendaId || null}
          onChange={(v) => setCfg({ ...cfg, naturezaVendaId: v ?? '' })}
          clearable
        />
        <TextInput w={110} label="UF de embarque" description="Exportação" maxLength={2} value={cfg.ufEmbarque}
          onChange={(e) => setCfg({ ...cfg, ufEmbarque: e.currentTarget.value.toUpperCase() })} />
        <TextInput w={260} label="Local de embarque" description="Porto, aeroporto ou fronteira" maxLength={60} value={cfg.localEmbarque}
          onChange={(e) => setCfg({ ...cfg, localEmbarque: e.currentTarget.value })} />
        <TextInput w={220} label="Local de despacho" description="Opcional" maxLength={60} value={cfg.localDespacho}
          onChange={(e) => setCfg({ ...cfg, localDespacho: e.currentTarget.value })} />
        <Button onClick={salvar} loading={salvando}>Salvar</Button>
      </Group>
    </Paper>
  )
}
