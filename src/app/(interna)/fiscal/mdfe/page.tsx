'use client'

/**
 * MDF-e — lista de manifestos com as ações do dia a dia: encerrar, cancelar,
 * incluir motorista, incluir NF-e, consultar na SEFAZ, DAMDFE, XML e reenviar
 * rejeitado. Também consulta os manifestos sem encerramento na SEFAZ.
 */
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ActionIcon, Alert, Badge, Button, Card, Group, Menu, Modal, MultiSelect, Pagination, Select, Stack, Table, Text, Textarea, TextInput, Title, Tooltip,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  IconDots, IconPrinter, IconFileTypePdf, IconFileCode, IconFlag, IconPlus, IconRefresh, IconSearch, IconSteeringWheel, IconTruck, IconX, IconFilePlus, IconSettings,
} from '@tabler/icons-react'
import { useModuloGuard } from '@/hooks/useModuloGuard'
import { api } from '@/lib/api'

interface MdfeLinha {
  id: string
  numero: number
  serie: number
  chaveAcesso: string | null
  status: string
  dataEmissao: string
  protocolo: string | null
  valorTotal: number
  ambiente: number
  codigoRejeicao: number | null
  motivoRejeicao: string | null
  placa: string | null
  ufInicio: string | null
  ufFim: string | null
  qtdDocumentos: number
  ciot: string | null
  encerradoEm: string | null
  motoristas: string[]
}

const COR: Record<string, string> = {
  AUTORIZADO: 'green', ENCERRADO: 'gray', CANCELADO: 'red', REJEITADO: 'orange', PENDENTE: 'yellow', PROCESSANDO: 'blue',
}
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const erroMsg = (e: any) => e?.response?.data?.message ?? e?.message ?? 'Erro'

/** Erro de resposta blob vem como Blob: converte para ler a mensagem do backend. */
async function erroDeBlob(e: any): Promise<string> {
  const d = e?.response?.data
  if (d instanceof Blob) {
    try { return JSON.parse(await d.text())?.message ?? 'Erro ao gerar arquivo' } catch { return 'Erro ao gerar arquivo' }
  }
  return erroMsg(e)
}

async function baixarArquivo(url: string, nome: string, tipo: string) {
  const { data } = await api.get(url, { responseType: 'blob' })
  const href = URL.createObjectURL(new Blob([data], { type: tipo }))
  const a = document.createElement('a')
  a.href = href
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}

