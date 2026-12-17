'use client'

/**
 * Novo MDF-e. Fluxo pensado para quem fatura e despacha o caminhão:
 *   1. marca as NF-e que vão na carga (as notas autorizadas dos últimos dias);
 *   2. escolhe veículo, reboque e motorista(s) cadastrados;
 *   3. confere a prévia (o sistema aponta o que falta) e emite.
 * Carga própria (caminhão da empresa com as próprias notas) é o padrão e não
 * exige CIOT. Transporte para terceiros exige RNTRC, CIOT e pagamento do frete.
 */
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  Alert, Badge, Button, Card, Checkbox, Divider, Group, MultiSelect, NumberInput, SegmentedControl, Select, SimpleGrid, Stack, Table, Text, TextInput, Textarea, Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconAlertTriangle, IconCheck, IconTruck } from '@tabler/icons-react'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { api } from '@/lib/api'

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']
const TIPOS_CARGA = [
  ['05', 'Carga geral'], ['01', 'Granel sólido'], ['02', 'Granel líquido'], ['03', 'Frigorificada'], ['04', 'Conteinerizada'], ['06', 'Neogranel'],
  ['07', 'Perigosa (granel sólido)'], ['08', 'Perigosa (granel líquido)'], ['09', 'Perigosa (frigorificada)'], ['10', 'Perigosa (conteinerizada)'], ['11', 'Perigosa (carga geral)'],
].map(([value, label]) => ({ value, label: `${value} — ${label}` }))
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const erroMsg = (e: any) => e?.response?.data?.message ?? e?.message ?? 'Erro'

