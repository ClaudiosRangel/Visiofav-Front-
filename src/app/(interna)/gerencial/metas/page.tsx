'use client'

import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Group, NumberInput, Stack, Table, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconCopy, IconDeviceFloppy, IconInfoCircle } from '@tabler/icons-react'
import { api } from '@/lib/api'
import { Carregando, CartaoSecao, GerencialCabecalho, SemAcesso, useAcessoTela } from '../_componentes/gerencial-ui'

interface Meta {
  periodo: string
  metaFaturamento: number
  margemMinimaPerc: number | null
  conversaoAlvoPerc: number | null
  entregaNoPrazoPerc: number | null
  limiteDesvioPerc: number | null
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
type Campo = Exclude<keyof Meta, 'periodo'>

function periodoDe(ano: number, mesIdx: number): string {
  return `${ano}-${String(mesIdx + 1).padStart(2, '0')}`
}

function vazia(periodo: string): Meta {
  return { periodo, metaFaturamento: 0, margemMinimaPerc: null, conversaoAlvoPerc: null, entregaNoPrazoPerc: null, limiteDesvioPerc: null }
}

export default function GerencialMetasPage() {
  useEffect(() => { document.title = 'Vizor - Gerencial - Metas' }, [])
  const acesso = useAcessoTela('metas')
  const [ano, setAno] = useState(new Date().getFullYear())
  const [metas, setMetas] = useState<Record<string, Meta>>({})
  const [existentes, setExistentes] = useState<Set<string>>(new Set())
  const [alteradas, setAlteradas] = useState<Set<string>>(new Set())
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(() => {
    setCarregando(true)
    api.get<{ metas: Meta[] }>('/gerencial/metas', { params: { ano } })
      .then((r) => {
        const mapa: Record<string, Meta> = {}
        for (let i = 0; i < 12; i++) mapa[periodoDe(ano, i)] = vazia(periodoDe(ano, i))
        for (const m of r.data.metas) mapa[m.periodo] = m
        setMetas(mapa)
        setExistentes(new Set(r.data.metas.map((m) => m.periodo)))
        setAlteradas(new Set())
      })
      .catch(() => notifications.show({ color: 'red', title: 'Erro', message: 'Não foi possível carregar as metas.' }))
      .finally(() => setCarregando(false))
  }, [ano])

  useEffect(() => { if (acesso.estado === 'liberado') carregar() }, [acesso.estado, carregar])

  if (acesso.estado === 'carregando') return <Carregando />
  if (acesso.estado === 'negado') return <SemAcesso />

  function alterar(periodo: string, campo: Campo, valor: number | string) {
    const n = typeof valor === 'number' ? valor : valor === '' ? null : Number(valor)
    setMetas((m) => ({ ...m, [periodo]: { ...m[periodo], [campo]: campo === 'metaFaturamento' ? (n ?? 0) : n } }))
    setAlteradas((s) => new Set(s).add(periodo))
  }

  function copiarAnterior(idx: number) {
    if (idx === 0) return
    const origem = metas[periodoDe(ano, idx - 1)]
    const destino = periodoDe(ano, idx)
    setMetas((m) => ({ ...m, [destino]: { ...origem, periodo: destino } }))
    setAlteradas((s) => new Set(s).add(destino))
  }

  async function salvar() {
    const lista = [...alteradas].filter((p) => metas[p])
    if (lista.length === 0) return
    setSalvando(true)
    try {
      for (const p of lista) {
        const m = metas[p]
        await api.put(`/gerencial/metas/${p}`, {
          metaFaturamento: m.metaFaturamento ?? 0,
          margemMinimaPerc: m.margemMinimaPerc,
          conversaoAlvoPerc: m.conversaoAlvoPerc,
          entregaNoPrazoPerc: m.entregaNoPrazoPerc,
          limiteDesvioPerc: m.limiteDesvioPerc,
        })
      }
      notifications.show({ color: 'teal', title: 'Metas salvas', message: `${lista.length} mês(es) atualizado(s).` })
      carregar()
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Não foi possível salvar.'
      notifications.show({ color: 'red', title: 'Erro', message: msg })
    } finally {
      setSalvando(false)
    }
  }

  const podeEditar = acesso.admin

  return (
    <Stack gap="md">
      <GerencialCabecalho
        titulo="Metas"
        subtitulo="Metas mensais usadas nos semáforos e alertas do Gerencial."
        acoes={
          <Group gap="xs">
            <NumberInput size="xs" w={90} value={ano} onChange={(v) => setAno(Number(v) || new Date().getFullYear())} min={2000} max={2100} aria-label="Ano" />
            {podeEditar && (
              <Button size="xs" leftSection={<IconDeviceFloppy size={14} />} onClick={salvar} loading={salvando} disabled={alteradas.size === 0}>
                Salvar {alteradas.size > 0 ? `(${alteradas.size})` : ''}
              </Button>
            )}
          </Group>
        }
      />

      <Alert variant="light" color="blue" icon={<IconInfoCircle size={16} />}>
        <Text size="sm">
          Faturamento em R$ por mês. Margem mínima: aprovados abaixo dela viram alerta. Conversão alvo: % de orçamentos enviados que devem ser aprovados.
          Entrega no prazo: % de OPs concluídas até a data prevista. Limite de desvio: quanto a produção pode custar acima do orçado.
          Campos vazios deixam o semáforo daquele indicador em cinza.
        </Text>
      </Alert>

      {carregando ? <Carregando /> : (
        <CartaoSecao titulo={`Metas de ${ano}`} descricao={podeEditar ? 'Edite e clique em Salvar.' : 'Somente administradores alteram as metas.'}>
          <Table.ScrollContainer minWidth={900}>
            <Table verticalSpacing={4} striped>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Mês</Table.Th>
                  <Table.Th>Faturamento (R$)</Table.Th>
                  <Table.Th>Margem mínima (%)</Table.Th>
                  <Table.Th>Conversão alvo (%)</Table.Th>
                  <Table.Th>Entrega no prazo (%)</Table.Th>
                  <Table.Th>Limite de desvio (%)</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {MESES.map((nome, idx) => {
                  const p = periodoDe(ano, idx)
                  const m = metas[p] ?? vazia(p)
                  const campo = (c: Campo, max: number, prefixo?: string) => (
                    <NumberInput
                      size="xs"
                      value={m[c] ?? ''}
                      onChange={(v) => alterar(p, c, v)}
                      min={0}
                      max={max}
                      decimalScale={2}
                      thousandSeparator="."
                      decimalSeparator=","
                      prefix={prefixo}
                      disabled={!podeEditar}
                      hideControls
                    />
                  )
                  return (
                    <Table.Tr key={p}>
                      <Table.Td>
                        <Text size="sm" fw={500}>{nome}</Text>
                        {!existentes.has(p) && !alteradas.has(p) && <Text size="xs" c="dimmed">sem meta</Text>}
                        {alteradas.has(p) && <Text size="xs" c="orange">não salvo</Text>}
                      </Table.Td>
                      <Table.Td w={180}>{campo('metaFaturamento', 1e12, 'R$ ')}</Table.Td>
                      <Table.Td>{campo('margemMinimaPerc', 100)}</Table.Td>
                      <Table.Td>{campo('conversaoAlvoPerc', 100)}</Table.Td>
                      <Table.Td>{campo('entregaNoPrazoPerc', 100)}</Table.Td>
                      <Table.Td>{campo('limiteDesvioPerc', 1000)}</Table.Td>
                      <Table.Td>
                        {podeEditar && idx > 0 && (
                          <Button size="compact-xs" variant="subtle" leftSection={<IconCopy size={12} />} onClick={() => copiarAnterior(idx)}>
                            Copiar mês anterior
                          </Button>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  )
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </CartaoSecao>
      )}
    </Stack>
  )
}
