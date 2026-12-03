'use client'
/**
 * Apuração mensal de IBS/CBS (Reforma Tributária, Fase 5.2).
 * Débitos das notas emitidas − créditos das compras, separado por tributo (LC 214, art. 45). A competência
 * aberta é calculada na hora; o fechamento grava os valores e transporta o saldo a recuperar. O pedido de
 * ressarcimento (art. 39) é informado no fechamento.
 */
import { useCallback, useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, Checkbox, Group, Loader, Modal, NumberInput, Paper, Select, SimpleGrid, Stack, Table, Tabs, Text, TextInput } from '@mantine/core'
import { ConferenciaFisco } from './ConferenciaFisco'
import { NaoPagoFisco } from './NaoPagoFisco'
import { IconAlertCircle, IconLock, IconLockOpen, IconRefresh } from '@tabler/icons-react'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

interface Tributo {
  debito: number
  estorno: number
  credito: number
  saldoAnterior: number
  saldo: number
  aPagar: number
  saldoCredor: number
  ressarcimento: number
  saldoTransportar: number
  compensacaoPisCofins?: number
}
interface Documento {
  chaveAcesso: string
  modelo: '55' | '65' | '57'
  numero: number | null
  origem: 'VIZOR' | 'XML_IMPORTADO'
  tipo: 'DEBITO' | 'ESTORNO'
  dataEmissao: string
  destinatario: string | null
  valorBase: number
  valorIbs: number
  valorCbs: number
}
interface Apuracao {
  competencia: string
  status: 'ABERTA' | 'FECHADA'
  resultado: { informativo: boolean; ibs: Tributo; cbs: Tributo }
  creditosPendentes: { ibs: number; cbs: number }
  saldoAnteriorOrigem: string | null
  ressarcimento: { enquadramento: string; data: string; limiteAnalise: string } | null
  fechadoEm: string | null
  saldoPisCofins?: { informado: boolean; valor: number; referencia: string | null; utilizado: number; disponivel: number }
  documentos: Documento[]
  avisos: string[]
}

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const MODELO: Record<string, string> = { '55': 'NF-e', '65': 'NFC-e', '57': 'CT-e' }
const ENQ = [
  { value: 'CONFORMIDADE', label: 'Programa de conformidade (30 dias)' },
  { value: 'ART40', label: 'Ativo imobilizado ou até 150% da média (60 dias)' },
  { value: 'DEMAIS', label: 'Demais casos (180 dias)' },
]
const competenciaAtual = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function CardTributo({ nome, t, pendente }: { nome: string; t: Tributo; pendente: number }) {
  const linha = (rotulo: string, valor: number, sinal = '') => (
    <Group justify="space-between">
      <Text size="sm" c="dimmed">{rotulo}</Text>
      <Text size="sm">{sinal}{moeda(valor)}</Text>
    </Group>
  )
  return (
    <Card withBorder>
      <Text fw={700} mb="xs">{nome}</Text>
      <Stack gap={4}>
        {linha('Débitos das saídas', t.debito)}
        {linha('Estornos (devoluções)', t.estorno, '− ')}
        {linha('Créditos das compras', t.credito, '− ')}
        {linha('Saldo anterior a recuperar', t.saldoAnterior, '− ')}
        <Group justify="space-between" mt={6}>
          <Text fw={600}>{t.aPagar > 0 ? 'A pagar' : 'Saldo a recuperar'}</Text>
          <Text fw={700} c={t.aPagar > 0 ? 'red' : 'green'}>{moeda(t.aPagar > 0 ? t.aPagar : t.saldoCredor)}</Text>
        </Group>
        {(t.compensacaoPisCofins ?? 0) > 0 && linha('Pago com saldo de PIS/Cofins (já descontado)', t.compensacaoPisCofins ?? 0)}
        {t.ressarcimento > 0 && linha('Ressarcimento pedido', t.ressarcimento)}
        {t.saldoTransportar > 0 && linha('Saldo para a próxima competência', t.saldoTransportar)}
        {pendente > 0 && <Text size="xs" c="yellow.8">Créditos aguardando pagamento do fornecedor: {moeda(pendente)}</Text>}
      </Stack>
    </Card>
  )
}