export default function MdfePage() {
  useModuloGuard('FISCAL')
  useEffect(() => { document.title = 'Vizor - Fiscal - MDF-e' }, [])
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<string | null>(null)
  const [acao, setAcao] = useState<{ tipo: 'encerrar' | 'cancelar' | 'condutor' | 'nfe'; m: MdfeLinha } | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [naoEnc, setNaoEnc] = useState<any | null>(null)
  const [pdf, setPdf] = useState<{ url: string; titulo: string; nome: string } | null>(null)
  const [abrindoPdf, setAbrindoPdf] = useState<string | null>(null)

  const verDamdfe = async (m: MdfeLinha) => {
    setAbrindoPdf(m.id)
    try {
      const { data } = await api.get(`/fiscal/mdfe/${m.id}/damdfe`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
      setPdf({ url, titulo: `DAMDFE nº ${m.numero}/${m.serie}`, nome: `DAMDFE-${m.numero}.pdf` })
    } catch (e) {
      notifications.show({ color: 'red', message: await erroDeBlob(e) })
    } finally {
      setAbrindoPdf(null)
    }
  }
  const fecharPdf = () => {
    if (pdf) URL.revokeObjectURL(pdf.url)
    setPdf(null)
  }
  const imprimirPdf = () => {
    const frame = document.getElementById('damdfe-frame') as HTMLIFrameElement | null
    frame?.contentWindow?.focus()
    frame?.contentWindow?.print()
  }
  const baixarXml = (m: MdfeLinha) =>
    baixarArquivo(`/fiscal/mdfe/${m.id}/xml`, `${m.chaveAcesso ?? m.id}-mdfe.xml`, 'application/xml')
      .catch(async (e) => notifications.show({ color: 'red', message: await erroDeBlob(e) }))

  const lista = useQuery<{ data: MdfeLinha[]; total: number }>({
    queryKey: ['fiscal', 'mdfe', page, status],
    queryFn: async () => (await api.get('/fiscal/mdfe', { params: { page, limit: 20, status: status ?? undefined } })).data,
  })

  const recarregar = () => qc.invalidateQueries({ queryKey: ['fiscal', 'mdfe'] })

  const executar = async (fn: () => Promise<any>, ok: string) => {
    setCarregando(true)
    try {
      const { data } = await fn()
      if (data?.sucesso === false) {
        notifications.show({ color: 'red', title: `SEFAZ ${data.cStat ?? data.codigoRejeicao ?? ''}`, message: data.motivo ?? data.motivoRejeicao ?? 'Rejeitado' })
      } else {
        notifications.show({ color: 'green', message: ok })
        setAcao(null)
      }
      recarregar()
    } catch (e) {
      notifications.show({ color: 'red', message: erroMsg(e) })
    } finally {
      setCarregando(false)
    }
  }

  const testarSefaz = async () => {
    setCarregando(true)
    try {
      const { data } = await api.get('/fiscal/mdfe/status-servico')
      const ok = data.cStat === 107
      notifications.show({
        color: ok ? 'green' : 'orange',
        title: `${data.ambiente === 1 ? 'Produção' : 'Homologação'} — ${data.cStat ?? 'sem código'}`,
        message: data.motivo ?? (ok ? 'Serviço em operação' : 'Resposta inesperada'),
        autoClose: 8000,
      })
    } catch (e) {
      notifications.show({ color: 'red', message: erroMsg(e), autoClose: 10000 })
    } finally {
      setCarregando(false)
    }
  }

  const consultarNaoEncerrados = async () => {
    setCarregando(true)
    try {
      setNaoEnc((await api.get('/fiscal/mdfe/nao-encerrados')).data)
    } catch (e) {
      notifications.show({ color: 'red', message: erroMsg(e) })
    } finally {
      setCarregando(false)
    }
  }

  return (
    <Stack>
      <Group justify="space-between">
        <div>
          <Text size="sm" c="dimmed">Início / Fiscal / MDF-e</Text>
          <Title order={3}>Manifesto Eletrônico de Documentos Fiscais (MDF-e)</Title>
        </div>
        <Group>
          <Button variant="default" leftSection={<IconSettings size={16} />} component={Link} href="/fiscal/mdfe/cadastros">
            Veículos e motoristas
          </Button>
          <Button variant="default" leftSection={<IconRefresh size={16} />} onClick={testarSefaz} loading={carregando}>
            Testar comunicação SEFAZ
          </Button>
          <Button variant="default" leftSection={<IconSearch size={16} />} onClick={consultarNaoEncerrados} loading={carregando}>
            Não encerrados na SEFAZ
          </Button>
          <Button leftSection={<IconPlus size={16} />} component={Link} href="/fiscal/mdfe/nova">Novo MDF-e</Button>
        </Group>
      </Group>

      <Alert variant="light" color="blue" icon={<IconTruck size={18} />}>
        Emita o MDF-e antes de o caminhão sair, com as NF-e que vão na carga, e encerre ao terminar a entrega.
        A SEFAZ não autoriza outro MDF-e para a mesma placa enquanto houver um sem encerramento.
      </Alert>

      <Card withBorder>
        <Group mb="sm">
          <Select
            placeholder="Todos os status"
            clearable
            value={status}
            onChange={(v) => { setStatus(v); setPage(1) }}
            data={['AUTORIZADO', 'ENCERRADO', 'REJEITADO', 'PENDENTE', 'CANCELADO'].map((s) => ({ value: s, label: s }))}
            w={220}
          />
          <ActionIcon variant="default" onClick={recarregar}><IconRefresh size={16} /></ActionIcon>
        </Group>
        <Table striped highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Nº</Table.Th>
              <Table.Th>Emissão</Table.Th>
              <Table.Th>Placa</Table.Th>
              <Table.Th>Percurso</Table.Th>
              <Table.Th>Motorista</Table.Th>
              <Table.Th ta="right">Docs</Table.Th>
              <Table.Th ta="right">Valor carga</Table.Th>
              <Table.Th>Status</Table.Th>
              <Table.Th ta="right">Ações</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {(lista.data?.data ?? []).map((m) => (
              <Table.Tr key={m.id}>
                <Table.Td>
                  {m.numero}/{m.serie}
                  {m.ambiente === 2 && <Badge size="xs" ml={4} color="grape">homolog.</Badge>}
                </Table.Td>
                <Table.Td>{new Date(m.dataEmissao).toLocaleString('pt-BR')}</Table.Td>
                <Table.Td>{m.placa ?? '—'}</Table.Td>
                <Table.Td>{m.ufInicio} → {m.ufFim}</Table.Td>
                <Table.Td>{m.motoristas.join(', ') || '—'}</Table.Td>
                <Table.Td ta="right">{m.qtdDocumentos}</Table.Td>
                <Table.Td ta="right">{brl(m.valorTotal)}</Table.Td>
                <Table.Td>
                  <Tooltip label={m.motivoRejeicao ?? ''} disabled={!m.motivoRejeicao} multiline w={320}>
                    <Badge color={COR[m.status] ?? 'gray'}>{m.status}{m.codigoRejeicao ? ` ${m.codigoRejeicao}` : ''}</Badge>
                  </Tooltip>
                </Table.Td>
                <Table.Td>
                  <Group gap={4} wrap="nowrap" justify="flex-end">
                  {['AUTORIZADO', 'ENCERRADO', 'CANCELADO'].includes(m.status) && (
                    <Tooltip label="Visualizar / imprimir DAMDFE">
                      <ActionIcon variant="light" color="blue" loading={abrindoPdf === m.id} onClick={() => verDamdfe(m)}>
                        <IconFileTypePdf size={16} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                  <Tooltip label="Baixar XML">
                    <ActionIcon variant="light" color="gray" onClick={() => baixarXml(m)}>
                      <IconFileCode size={16} />
                    </ActionIcon>
                  </Tooltip>
                  {m.status === 'AUTORIZADO' && (
                    <Tooltip label="Encerrar MDF-e (fim da viagem)">
                      <ActionIcon variant="light" color="teal" onClick={() => setAcao({ tipo: 'encerrar', m })}>
                        <IconFlag size={16} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                  <Menu withinPortal position="bottom-end">
                    <Menu.Target>
                      <Button size="compact-xs" variant="default" rightSection={<IconDots size={14} />}>Ações</Button>
                    </Menu.Target>
                    <Menu.Dropdown>
                      {['AUTORIZADO', 'ENCERRADO', 'CANCELADO'].includes(m.status) && (
                        <Menu.Item leftSection={<IconFileTypePdf size={14} />} onClick={() => verDamdfe(m)}>
                          Visualizar / imprimir DAMDFE
                        </Menu.Item>
                      )}
                      <Menu.Item leftSection={<IconFileCode size={14} />} onClick={() => baixarXml(m)}>
                        Baixar XML
                      </Menu.Item>
                      <Menu.Item leftSection={<IconRefresh size={14} />} onClick={() => executar(() => api.get(`/fiscal/mdfe/${m.id}/consultar`), 'Situação consultada')}>
                        Consultar na SEFAZ
                      </Menu.Item>
                      {m.status === 'AUTORIZADO' && (
                        <>
                          <Menu.Divider />
                          <Menu.Item leftSection={<IconFlag size={14} />} onClick={() => setAcao({ tipo: 'encerrar', m })}>Encerrar</Menu.Item>
                          <Menu.Item leftSection={<IconSteeringWheel size={14} />} onClick={() => setAcao({ tipo: 'condutor', m })}>Incluir motorista</Menu.Item>
                          <Menu.Item leftSection={<IconFilePlus size={14} />} onClick={() => setAcao({ tipo: 'nfe', m })}>Incluir NF-e</Menu.Item>
                          <Menu.Item color="red" leftSection={<IconX size={14} />} onClick={() => setAcao({ tipo: 'cancelar', m })}>Cancelar</Menu.Item>
                        </>
                      )}
                      {['REJEITADO', 'PENDENTE'].includes(m.status) && (
                        <Menu.Item leftSection={<IconRefresh size={14} />} onClick={() => executar(() => api.post(`/fiscal/mdfe/${m.id}/reenviar`), 'MDF-e reenviado')}>
                          Corrigir cadastro e reenviar
                        </Menu.Item>
                      )}
                    </Menu.Dropdown>
                  </Menu>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
            {!lista.isLoading && !(lista.data?.data ?? []).length && (
              <Table.Tr><Table.Td colSpan={9}><Text c="dimmed" ta="center">Nenhum MDF-e emitido.</Text></Table.Td></Table.Tr>
            )}
          </Table.Tbody>
        </Table>
        {(lista.data?.total ?? 0) > 20 && (
          <Group justify="center" mt="md">
            <Pagination total={Math.ceil((lista.data?.total ?? 0) / 20)} value={page} onChange={setPage} />
          </Group>
        )}
      </Card>

      <ModalAcao acao={acao} onClose={() => setAcao(null)} carregando={carregando} executar={executar} />

      <Modal opened={!!pdf} onClose={fecharPdf} title={pdf?.titulo} size="xl" fullScreen={false} styles={{ body: { padding: 0 } }}>
        {pdf && (
          <Stack gap={0}>
            <Group justify="flex-end" p="xs" gap="xs">
              <Button size="xs" leftSection={<IconPrinter size={14} />} onClick={imprimirPdf}>Imprimir</Button>
              <Button size="xs" variant="default" component="a" href={pdf.url} download={pdf.nome}>Baixar PDF</Button>
              <Button size="xs" variant="default" component="a" href={pdf.url} target="_blank" rel="noreferrer">Abrir em nova aba</Button>
            </Group>
            <iframe id="damdfe-frame" src={pdf.url} title={pdf.titulo} style={{ width: '100%', height: '75vh', border: 0 }} />
          </Stack>
        )}
      </Modal>

      <Modal opened={!!naoEnc} onClose={() => setNaoEnc(null)} title="MDF-e sem encerramento na SEFAZ" size="lg">
        {naoEnc && (
          <Stack>
            <Text size="sm">{naoEnc.cStat} — {naoEnc.motivo}</Text>
            <Table>
              <Table.Thead><Table.Tr><Table.Th>Chave</Table.Th><Table.Th>Nº no Vizor</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {(naoEnc.manifestos ?? []).map((x: any) => (
                  <Table.Tr key={x.chave}><Table.Td style={{ fontFamily: 'monospace', fontSize: 12 }}>{x.chave}</Table.Td><Table.Td>{x.numero ?? 'emitido fora do Vizor'}</Table.Td></Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            {!(naoEnc.manifestos ?? []).length && <Text c="dimmed">Nenhum manifesto em aberto.</Text>}
          </Stack>
        )}
      </Modal>
    </Stack>
  )
}

function ModalAcao({ acao, onClose, carregando, executar }: {
  acao: { tipo: 'encerrar' | 'cancelar' | 'condutor' | 'nfe'; m: MdfeLinha } | null
  onClose: () => void
  carregando: boolean
  executar: (fn: () => Promise<any>, ok: string) => Promise<void>
}) {
  const [just, setJust] = useState('')
  const [uf, setUf] = useState('')
  const [mun, setMun] = useState('')
  const [motorista, setMotorista] = useState<string | null>(null)
  const [notas, setNotas] = useState<string[]>([])
  const motoristas = useQuery<any[]>({ queryKey: ['mdfe', 'motoristas'], queryFn: async () => (await api.get('/fiscal/mdfe/motoristas')).data, enabled: acao?.tipo === 'condutor' })
  const disponiveis = useQuery<any[]>({ queryKey: ['mdfe', 'notas'], queryFn: async () => (await api.get('/fiscal/mdfe/notas-disponiveis')).data, enabled: acao?.tipo === 'nfe' })
  useEffect(() => { setJust(''); setUf(''); setMun(''); setMotorista(null); setNotas([]) }, [acao])
  if (!acao) return null
  const { m } = acao
  return (
    <Modal opened onClose={onClose} title={`MDF-e nº ${m.numero} — ${{ encerrar: 'Encerrar', cancelar: 'Cancelar', condutor: 'Incluir motorista', nfe: 'Incluir NF-e' }[acao.tipo]}`}>
      <Stack>
        {acao.tipo === 'encerrar' && (
          <>
            <Text size="sm">Por padrão encerra no último município de descarga ({m.ufFim}). Informe outro local só se a viagem terminou em outro lugar.</Text>
            <Group grow>
              <TextInput label="UF (opcional)" value={uf} onChange={(e) => setUf(e.currentTarget.value.toUpperCase().slice(0, 2))} />
              <TextInput label="Município IBGE (opcional)" value={mun} onChange={(e) => setMun(e.currentTarget.value.replace(/\D/g, '').slice(0, 7))} />
            </Group>
            <Button loading={carregando} onClick={() => executar(() => api.post(`/fiscal/mdfe/${m.id}/encerrar`, { ...(uf ? { uf } : {}), ...(mun ? { codigoMunicipio: mun } : {}) }), 'MDF-e encerrado')}>
              Encerrar MDF-e
            </Button>
          </>
        )}
        {acao.tipo === 'cancelar' && (
          <>
            <Text size="sm" c="dimmed">O cancelamento só é aceito em até 24 horas da autorização e antes de a viagem começar.</Text>
            <Textarea label="Justificativa (15 a 255 caracteres)" value={just} onChange={(e) => setJust(e.currentTarget.value)} maxLength={255} />
            <Button color="red" disabled={just.trim().length < 15} loading={carregando} onClick={() => executar(() => api.post(`/fiscal/mdfe/${m.id}/cancelar`, { justificativa: just }), 'MDF-e cancelado')}>
              Cancelar MDF-e
            </Button>
          </>
        )}
        {acao.tipo === 'condutor' && (
          <>
            <Select label="Motorista" data={(motoristas.data ?? []).filter((x) => x.status).map((x) => ({ value: x.id, label: `${x.nome} (${x.cpf})` }))} value={motorista} onChange={setMotorista} searchable />
            <Button disabled={!motorista} loading={carregando} onClick={() => executar(() => api.post(`/fiscal/mdfe/${m.id}/condutor`, { motoristaId: motorista }), 'Motorista incluído')}>
              Incluir motorista
            </Button>
          </>
        )}
        {acao.tipo === 'nfe' && (
          <>
            <MultiSelect
              label="NF-e a incluir no caminhão"
              data={(disponiveis.data ?? []).filter((n) => !n.jaManifestada).map((n) => ({ value: n.id, label: `NF ${n.numero} — ${n.cliente ?? ''} (${n.municipio ?? ''}/${n.uf ?? ''})` }))}
              value={notas}
              onChange={setNotas}
              searchable
            />
            <Button disabled={!notas.length} loading={carregando} onClick={() => executar(() => api.post(`/fiscal/mdfe/${m.id}/incluir-nfe`, { documentoFiscalIds: notas }), 'NF-e incluída')}>
              Incluir
            </Button>
          </>
        )}
      </Stack>
    </Modal>
  )
}
