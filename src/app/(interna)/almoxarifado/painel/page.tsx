'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Title, Text, Stack, Group, Button, SimpleGrid, Paper, ThemeIcon, Loader, Center, Badge, Progress, Timeline, UnstyledButton, Alert } from '@mantine/core'
import {
  IconPlus, IconCoin, IconAlertTriangle, IconClipboardCheck, IconHourglass, IconArrowsExchange,
  IconArrowDownCircle, IconArrowUpCircle, IconFileText, IconClockExclamation,
} from '@tabler/icons-react'
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import dayjs from 'dayjs'
import { api } from '@/lib/api'
import { TIPOS, brl, dataHora, qtd, type LocalRef, type Movimento, type ProdutoRef } from '../_lib'
import { LancamentoModal } from '../_components/LancamentoModal'
import { RaioXDrawer } from '../_components/RaioXDrawer'
import { OpConsumoDrawer } from '../_components/OpConsumoDrawer'

interface Dash {
  cards: {
    valorEstoque: number; itensComSaldo: number; abaixoMinimo: number
    reqAguardandoAprovacao: number; reqAAtender: number; reqAtrasadas: number; movimentosHoje: number
  }
  serie: { dia: string; entradas: number; saidas: number; movimentos: number }[]
  topOps: { ordemProducaoId: string; opNumero: number | null; opReferencia: string | null; valor: number }[]
  alertas: { produto: (ProdutoRef & { id: string }) | null; local: LocalRef | null; quantidade: number; estoqueMinimo: number }[]
  recentes: Movimento[]
}

function Cartao({ icone, cor, titulo, valor, sub, onClick }: { icone: React.ReactNode; cor: string; titulo: string; valor: string; sub?: string; onClick?: () => void }) {
  const corpo = (
    <Paper withBorder p="md" radius="lg" h="100%">
      <Group wrap="nowrap" align="flex-start">
        <ThemeIcon size={42} radius="md" variant="light" color={cor}>{icone}</ThemeIcon>
        <div>
          <Text size="xs" c="dimmed" tt="uppercase" fw={700}>{titulo}</Text>
          <Text size="xl" fw={800} lh={1.2}>{valor}</Text>
          {sub && <Text size="xs" c="dimmed">{sub}</Text>}
        </div>
      </Group>
    </Paper>
  )
  return onClick ? <UnstyledButton onClick={onClick} style={{ display: 'block' }}>{corpo}</UnstyledButton> : corpo
}

