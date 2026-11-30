'use client'

/**
 * Créditos de IBS/CBS nas compras (Reforma Tributária, Fase 5.1).
 * Lista, por competência, o crédito de cada item das NF-e de compra (lidas dos XMLs importados ou baixados da
 * SEFAZ). Em 2026 os valores são informativos; de 2027 em diante o crédito aguarda o pagamento do imposto pelo
 * fornecedor. Itens de uso ou consumo pessoal podem ser marcados como "sem direito".
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Badge, Button, Card, Group, Loader, Modal, Paper, Select, SimpleGrid, Stack, Table, Tabs, Text, TextInput, Tooltip } from '@mantine/core'
import { LiberacaoCreditos } from './LiberacaoCreditos'
import { IconAlertCircle, IconRefresh } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

type Status = 'INFORMATIVO' | 'A_CONFIRMAR' | 'LIBERADO' | 'SEM_DESTAQUE' | 'SEM_DIREITO'
interface Credito {
  id: string
  chaveAcesso: string
  emitenteCnpj: string
  emitenteRazao: string
  dataEmissao: string
  nItem: number
  descricao: string
  ncm: string | null
  cfop: string | null
  cst: string
  cClassTrib: string
  valorBase: number
  valorIbsUf: number
  valorIbsMun: number
  valorCbs: number
  status: Status
  motivo: string | null
  competencia?: string
  liberacaoModo?: string | null
  liberadoEm?: string | null
  competenciaApropriacao?: string | null
}

const MODO_TEXTO: Record<string, string> = {
  PAGAMENTO_FORNECEDOR: 'pagamento pelo fornecedor',
  SPLIT_PAYMENT: 'split payment',
  RECOLHIMENTO_ADQUIRENTE: 'recolhimento pela empresa',
  COMPENSACAO: 'compensação do fornecedor',
  RESPONSAVEL: 'pagamento por responsável',
}

function dicaItem(c: Credito, padrao: string) {
  if (c.status === 'LIBERADO' && c.liberadoEm) {
    const modo = MODO_TEXTO[c.liberacaoModo ?? ''] ?? c.liberacaoModo ?? ''
    return `Liberado em ${new Date(c.liberadoEm).toLocaleDateString('pt-BR')} (${modo}); entra na apuração de ${c.competenciaApropriacao ?? c.competencia}`
  }
  return c.motivo || padrao
}
interface Resposta {
  competencia: string
  resumo: {
    itens: number
    valorBase: number
    valorIbs: number
    valorCbs: number
    porStatus: Record<Status, { itens: number; valorIbs: number; valorCbs: number }>
  }
  itens: Credito[]
  sincronizacao?: { notasLidas: number; notasIgnoradas: number; itensGravados: number }
}

const ROTULO: Record<Status, { texto: string; cor: string; dica: string }> = {
  INFORMATIVO: { texto: 'Informativo (2026)', cor: 'gray', dica: 'Ano de teste: o valor não é cobrado nem gera crédito efetivo.' },
  A_CONFIRMAR: { texto: 'Aguarda pagamento', cor: 'yellow', dica: 'O crédito só vale depois que o imposto do fornecedor for pago (LC 214, arts. 47 e 48).' },
  LIBERADO: { texto: 'Liberado', cor: 'green', dica: 'Crédito disponível para abater o IBS/CBS das vendas.' },
  SEM_DESTAQUE: { texto: 'Sem destaque', cor: 'orange', dica: 'O fornecedor não informou IBS/CBS no item.' },
  SEM_DIREITO: { texto: 'Sem direito', cor: 'red', dica: 'Marcado como sem direito a crédito (ex.: uso ou consumo pessoal).' },
}

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const competenciaAtual = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function CreditosIbsCbsPage() {
  const [competencia, setCompetencia] = useState(competenciaAtual())
  const [status, setStatus] = useState<Status | null>(null)
  const [dados, setDados] = useState<Resposta | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [filtro, setFiltro] = useState('')
  const [marcando, setMarcando] = useState<Credito | null>(null)
  const [motivo, setMotivo] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.get<Resposta>('/fiscal/reforma-tributaria/creditos', { params: { competencia, status: status ?? undefined } })
      setDados(data)
      if (data.sincronizacao && data.sincronizacao.itensGravados > 0) {
        notifications.show({ title: 'Notas de compra lidas', message: `${data.sincronizacao.notasLidas} nota(s) novas, ${data.sincronizacao.itensGravados} item(ns)`, color: 'blue' })
      }
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível carregar os créditos')
    } finally {
      setCarregando(false)
    }
  }, [competencia, status])

  useEffect(() => {
    if (/^\d{4}-\d{2}$/.test(competencia)) void carregar()
  }, [carregar, competencia])

  const itens = useMemo(() => {
    const t = filtro.trim().toLowerCase()
    if (!dados) return []
    if (!t) return dados.itens
    return dados.itens.filter((i) => `${i.emitenteRazao} ${i.emitenteCnpj} ${i.descricao} ${i.chaveAcesso}`.toLowerCase().includes(t))
  }, [dados, filtro])

  const alternarDireito = async (c: Credito, semDireito: boolean, mot?: string) => {
    try {
      await api.patch(`/fiscal/reforma-tributaria/creditos/${c.id}`, { semDireito, motivo: mot ?? null })
      setMarcando(null)
      setMotivo('')
      await carregar()
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao atualizar', color: 'red' })
    }
  }

  const desfazerLiberacao = async (c: Credito) => {
    try {
      await api.post(`/fiscal/reforma-tributaria/creditos/nota/${c.chaveAcesso}/reverter`)
      notifications.show({ title: 'Liberação desfeita', message: 'Os créditos da nota voltaram a aguardar pagamento', color: 'blue' })
      await carregar()
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao desfazer', color: 'red' })
    }
  }

  const r = dados?.resumo
  return (
    <Stack gap="md">
      <div>
        <Text size="xs" c="dimmed">Fiscal / Obrigações / Créditos IBS/CBS</Text>
        <Text size="xl" fw={600}>Créditos de IBS/CBS nas compras</Text>
      </div>

      <Group align="flex-end">
        <TextInput label="Competência" placeholder="AAAA-MM" value={competencia} onChange={(e) => setCompetencia(e.currentTarget.value)} w={130} />
        <Select
          label="Situação"
          placeholder="Todas"
          clearable
          w={200}
          value={status}
          onChange={(v) => setStatus((v as Status) || null)}
          data={(Object.keys(ROTULO) as Status[]).map((s) => ({ value: s, label: ROTULO[s].texto }))}
        />
        <TextInput label="Buscar" placeholder="Fornecedor, produto ou chave" value={filtro} onChange={(e) => setFiltro(e.currentTarget.value)} w={280} />
        <Button leftSection={<IconRefresh size={16} />} variant="light" onClick={() => void carregar()} loading={carregando}>Atualizar</Button>
      </Group>

      {erro && <Alert color="red" icon={<IconAlertCircle size={16} />}>{erro}</Alert>}

      {r && (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
          <Card withBorder><Text size="xs" c="dimmed">Itens</Text><Text fw={700} size="lg">{r.itens}</Text></Card>
          <Card withBorder><Text size="xs" c="dimmed">Base de cálculo</Text><Text fw={700} size="lg">{moeda(r.valorBase)}</Text></Card>
          <Card withBorder><Text size="xs" c="dimmed">IBS destacado</Text><Text fw={700} size="lg">{moeda(r.valorIbs)}</Text></Card>
          <Card withBorder><Text size="xs" c="dimmed">CBS destacada</Text><Text fw={700} size="lg">{moeda(r.valorCbs)}</Text></Card>
        </SimpleGrid>
      )}

      {r && (
        <Group gap="xs">
          {(Object.keys(ROTULO) as Status[]).filter((s) => r.porStatus[s].itens > 0).map((s) => (
            <Tooltip key={s} label={ROTULO[s].dica} multiline w={280}>
              <Badge color={ROTULO[s].cor} variant="light" size="lg">
                {ROTULO[s].texto}: {r.porStatus[s].itens} · IBS {moeda(r.porStatus[s].valorIbs)} · CBS {moeda(r.porStatus[s].valorCbs)}
              </Badge>
            </Tooltip>
          ))}
        </Group>
      )}

      <Tabs defaultValue="itens" keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="itens">Itens da competência</Tabs.Tab>
          <Tabs.Tab value="liberacao">Aguardando pagamento do fornecedor</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="liberacao" pt="sm">
          <LiberacaoCreditos onAlterado={() => void carregar()} />
        </Tabs.Panel>
        <Tabs.Panel value="itens" pt="sm">
      <Paper withBorder p="sm">
        {carregando && !dados ? (
          <Group><Loader size="sm" /><Text size="sm">Lendo as notas de compra…</Text></Group>
        ) : itens.length === 0 ? (
          <Text size="sm" c="dimmed">Nenhuma nota de compra com itens nesta competência. As notas entram pela Importação XML ou pelas Notas do Fornecedor (DFe).</Text>
        ) : (
          <Table.ScrollContainer minWidth={1100}>
            <Table striped highlightOnHover verticalSpacing={4}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Emissão</Table.Th>
                  <Table.Th>Fornecedor</Table.Th>
                  <Table.Th>Item</Table.Th>
                  <Table.Th>CFOP</Table.Th>
                  <Table.Th>CST / Class.</Table.Th>
                  <Table.Th ta="right">Base</Table.Th>
                  <Table.Th ta="right">IBS</Table.Th>
                  <Table.Th ta="right">CBS</Table.Th>
                  <Table.Th>Situação</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {itens.map((c) => (
                  <Table.Tr key={c.id}>
                    <Table.Td>{new Date(c.dataEmissao).toLocaleDateString('pt-BR')}</Table.Td>
                    <Table.Td><Text size="sm" lineClamp={1}>{c.emitenteRazao}</Text><Text size="xs" c="dimmed">{c.emitenteCnpj}</Text></Table.Td>
                    <Table.Td><Text size="sm" lineClamp={1}>{c.nItem}. {c.descricao}</Text></Table.Td>
                    <Table.Td>{c.cfop ?? '—'}</Table.Td>
                    <Table.Td>{c.cst} / {c.cClassTrib}</Table.Td>
                    <Table.Td ta="right">{moeda(c.valorBase)}</Table.Td>
                    <Table.Td ta="right">{moeda(c.valorIbsUf + c.valorIbsMun)}</Table.Td>
                    <Table.Td ta="right">{moeda(c.valorCbs)}</Table.Td>
                    <Table.Td>
                      <Tooltip label={dicaItem(c, ROTULO[c.status].dica)} multiline w={260}>
                        <Badge color={ROTULO[c.status].cor} variant="light">{ROTULO[c.status].texto}</Badge>
                      </Tooltip>
                    </Table.Td>
                    <Table.Td>
                      {c.status === 'LIBERADO' && c.liberadoEm ? (
                        <Button size="compact-xs" variant="subtle" onClick={() => void desfazerLiberacao(c)}>Desfazer</Button>
                      ) : c.status === 'SEM_DIREITO' ? (
                        <Button size="compact-xs" variant="subtle" onClick={() => void alternarDireito(c, false)}>Reativar</Button>
                      ) : c.status !== 'SEM_DESTAQUE' ? (
                        <Button size="compact-xs" variant="subtle" color="red" onClick={() => { setMarcando(c); setMotivo('') }}>Sem direito</Button>
                      ) : null}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Paper>
        </Tabs.Panel>
      </Tabs>

      <Modal opened={!!marcando} onClose={() => setMarcando(null)} title="Marcar item sem direito a crédito">
        <Stack>
          <Text size="sm">{marcando?.descricao}</Text>
          <TextInput label="Motivo" placeholder="Ex.: uso ou consumo pessoal" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setMarcando(null)}>Cancelar</Button>
            <Button color="red" disabled={motivo.trim().length < 5} onClick={() => marcando && void alternarDireito(marcando, true, motivo)}>Confirmar</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