export default function NovoMdfePage() {
  useModuloGuard('FISCAL')
  useEffect(() => { document.title = 'Vizor - Fiscal - Novo MDF-e' }, [])
  const router = useRouter()

  const [dias, setDias] = useState(15)
  const notas = useQuery<any[]>({ queryKey: ['mdfe', 'notas', dias], queryFn: async () => (await api.get('/fiscal/mdfe/notas-disponiveis', { params: { dias } })).data })
  const veiculos = useQuery<any[]>({ queryKey: ['mdfe', 'veiculos'], queryFn: async () => (await api.get('/fiscal/mdfe/veiculos')).data })
  const motoristas = useQuery<any[]>({ queryKey: ['mdfe', 'motoristas'], queryFn: async () => (await api.get('/fiscal/mdfe/motoristas')).data })
  const prontidao = useQuery<{ ambiente: number; pronto: boolean; itens: Array<{ item: string; ok: boolean; detalhe?: string }> }>({
    queryKey: ['mdfe', 'prontidao'],
    queryFn: async () => (await api.get('/fiscal/mdfe/prontidao')).data,
  })

  const [selecionadas, setSelecionadas] = useState<string[]>([])
  const [tpEmit, setTpEmit] = useState<'2' | '1'>('2')
  const [veiculoId, setVeiculoId] = useState<string | null>(null)
  const [reboques, setReboques] = useState<string[]>([])
  const [motoristaIds, setMotoristaIds] = useState<string[]>([])
  const [percurso, setPercurso] = useState<string[]>([])
  const [tpCarga, setTpCarga] = useState('05')
  const [descricaoProduto, setDescricaoProduto] = useState('')
  const [peso, setPeso] = useState<number | ''>('')
  const [ciot, setCiot] = useState('')
  const [ciotDoc, setCiotDoc] = useState('')
  const [contratanteDoc, setContratanteDoc] = useState('')
  const [valorFrete, setValorFrete] = useState<number | ''>('')
  const [pix, setPix] = useState('')
  const [seguradora, setSeguradora] = useState({ nome: '', cnpj: '', apolice: '', averbacao: '' })
  const [infCpl, setInfCpl] = useState('')
  const [previa, setPrevia] = useState<{ pendencias: string[]; podeEmitir: boolean; dados: any } | null>(null)
  const [enviando, setEnviando] = useState(false)

  const tracao = (veiculos.data ?? []).filter((v) => v.status && !v.reboque)
  const listaReboques = (veiculos.data ?? []).filter((v) => v.status && v.reboque)
  const notasSel = useMemo(() => (notas.data ?? []).filter((n) => selecionadas.includes(n.id)), [notas.data, selecionadas])
  const totalValor = notasSel.reduce((s, n) => s + n.valor, 0)
  const totalPeso = notasSel.reduce((s, n) => s + n.pesoKg, 0)

  const montarEntrada = () => {
    const terceiros = tpEmit === '1'
    return {
      documentoFiscalIds: selecionadas,
      tpEmit: Number(tpEmit),
      veiculoId,
      reboqueIds: reboques,
      motoristaIds,
      ufsPercurso: percurso,
      produto: { tpCarga, ...(descricaoProduto.trim() ? { descricao: descricaoProduto.trim() } : {}) },
      ...(peso ? { pesoCargaKg: Number(peso) } : {}),
      ...(terceiros && ciot ? { ciot: [{ ciot: ciot.replace(/\D/g, ''), cpfCnpj: ciotDoc.replace(/\D/g, '') }] } : {}),
      ...(terceiros && contratanteDoc ? { contratantes: [{ cpfCnpj: contratanteDoc.replace(/\D/g, '') }] } : {}),
      ...(terceiros && valorFrete && contratanteDoc
        ? { pagamentos: [{ cpfCnpj: contratanteDoc.replace(/\D/g, ''), componentes: [{ tipo: '04', valor: Number(valorFrete) }], valorContrato: Number(valorFrete), indPag: 0, banco: { pix } }] }
        : {}),
      ...(seguradora.nome && seguradora.cnpj
        ? { seguros: [{ responsavel: 1, seguradora: { nome: seguradora.nome, cnpj: seguradora.cnpj.replace(/\D/g, '') }, apolice: seguradora.apolice || undefined, averbacoes: seguradora.averbacao ? [seguradora.averbacao] : undefined }] }
        : {}),
      ...(infCpl.trim() ? { infCpl: infCpl.trim() } : {}),
    }
  }

  const conferir = async () => {
    if (!veiculoId || !motoristaIds.length || !selecionadas.length) {
      notifications.show({ color: 'orange', message: 'Selecione as NF-e, o veículo e ao menos um motorista' })
      return
    }
    try {
      setPrevia((await api.post('/fiscal/mdfe/previa', montarEntrada())).data)
    } catch (e) {
      notifications.show({ color: 'red', message: erroMsg(e) })
    }
  }

  const emitir = async () => {
    setEnviando(true)
    try {
      const { data } = await api.post('/fiscal/mdfe/emitir', montarEntrada())
      if (data.sucesso) {
        notifications.show({ color: 'green', title: `MDF-e nº ${data.numero} autorizado`, message: `Protocolo ${data.protocolo}` })
        router.push('/fiscal/mdfe')
      } else {
        notifications.show({ color: 'red', title: `Rejeitado ${data.codigoRejeicao ?? ''}`, message: data.motivoRejeicao ?? '' })
      }
    } catch (e) {
      notifications.show({ color: 'red', message: erroMsg(e), autoClose: 10000 })
    } finally {
      setEnviando(false)
    }
  }

  useEffect(() => setPrevia(null), [selecionadas, veiculoId, motoristaIds, reboques, tpEmit, percurso, tpCarga, peso, ciot, valorFrete])

  return (
    <Stack>
      <div>
        <Text size="sm" c="dimmed">Início / Fiscal / MDF-e / Novo</Text>
        <Title order={3}>Novo MDF-e</Title>
      </div>

      {prontidao.data && (
        <Alert
          color={prontidao.data.pronto ? (prontidao.data.ambiente === 2 ? 'grape' : 'green') : 'orange'}
          icon={prontidao.data.pronto ? <IconCheck size={16} /> : <IconAlertTriangle size={16} />}
          title={prontidao.data.pronto ? `Pronto para emitir em ${prontidao.data.ambiente === 1 ? 'produção' : 'homologação'}` : 'Antes do primeiro MDF-e, resolva os itens abaixo'}
        >
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing={4}>
            {prontidao.data.itens.map((i) => (
              <Text key={i.item} size="sm">{i.ok ? '✅' : '❌'} {i.item}{i.detalhe ? `: ${i.detalhe}` : ''}</Text>
            ))}
          </SimpleGrid>
        </Alert>
      )}

      <Card withBorder>
        <Group justify="space-between" mb="sm">
          <Text fw={600}>1. Notas que vão no caminhão</Text>
          <Group>
            <Select size="xs" w={160} value={String(dias)} onChange={(v) => setDias(Number(v ?? 15))} data={['3', '7', '15', '30', '60'].map((d) => ({ value: d, label: `Últimos ${d} dias` }))} />
          </Group>
        </Group>
        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={40} />
              <Table.Th>NF</Table.Th>
              <Table.Th>Cliente</Table.Th>
              <Table.Th>Destino</Table.Th>
              <Table.Th ta="right">Peso (kg)</Table.Th>
              <Table.Th ta="right">Valor</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {(notas.data ?? []).map((n) => (
              <Table.Tr key={n.id} style={{ opacity: n.jaManifestada ? 0.55 : 1 }}>
                <Table.Td>
                  <Checkbox checked={selecionadas.includes(n.id)} onChange={(e) => setSelecionadas((s) => (e.currentTarget.checked ? [...s, n.id] : s.filter((x) => x !== n.id)))} />
                </Table.Td>
                <Table.Td>{n.numero}/{n.serie}{n.ambiente === 2 && <Badge size="xs" ml={4} color="grape">homolog.</Badge>}</Table.Td>
                <Table.Td>{n.cliente}</Table.Td>
                <Table.Td>{n.municipio}/{n.uf}</Table.Td>
                <Table.Td ta="right">{n.pesoKg ? n.pesoKg.toLocaleString('pt-BR') : <Text span c="orange" size="xs">sem peso</Text>}</Table.Td>
                <Table.Td ta="right">{brl(n.valor)}</Table.Td>
                <Table.Td>{n.jaManifestada && <Badge size="xs" color="gray">já em MDF-e</Badge>}</Table.Td>
              </Table.Tr>
            ))}
            {!notas.isLoading && !(notas.data ?? []).length && (
              <Table.Tr><Table.Td colSpan={7}><Text c="dimmed" ta="center">Nenhuma NF-e autorizada no período.</Text></Table.Td></Table.Tr>
            )}
          </Table.Tbody>
        </Table>
        <Group justify="flex-end" mt="xs" gap="xl">
          <Text size="sm">{selecionadas.length} nota(s)</Text>
          <Text size="sm">Peso: <b>{totalPeso.toLocaleString('pt-BR')} kg</b></Text>
          <Text size="sm">Valor da carga: <b>{brl(totalValor)}</b></Text>
        </Group>
      </Card>

      <Card withBorder>
        <Text fw={600} mb="sm">2. Veículo e motorista</Text>
        <SegmentedControl
          mb="md"
          value={tpEmit}
          onChange={(v) => setTpEmit(v as '1' | '2')}
          data={[{ value: '2', label: 'Carga própria (caminhão da empresa)' }, { value: '1', label: 'Transporte para terceiros' }]}
        />
        {!tracao.length && (
          <Alert color="orange" mb="sm" icon={<IconAlertTriangle size={16} />}>
            Nenhum veículo cadastrado. <Link href="/fiscal/mdfe/cadastros">Cadastre veículos e motoristas</Link>.
          </Alert>
        )}
        <SimpleGrid cols={{ base: 1, md: 3 }}>
          <Select label="Veículo (tração)" required data={tracao.map((v) => ({ value: v.id, label: `${v.placa}${v.descricao ? ` — ${v.descricao}` : ''}` }))} value={veiculoId} onChange={setVeiculoId} searchable />
          <MultiSelect label="Reboque(s)" data={listaReboques.map((v) => ({ value: v.id, label: v.placa }))} value={reboques} onChange={setReboques} maxValues={3} />
          <MultiSelect label="Motorista(s)" required data={(motoristas.data ?? []).filter((m) => m.status).map((m) => ({ value: m.id, label: m.nome }))} value={motoristaIds} onChange={setMotoristaIds} searchable />
        </SimpleGrid>
        <MultiSelect
          mt="sm"
          label="UFs de percurso (estados que o caminhão atravessa entre a origem e o destino)"
          description="Ex.: RJ → SC passando por SP e PR: informe SP e PR. Estados vizinhos não precisam."
          data={UFS}
          value={percurso}
          onChange={setPercurso}
          searchable
        />
      </Card>

      <Card withBorder>
        <Text fw={600} mb="sm">3. Carga</Text>
        <SimpleGrid cols={{ base: 1, md: 3 }}>
          <Select label="Tipo de carga" data={TIPOS_CARGA} value={tpCarga} onChange={(v) => setTpCarga(v ?? '05')} />
          <TextInput label="Produto predominante" placeholder="Usa o item de maior valor das notas" value={descricaoProduto} onChange={(e) => setDescricaoProduto(e.currentTarget.value)} />
          <NumberInput label="Peso bruto total (kg)" placeholder={totalPeso ? String(totalPeso) : 'Peso das notas'} value={peso} onChange={(v) => setPeso(v === '' ? '' : Number(v))} decimalScale={4} min={0} />
        </SimpleGrid>
        <Divider my="sm" label="Seguro da carga (opcional)" labelPosition="left" />
        <SimpleGrid cols={{ base: 1, md: 4 }}>
          <TextInput label="Seguradora" value={seguradora.nome} onChange={(e) => setSeguradora({ ...seguradora, nome: e.currentTarget.value })} />
          <TextInput label="CNPJ da seguradora" value={seguradora.cnpj} onChange={(e) => setSeguradora({ ...seguradora, cnpj: e.currentTarget.value })} />
          <TextInput label="Apólice" value={seguradora.apolice} onChange={(e) => setSeguradora({ ...seguradora, apolice: e.currentTarget.value })} />
          <TextInput label="Averbação" value={seguradora.averbacao} onChange={(e) => setSeguradora({ ...seguradora, averbacao: e.currentTarget.value })} />
        </SimpleGrid>
        {tpEmit === '1' && (
          <>
            <Divider my="sm" label="Transporte para terceiros (ANTT)" labelPosition="left" />
            <Alert color="yellow" mb="sm" variant="light">
              Desde 23/11/2026 a SEFAZ rejeita o MDF-e de carga de terceiros sem CIOT (rejeição 684). O CIOT é gerado antes da viagem por uma
              instituição de pagamento habilitada pela ANTT ou no portal da ANTT. Na carga lotação (uma só nota) também é obrigatório informar
              o pagamento do frete.
            </Alert>
            <SimpleGrid cols={{ base: 1, md: 3 }}>
              <TextInput label="CIOT (12 dígitos)" value={ciot} onChange={(e) => setCiot(e.currentTarget.value.replace(/\D/g, '').slice(0, 12))} />
              <TextInput label="CPF/CNPJ do contratado no CIOT" value={ciotDoc} onChange={(e) => setCiotDoc(e.currentTarget.value)} />
              <TextInput label="CPF/CNPJ do contratante" value={contratanteDoc} onChange={(e) => setContratanteDoc(e.currentTarget.value)} />
              <NumberInput label="Valor do frete (contrato)" value={valorFrete} onChange={(v) => setValorFrete(v === '' ? '' : Number(v))} decimalScale={2} min={0} prefix="R$ " />
              <TextInput label="Chave PIX do pagamento do frete" value={pix} onChange={(e) => setPix(e.currentTarget.value)} />
            </SimpleGrid>
          </>
        )}
        <Textarea mt="sm" label="Informações complementares" value={infCpl} onChange={(e) => setInfCpl(e.currentTarget.value)} autosize minRows={2} maxLength={5000} />
      </Card>

      {previa && (
        <Card withBorder>
          <Text fw={600} mb="sm">Prévia</Text>
          {previa.pendencias.length ? (
            <Alert color="red" icon={<IconAlertTriangle size={16} />} title="Corrija antes de emitir">
              <ul style={{ margin: 0, paddingLeft: 18 }}>{previa.pendencias.map((p) => <li key={p}>{p}</li>)}</ul>
            </Alert>
          ) : (
            <Alert color="green" icon={<IconCheck size={16} />}>Tudo certo para emitir.</Alert>
          )}
          <SimpleGrid cols={{ base: 2, md: 4 }} mt="sm">
            <Text size="sm">Percurso: <b>{previa.dados.ufInicio} → {previa.dados.ufFim}</b></Text>
            <Text size="sm">Placa: <b>{previa.dados.veiculo.placa}</b></Text>
            <Text size="sm">Peso: <b>{Number(previa.dados.totais.pesoCarga).toLocaleString('pt-BR')} kg</b></Text>
            <Text size="sm">Valor: <b>{brl(previa.dados.totais.valorCarga)}</b></Text>
            <Text size="sm">Produto: <b>{previa.dados.produto.descricao}</b></Text>
            <Text size="sm">Descargas: <b>{previa.dados.descargas.map((d: any) => d.municipio).join(', ')}</b></Text>
            <Text size="sm">Ambiente: <b>{previa.dados.ambiente === 1 ? 'Produção' : 'Homologação'}</b></Text>
          </SimpleGrid>
        </Card>
      )}

      <Group justify="flex-end">
        <Button variant="default" component={Link} href="/fiscal/mdfe">Voltar</Button>
        <Button variant="light" onClick={conferir}>Conferir</Button>
        <Button leftSection={<IconTruck size={16} />} onClick={emitir} loading={enviando} disabled={!previa?.podeEmitir}>Emitir MDF-e</Button>
      </Group>
    </Stack>
  )
}