export default function ApuracaoIbsCbsPage() {
  const [competencia, setCompetencia] = useState(competenciaAtual())
  const [homolog, setHomolog] = useState(false)
  const [dados, setDados] = useState<Apuracao | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [fechando, setFechando] = useState(false)
  const [ressIbs, setRessIbs] = useState<number>(0)
  const [ressCbs, setRessCbs] = useState<number>(0)
  const [enq, setEnq] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [compPis, setCompPis] = useState<number>(0)
  const [editSaldo, setEditSaldo] = useState(false)
  const [saldoValor, setSaldoValor] = useState<number>(0)
  const [saldoRef, setSaldoRef] = useState('')

  const salvarSaldo = async () => {
    try {
      await api.put('/fiscal/reforma-tributaria/saldo-pis-cofins', { valor: saldoValor, referencia: saldoRef || null })
      notifications.show({ title: 'Saldo de PIS/Cofins gravado', message: '', color: 'green' })
      setEditSaldo(false)
      await carregar()
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao gravar', color: 'red' })
    }
  }

  const carregar = useCallback(async () => {
    if (!/^\d{4}-\d{2}$/.test(competencia)) return
    setCarregando(true)
    setErro(null)
    try {
      const { data } = await api.get<Apuracao>(`/fiscal/reforma-tributaria/apuracao/${competencia}`, { params: { incluirHomologacao: homolog ? 'true' : undefined } })
      setDados(data)
    } catch (e: any) {
      setErro(e?.response?.data?.message || 'Não foi possível calcular a apuração')
    } finally {
      setCarregando(false)
    }
  }, [competencia, homolog])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const fechar = async () => {
    setSalvando(true)
    try {
      const temRess = ressIbs > 0 || ressCbs > 0
      const { data } = await api.post<Apuracao>(`/fiscal/reforma-tributaria/apuracao/${competencia}/fechar`, {
        ...(temRess ? { ressarcimento: { ibs: ressIbs, cbs: ressCbs }, enquadramento: enq } : {}),
        ...(compPis > 0 ? { compensacaoPisCofins: compPis } : {}),
      })
      setDados(data)
      setFechando(false)
      notifications.show({ title: 'Apuração fechada', message: `Competência ${competencia}`, color: 'green' })
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao fechar', color: 'red' })
    } finally {
      setSalvando(false)
    }
  }

  const reabrir = async () => {
    try {
      const { data } = await api.post<Apuracao>(`/fiscal/reforma-tributaria/apuracao/${competencia}/reabrir`)
      setDados(data)
      notifications.show({ title: 'Apuração reaberta', message: `Competência ${competencia}`, color: 'blue' })
    } catch (e: any) {
      notifications.show({ title: 'Erro', message: e?.response?.data?.message || 'Falha ao reabrir', color: 'red' })
    }
  }

  const r = dados?.resultado
  const podeRessarcir = !!r && !r.informativo && (r.ibs.saldoCredor > 0 || r.cbs.saldoCredor > 0)
  const ressInvalido = (ressIbs > 0 || ressCbs > 0) && !enq

  return (
    <Stack gap="md">
      <div>
        <Text size="xs" c="dimmed">Fiscal / Obrigações / Apuração IBS/CBS</Text>
        <Text size="xl" fw={600}>Apuração mensal de IBS e CBS</Text>
      </div>

      <Group align="flex-end">
        <TextInput label="Competência" placeholder="AAAA-MM" value={competencia} onChange={(e) => setCompetencia(e.currentTarget.value)} w={130} />
        <Checkbox label="Incluir homologação (conferência)" checked={homolog} onChange={(e) => setHomolog(e.currentTarget.checked)} mb={6} />
        <Button leftSection={<IconRefresh size={16} />} variant="light" onClick={() => void carregar()} loading={carregando}>Atualizar</Button>
        {dados?.status === 'ABERTA' && (
          <Button leftSection={<IconLock size={16} />} disabled={homolog} onClick={() => { setRessIbs(0); setRessCbs(0); setEnq(null); setCompPis(0); setFechando(true) }}>
            Fechar competência
          </Button>
        )}
        {dados?.status === 'FECHADA' && (
          <Button leftSection={<IconLockOpen size={16} />} variant="default" onClick={() => void reabrir()}>Reabrir</Button>
        )}
      </Group>

      {erro && <Alert color="red" icon={<IconAlertCircle size={16} />}>{erro}</Alert>}

      <Tabs defaultValue="apuracao" keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="apuracao">Apuração</Tabs.Tab>
          <Tabs.Tab value="conferencia">Conferência com a Receita (CBS)</Tabs.Tab>
          <Tabs.Tab value="nao-pago">O que não foi pago</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="conferencia" pt="sm">
          <ConferenciaFisco competencia={competencia} />
        </Tabs.Panel>
        <Tabs.Panel value="nao-pago" pt="sm">
          <NaoPagoFisco competencia={competencia} />
        </Tabs.Panel>
        <Tabs.Panel value="apuracao" pt="sm">
        <Stack gap="md">
      {dados && (
        <Group gap="xs">
          <Badge color={dados.status === 'FECHADA' ? 'green' : 'gray'} variant="light" size="lg">
            {dados.status === 'FECHADA' ? `Fechada em ${new Date(dados.fechadoEm!).toLocaleDateString('pt-BR')}` : 'Aberta'}
          </Badge>
          {r?.informativo && <Badge color="blue" variant="light" size="lg">Informativa (ano de teste)</Badge>}
          {dados.saldoAnteriorOrigem && <Badge variant="light" size="lg">Saldo anterior de {dados.saldoAnteriorOrigem}</Badge>}
          {dados.ressarcimento && (
            <Badge color="violet" variant="light" size="lg">
              Ressarcimento pedido · análise até {new Date(dados.ressarcimento.limiteAnalise).toLocaleDateString('pt-BR')}
            </Badge>
          )}
        </Group>
      )}

      {dados?.avisos.map((a) => (
        <Alert key={a} color="yellow" variant="light">{a}</Alert>
      ))}

      {dados?.saldoPisCofins && (
        <Paper withBorder p="sm">
          <Group justify="space-between" align="flex-start">
            <div>
              <Text fw={600}>Saldo credor de PIS/Cofins até 2026</Text>
              <Text size="xs" c="dimmed">
                Saldo registrado na EFD-Contribuições de dezembro/2026. De 2027 em diante pode pagar a CBS (LC 214, art. 378); não abate o IBS.
              </Text>
              {dados.saldoPisCofins.informado ? (
                <Text size="sm" mt={4}>
                  Informado {moeda(dados.saldoPisCofins.valor)} · usado {moeda(dados.saldoPisCofins.utilizado)} · <b>disponível {moeda(dados.saldoPisCofins.disponivel)}</b>
                  {dados.saldoPisCofins.referencia ? ` · ${dados.saldoPisCofins.referencia}` : ''}
                </Text>
              ) : (
                <Text size="sm" mt={4} c="dimmed">Não informado.</Text>
              )}
            </div>
            <Button size="xs" variant="light" onClick={() => { setSaldoValor(dados.saldoPisCofins?.valor ?? 0); setSaldoRef(dados.saldoPisCofins?.referencia ?? ''); setEditSaldo(true) }}>
              {dados.saldoPisCofins.informado ? 'Alterar saldo' : 'Informar saldo'}
            </Button>
          </Group>
        </Paper>
      )}

      {r && dados && (
        <SimpleGrid cols={{ base: 1, md: 2 }}>
          <CardTributo nome="IBS (estadual + municipal)" t={r.ibs} pendente={dados.creditosPendentes.ibs} />
          <CardTributo nome="CBS (federal)" t={r.cbs} pendente={dados.creditosPendentes.cbs} />
        </SimpleGrid>
      )}

      <Paper withBorder p="sm">
        <Text fw={600} mb="xs">Documentos emitidos na competência</Text>
        {carregando && !dados ? (
          <Group><Loader size="sm" /><Text size="sm">Calculando…</Text></Group>
        ) : !dados || dados.documentos.length === 0 ? (
          <Text size="sm" c="dimmed">Nenhum documento autorizado com IBS/CBS nesta competência.</Text>
        ) : (
          <Table.ScrollContainer minWidth={900}>
            <Table striped highlightOnHover verticalSpacing={4}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Emissão</Table.Th>
                  <Table.Th>Documento</Table.Th>
                  <Table.Th>Destinatário</Table.Th>
                  <Table.Th>Tipo</Table.Th>
                  <Table.Th ta="right">Base</Table.Th>
                  <Table.Th ta="right">IBS</Table.Th>
                  <Table.Th ta="right">CBS</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {dados.documentos.map((d) => (
                  <Table.Tr key={d.chaveAcesso}>
                    <Table.Td>{new Date(d.dataEmissao).toLocaleDateString('pt-BR')}</Table.Td>
                    <Table.Td>
                      <Text size="sm">{MODELO[d.modelo]} {d.numero ?? ''}</Text>
                      {d.origem === 'XML_IMPORTADO' && <Text size="xs" c="dimmed">XML importado</Text>}
                    </Table.Td>
                    <Table.Td><Text size="sm" lineClamp={1}>{d.destinatario ?? '—'}</Text></Table.Td>
                    <Table.Td>
                      <Badge color={d.tipo === 'DEBITO' ? 'red' : 'teal'} variant="light">{d.tipo === 'DEBITO' ? 'Débito' : 'Estorno'}</Badge>
                    </Table.Td>
                    <Table.Td ta="right">{moeda(d.valorBase)}</Table.Td>
                    <Table.Td ta="right">{moeda(d.valorIbs)}</Table.Td>
                    <Table.Td ta="right">{moeda(d.valorCbs)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Paper>
        </Stack>
        </Tabs.Panel>
      </Tabs>

      <Modal opened={fechando} onClose={() => setFechando(false)} title={`Fechar competência ${competencia}`}>
        <Stack>
          <Text size="sm">Os valores ficam gravados e o saldo a recuperar passa para a próxima competência.</Text>
          {podeRessarcir && r && (
            <>
              <Text size="sm" fw={600}>Pedido de ressarcimento (opcional)</Text>
              <NumberInput label={`IBS (até ${moeda(r.ibs.saldoCredor)})`} min={0} max={r.ibs.saldoCredor} decimalScale={2} decimalSeparator="," thousandSeparator="." value={ressIbs} onChange={(v) => setRessIbs(Number(v) || 0)} />
              <NumberInput label={`CBS (até ${moeda(r.cbs.saldoCredor)})`} min={0} max={r.cbs.saldoCredor} decimalScale={2} decimalSeparator="," thousandSeparator="." value={ressCbs} onChange={(v) => setRessCbs(Number(v) || 0)} />
              <Select label="Enquadramento do pedido" placeholder="Selecione" data={ENQ} value={enq} onChange={setEnq} />
              <Text size="xs" c="dimmed">Sem manifestação do Fisco no prazo, o ressarcimento é pago em até 15 dias.</Text>
            </>
          )}
          {r && !r.informativo && r.cbs.aPagar > 0 && (dados?.saldoPisCofins?.disponivel ?? 0) > 0 && (
            <NumberInput
              label={`Pagar CBS com saldo de PIS/Cofins (até ${moeda(Math.min(r.cbs.aPagar, dados!.saldoPisCofins!.disponivel))})`}
              min={0}
              max={Math.min(r.cbs.aPagar, dados!.saldoPisCofins!.disponivel)}
              decimalScale={2}
              decimalSeparator=","
              thousandSeparator="."
              value={compPis}
              onChange={(v) => setCompPis(Number(v) || 0)}
            />
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setFechando(false)}>Cancelar</Button>
            <Button onClick={() => void fechar()} loading={salvando} disabled={ressInvalido}>Fechar</Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={editSaldo} onClose={() => setEditSaldo(false)} title="Saldo credor de PIS/Cofins até 2026">
        <Stack>
          <Text size="sm">Informe o saldo (PIS + Cofins) registrado na EFD-Contribuições de dezembro/2026. Só esse saldo pode compensar a CBS.</Text>
          <NumberInput label="Saldo (R$)" min={0} decimalScale={2} decimalSeparator="," thousandSeparator="." value={saldoValor} onChange={(v) => setSaldoValor(Number(v) || 0)} />
          <TextInput label="Referência" placeholder="ex.: EFD-Contribuições 12/2026, recibo nº…" maxLength={120} value={saldoRef} onChange={(e) => setSaldoRef(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setEditSaldo(false)}>Cancelar</Button>
            <Button onClick={() => void salvarSaldo()}>Gravar</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