export default function PainelAlmoxarifado() {
  useEffect(() => { document.title = 'Almoxarifado - Painel' }, [])
  const router = useRouter()
  const [d, setD] = useState<Dash | null>(null)
  const [locais, setLocais] = useState<LocalRef[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [lanc, setLanc] = useState<{ aba: 'entrada' | 'saida' | 'transferencia' | 'ajuste'; produto?: { id: string; codigo: string; nome: string } | null } | null>(null)
  const [raioX, setRaioX] = useState<string | null>(null)
  const [opId, setOpId] = useState<string | null>(null)

  const carregar = useCallback(() => {
    api.get('/almoxarifado/dashboard').then(({ data }) => { setD(data); setErro(null) }).catch((e) => setErro(e?.response?.data?.message ?? 'Não foi possível carregar o painel'))
    api.get('/almoxarifado/locais').then(({ data }) => setLocais((data as (LocalRef & { status: boolean })[]).filter((l) => l.status)))
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const serie = useMemo(() => (d?.serie ?? []).map((s) => ({ ...s, x: dayjs(s.dia).format('DD/MM') })), [d])
  const maxOp = Math.max(1, ...(d?.topOps ?? []).map((o) => o.valor))

  if (erro) return <Alert color="red" icon={<IconAlertTriangle />}>{erro}</Alert>
  if (!d) return <Center py="xl"><Loader /></Center>
  const c = d.cards
  const semLocais = locais.length === 0

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Almoxarifado</Title>
          <Text c="dimmed" size="sm">Entradas, saídas e saldo com histórico completo: quem pediu, quem retirou e para qual OP.</Text>
        </div>
        <Group>
          <Button variant="light" leftSection={<IconClipboardCheck size={16} />} onClick={() => router.push('/almoxarifado/requisicoes?nova=1')}>Nova requisição</Button>
          <Button leftSection={<IconPlus size={16} />} onClick={() => setLanc({ aba: 'entrada' })} disabled={semLocais}>Novo lançamento</Button>
        </Group>
      </Group>

      {semLocais && (
        <Alert color="blue" title="Comece cadastrando um local de estoque">
          <Group justify="space-between">
            <Text size="sm">Crie ao menos um almoxarifado (ex.: Insumos, Suportes) para lançar entradas e saídas.</Text>
            <Button size="xs" onClick={() => router.push('/almoxarifado/configuracoes')}>Ir para Configurações</Button>
          </Group>
        </Alert>
      )}

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
        <Cartao icone={<IconCoin size={22} />} cor="teal" titulo="Valor em estoque" valor={brl(c.valorEstoque)} sub={`${c.itensComSaldo} itens com saldo`} onClick={() => router.push('/almoxarifado/saldos')} />
        <Cartao icone={<IconAlertTriangle size={22} />} cor={c.abaixoMinimo ? 'red' : 'gray'} titulo="Abaixo do mínimo" valor={String(c.abaixoMinimo)} sub="itens pedindo reposição" onClick={() => router.push('/almoxarifado/saldos?abaixoMinimo=1')} />
        <Cartao icone={<IconHourglass size={22} />} cor={c.reqAguardandoAprovacao ? 'yellow' : 'gray'} titulo="Aguardando aprovação" valor={String(c.reqAguardandoAprovacao)} sub="requisições" onClick={() => router.push('/almoxarifado/requisicoes?status=AGUARDANDO_APROVACAO')} />
        <Cartao icone={<IconClipboardCheck size={22} />} cor={c.reqAAtender ? 'blue' : 'gray'} titulo="A atender" valor={String(c.reqAAtender)} sub={c.reqAtrasadas ? `${c.reqAtrasadas} atrasada(s)` : `${c.movimentosHoje} movimento(s) hoje`} onClick={() => router.push('/almoxarifado/requisicoes?status=APROVADA,PARCIAL')} />
      </SimpleGrid>

      <SimpleGrid cols={{ base: 1, lg: 3 }}>
        <Paper withBorder p="md" radius="lg" style={{ gridColumn: 'span 2' }}>
          <Group justify="space-between" mb="xs">
            <Text fw={700}>Entradas × saídas (30 dias, valor a custo médio)</Text>
            <Badge variant="light" leftSection={<IconArrowsExchange size={12} />}>sem transferências</Badge>
          </Group>
          {serie.length === 0 ? <Text size="sm" c="dimmed" py="xl" ta="center">Nenhum movimento nos últimos 30 dias.</Text> : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <AreaChart data={serie} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gEnt" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#12b886" stopOpacity={0.5} /><stop offset="95%" stopColor="#12b886" stopOpacity={0.02} /></linearGradient>
                    <linearGradient id="gSai" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#fd7e14" stopOpacity={0.5} /><stop offset="95%" stopColor="#fd7e14" stopOpacity={0.02} /></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="x" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 11 }} width={64} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                  <RTooltip formatter={(v) => brl(Number(v))} />
                  <Legend />
                  <Area type="monotone" name="Entradas" dataKey="entradas" stroke="#12b886" fill="url(#gEnt)" strokeWidth={2} />
                  <Area type="monotone" name="Saídas" dataKey="saidas" stroke="#fd7e14" fill="url(#gSai)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Paper>

        <Paper withBorder p="md" radius="lg">
          <Text fw={700} mb="xs">Onde o material foi parar (30 dias)</Text>
          {d.topOps.length === 0 ? <Text size="sm" c="dimmed">Nenhum consumo por OP no período.</Text> : (
            <Stack gap="sm">
              {d.topOps.map((o) => (
                <UnstyledButton key={o.ordemProducaoId} onClick={() => setOpId(o.ordemProducaoId)}>
                  <Group justify="space-between" mb={2}>
                    <Text size="sm" fw={600}>OP {o.opReferencia ?? o.opNumero}</Text>
                    <Text size="sm">{brl(o.valor)}</Text>
                  </Group>
                  <Progress value={(o.valor / maxOp) * 100} size="md" radius="xl" />
                </UnstyledButton>
              ))}
              <Text size="xs" c="dimmed">Clique em uma OP para ver o que foi consumido e por quem.</Text>
            </Stack>
          )}
        </Paper>
      </SimpleGrid>

      <SimpleGrid cols={{ base: 1, lg: 2 }}>
        <Paper withBorder p="md" radius="lg">
          <Group gap="xs" mb="sm"><IconClockExclamation size={18} color="var(--mantine-color-red-6)" /><Text fw={700}>Pedem reposição</Text></Group>
          {d.alertas.length === 0 ? <Text size="sm" c="dimmed">Nenhum item abaixo do mínimo. Defina o estoque mínimo na tela de Saldos.</Text> : (
            <Stack gap="xs">
              {d.alertas.map((a, i) => (
                <UnstyledButton key={i} onClick={() => a.produto && setRaioX(a.produto.id)}>
                  <Group justify="space-between" wrap="nowrap">
                    <div>
                      <Text size="sm" fw={600} lineClamp={1}>{a.produto?.nome}</Text>
                      <Text size="xs" c="dimmed">{a.local?.nome}</Text>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <Text size="sm" fw={700} c="red">{qtd(a.quantidade)}</Text>
                      <Text size="xs" c="dimmed">mín. {qtd(a.estoqueMinimo)}</Text>
                    </div>
                  </Group>
                  <Progress mt={4} size="xs" color="red" value={a.estoqueMinimo > 0 ? Math.min(100, (a.quantidade / a.estoqueMinimo) * 100) : 0} />
                </UnstyledButton>
              ))}
            </Stack>
          )}
        </Paper>

        <Paper withBorder p="md" radius="lg">
          <Group justify="space-between" mb="sm">
            <Text fw={700}>Últimos movimentos</Text>
            <Button size="compact-xs" variant="subtle" leftSection={<IconFileText size={12} />} onClick={() => router.push('/almoxarifado/movimentos')}>Ver histórico</Button>
          </Group>
          {d.recentes.length === 0 ? <Text size="sm" c="dimmed">Nenhum lançamento ainda.</Text> : (
            <Timeline bulletSize={20} lineWidth={2}>
              {d.recentes.map((m) => (
                <Timeline.Item key={m.id} color={TIPOS[m.tipo]?.cor ?? 'gray'} bullet={m.quantidade > 0 ? <IconArrowDownCircle size={12} /> : <IconArrowUpCircle size={12} />}
                  title={<Text size="sm" fw={600} lineClamp={1}>{TIPOS[m.tipo]?.label} · {qtd(Math.abs(m.quantidade))} {m.produto?.unidade} · {m.produto?.nome}</Text>}>
                  <Text size="xs" c="dimmed">
                    {dataHora(m.criadoEm)} · {m.usuarioNome}{m.opReferencia || m.opNumero ? ` · OP ${m.opReferencia ?? m.opNumero}` : ''}
                  </Text>
                </Timeline.Item>
              ))}
            </Timeline>
          )}
        </Paper>
      </SimpleGrid>

      <LancamentoModal
        opened={!!lanc} onClose={() => setLanc(null)} onDone={carregar} locais={locais}
        abaInicial={lanc?.aba} produtoInicial={lanc?.produto}
      />
      <RaioXDrawer produtoId={raioX} onClose={() => setRaioX(null)} onLancar={(aba, produto) => { setRaioX(null); setLanc({ aba, produto }) }} onAbrirOp={(id) => { setRaioX(null); setOpId(id) }} />
      <OpConsumoDrawer opId={opId} onClose={() => setOpId(null)} />
    </Stack>
  )
}
