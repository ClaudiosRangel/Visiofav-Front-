'use client'

/**
 * DIFAL (alíquota interna e FCP por UF de destino — padrão 2026, editável) e tabela do IBPT
 * (valor aproximado dos tributos, Lei 12.741). Ambos só valem para venda a consumidor final.
 */
import { useEffect, useState } from 'react'
import { Accordion, Alert, Button, FileButton, Group, NumberInput, SimpleGrid, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

type Tabela = Record<string, { interna: number; fcp: number }>
interface ResumoIbpt { total: number; versao: string | null; vigenciaFim: string | null; fonte: string | null }

export default function DifalIbpt() {
  const [tabela, setTabela] = useState<Tabela>({})
  const [padrao, setPadrao] = useState<{ interna: Record<string, number>; fcp: Record<string, number> }>({ interna: {}, fcp: {} })
  const [salvando, setSalvando] = useState(false)
  const [ibpt, setIbpt] = useState<ResumoIbpt | null>(null)
  const [importando, setImportando] = useState(false)

  const carregar = () => {
    api.get('/fiscal/cadastros/difal').then(({ data }) => { setTabela(data.tabela ?? {}); setPadrao(data.padrao ?? { interna: {}, fcp: {} }) }).catch(() => {})
    api.get('/fiscal/cadastros/ibpt').then(({ data }) => setIbpt(data)).catch(() => setIbpt(null))
  }
  useEffect(carregar, [])

  const salvar = async () => {
    setSalvando(true)
    try {
      // Só grava o que difere do padrão.
      const ajustes: Record<string, { interna?: number; fcp?: number }> = {}
      for (const [uf, v] of Object.entries(tabela)) {
        const a: { interna?: number; fcp?: number } = {}
        if (v.interna !== padrao.interna[uf]) a.interna = v.interna
        if (v.fcp !== (padrao.fcp[uf] ?? 0)) a.fcp = v.fcp
        if (Object.keys(a).length) ajustes[uf] = a
      }
      const { data } = await api.put('/fiscal/cadastros/difal', { ajustes })
      setTabela(data.tabela)
      notifications.show({ title: 'Salvo', message: 'Tabela do DIFAL atualizada', color: 'green' })
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao salvar', color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  const importar = async (file: File | null) => {
    if (!file) return
    setImportando(true)
    try {
      const buf = await file.arrayBuffer()
      // O CSV do IBPT vem em ISO-8859-1.
      const conteudo = new TextDecoder('iso-8859-1').decode(buf)
      const { data } = await api.post('/fiscal/cadastros/ibpt/importar', { conteudo })
      notifications.show({ title: 'IBPT importado', message: `${data.importadas} NCM(s), versão ${data.versao}`, color: 'green' })
      carregar()
    } catch (err: any) {
      notifications.show({ title: 'Erro', message: err?.response?.data?.message || 'Falha ao importar', color: 'red' })
    } finally {
      setImportando(false)
    }
  }

  const set = (uf: string, campo: 'interna' | 'fcp', v: string | number) =>
    setTabela((t) => ({ ...t, [uf]: { ...t[uf], [campo]: Number(v) || 0 } }))
  const vencida = ibpt?.vigenciaFim ? new Date(ibpt.vigenciaFim) < new Date() : false

  return (
    <Accordion variant="contained" mb="sm">
      <Accordion.Item value="difal">
        <Accordion.Control>DIFAL — alíquota interna e FCP por UF de destino</Accordion.Control>
        <Accordion.Panel>
          <Stack gap="xs">
            <Text size="xs" c="dimmed">
              Usado na venda a consumidor não contribuinte de outra UF: (interna do destino − interestadual) × base, todo para a UF de destino.
              Valores padrão de 2026 (alíquota modal); FCP só onde é geral (RJ e SE). Ajuste com a contabilidade quando o produto tiver alíquota própria.
            </Text>
            <SimpleGrid cols={{ base: 3, md: 9 }} spacing={6}>
              {Object.keys(tabela).sort().map((uf) => (
                <Group key={uf} gap={4} wrap="nowrap">
                  <Text size="xs" fw={600} w={22}>{uf}</Text>
                  <NumberInput size="xs" w={62} value={tabela[uf].interna} onChange={(v) => set(uf, 'interna', v)} min={0} max={40} decimalScale={2} decimalSeparator="," aria-label={`Interna ${uf}`} />
                  <NumberInput size="xs" w={50} value={tabela[uf].fcp} onChange={(v) => set(uf, 'fcp', v)} min={0} max={10} decimalScale={2} decimalSeparator="," aria-label={`FCP ${uf}`} />
                </Group>
              ))}
            </SimpleGrid>
            <Group justify="flex-end"><Button size="xs" onClick={salvar} loading={salvando}>Salvar DIFAL</Button></Group>
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item value="ibpt">
        <Accordion.Control>Valor aproximado dos tributos (IBPT)</Accordion.Control>
        <Accordion.Panel>
          <Stack gap="xs">
            <Text size="xs" c="dimmed">
              Na venda a consumidor final a NF-e leva o valor aproximado dos tributos (Lei 12.741). Baixe o CSV da UF da empresa em
              deolhonoimposto.ibpt.org.br e importe aqui; repita a cada nova versão.
            </Text>
            {ibpt && ibpt.total > 0 ? (
              <Text size="sm">{ibpt.total} NCM(s) · versão {ibpt.versao ?? '—'} · vigente até {ibpt.vigenciaFim ? new Date(ibpt.vigenciaFim).toLocaleDateString('pt-BR') : '—'}</Text>
            ) : (
              <Text size="sm" c="dimmed">Tabela ainda não importada.</Text>
            )}
            {vencida && <Alert color="yellow" variant="light">A tabela importada está vencida. Importe a versão atual.</Alert>}
            <Group justify="flex-end">
              <FileButton onChange={importar} accept=".csv,text/csv">
                {(props) => <Button size="xs" variant="light" loading={importando} {...props}>Importar CSV do IBPT</Button>}
              </FileButton>
            </Group>
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  )
}
