'use client'

/**
 * AbaComissoes — agentes de comissão do orçamento (carregados do cadastro do cliente na 1ª abertura)
 * e o valor da comissão de cada agente por tiragem, calculados no back (`GET /:id/comissoes`).
 * O % é editável; a soma dos % entra no preço (custos de venda) quando os itens são recalculados.
 */

import { ActionIcon, Alert, Button, Group, Loader, NumberInput, Select, Stack, Table, Text, Tooltip } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconAlertCircle, IconInfoCircle, IconPlus, IconRefresh, IconTrash } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'

import { api } from '@/lib/api'
import { PAPEIS_AGENTE, carregarVendedores, type VendedorOpcao } from '@/lib/comissoes'

import type { ComissoesDTO } from '../_hooks/hierarquia.types'
import { formatarMoeda, formatarPercentualOriginal } from './formatadores'

export interface AbaComissoesProps {
  dados: ComissoesDTO | null
  carregando?: boolean
  erro?: string | null
  onTentarNovamente?: () => void
  /** Orçamento (para gravar os agentes). Sem id, a aba é só leitura. */
  orcamentoId?: string
  /** Bloqueia a edição (orçamento aprovado/convertido). */
  somenteLeitura?: boolean
}

interface AgenteEdicao {
  chave: number
  vendedorId: string | null
  papel: string
  percentual: number
}

let seq = 0

export default function AbaComissoes({ dados, carregando = false, erro, onTentarNovamente, orcamentoId, somenteLeitura }: AbaComissoesProps) {
  const [vendedores, setVendedores] = useState<VendedorOpcao[]>([])
  const [edicao, setEdicao] = useState<AgenteEdicao[] | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!orcamentoId || somenteLeitura) return
    carregarVendedores().then(setVendedores).catch(() => setVendedores([]))
  }, [orcamentoId, somenteLeitura])

  const linhas = dados?.linhas ?? []
  const tiragens = dados?.tiragens ?? []
  const somaEdicao = useMemo(() => (edicao ?? []).reduce((s, a) => s + (a.percentual || 0), 0), [edicao])

  function iniciarEdicao() {
    setEdicao(linhas.map((l) => ({ chave: ++seq, vendedorId: l.vendedorId ?? null, papel: l.papel ?? 'V', percentual: l.percentual })))
  }

  async function enviar(fn: () => Promise<unknown>, msg: string) {
    setSalvando(true)
    try {
      await fn()
      setEdicao(null)
      onTentarNovamente?.()
      notifications.show({ color: 'green', title: 'Comissões', message: msg })
    } catch (e: any) {
      notifications.show({ color: 'red', title: 'Erro', message: e?.response?.data?.message || 'Falha ao gravar as comissões' })
    } finally {
      setSalvando(false)
    }
  }

  function salvar() {
    if (!orcamentoId || !edicao) return
    if (edicao.some((a) => !a.vendedorId)) {
      notifications.show({ color: 'orange', title: 'Agente obrigatório', message: 'Escolha o agente em todas as linhas (ou remova a linha).' })
      return
    }
    void enviar(
      () => api.put(`/orcamento-grafico/${orcamentoId}/comissoes`, { agentes: edicao.map((a) => ({ vendedorId: a.vendedorId, papel: a.papel, percentual: a.percentual })) }),
      'Agentes gravados. Recalcule os itens para o preço refletir o novo percentual.',
    )
  }

  function recarregar() {
    if (!orcamentoId) return
    void enviar(() => api.post(`/orcamento-grafico/${orcamentoId}/comissoes/recarregar`), 'Agentes recarregados do cadastro do cliente. Recalcule os itens para atualizar o preço.')
  }

  if (erro) {
    return (
      <Alert color="red" variant="light" icon={<IconAlertCircle size={16} />} title="Não foi possível carregar as comissões">
        <Group justify="space-between" wrap="nowrap">
          <Text size="sm">{erro}</Text>
          {onTentarNovamente && (
            <Button size="xs" variant="default" onClick={onTentarNovamente} loading={carregando}>
              Tentar novamente
            </Button>
          )}
        </Group>
      </Alert>
    )
  }

  if (!dados) {
    return (
      <Group gap="xs" py="md">
        <Loader size="sm" />
        <Text size="sm" c="dimmed">{carregando ? 'Carregando comissões…' : 'Aguardando comissões.'}</Text>
      </Group>
    )
  }

  const editavel = !!orcamentoId && !somenteLeitura

  // ── Edição dos agentes ──
  if (edicao) {
    return (
      <Stack gap="xs">
        <Table withTableBorder verticalSpacing={4} fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Agente</Table.Th>
              <Table.Th w={220}>Papel</Table.Th>
              <Table.Th w={140}>%</Table.Th>
              <Table.Th w={40} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {edicao.map((a) => (
              <Table.Tr key={a.chave}>
                <Table.Td>
                  <Select size="xs" data={vendedores} value={a.vendedorId} searchable placeholder="Escolha o agente"
                    onChange={(v) => setEdicao((ls) => ls!.map((x) => (x.chave === a.chave ? { ...x, vendedorId: v, percentual: x.percentual || (vendedores.find((o) => o.value === v)?.comissao ?? 0) } : x)))} />
                </Table.Td>
                <Table.Td>
                  <Select size="xs" data={PAPEIS_AGENTE} value={a.papel} allowDeselect={false}
                    onChange={(v) => setEdicao((ls) => ls!.map((x) => (x.chave === a.chave ? { ...x, papel: v || 'V' } : x)))} />
                </Table.Td>
                <Table.Td>
                  <NumberInput size="xs" min={0} max={100} decimalScale={4} decimalSeparator="," value={a.percentual}
                    onChange={(v) => setEdicao((ls) => ls!.map((x) => (x.chave === a.chave ? { ...x, percentual: typeof v === 'number' ? v : 0 } : x)))} />
                </Table.Td>
                <Table.Td>
                  <ActionIcon size="sm" variant="subtle" color="red" onClick={() => setEdicao((ls) => ls!.filter((x) => x.chave !== a.chave))}>
                    <IconTrash size={14} />
                  </ActionIcon>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        <Group justify="space-between">
          <Group gap="xs">
            <Button size="xs" variant="light" leftSection={<IconPlus size={14} />}
              onClick={() => setEdicao((ls) => [...(ls ?? []), { chave: ++seq, vendedorId: null, papel: 'V1', percentual: 0 }])}>
              Incluir agente
            </Button>
            <Text size="sm">Total: <b>{formatarPercentualOriginal(Math.round(somaEdicao * 10000) / 10000)}</b></Text>
          </Group>
          <Group gap="xs">
            <Button size="xs" variant="default" onClick={() => setEdicao(null)} disabled={salvando}>Cancelar</Button>
            <Button size="xs" onClick={salvar} loading={salvando}>Gravar agentes</Button>
          </Group>
        </Group>
      </Stack>
    )
  }

  // ── Leitura ──
  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Group gap={6}>
          <IconInfoCircle size={16} />
          <Text size="xs" c="dimmed">
            Agentes vindos do cadastro do cliente. A soma dos % entra nos custos de venda do preço ao recalcular os itens.
          </Text>
        </Group>
        {editavel && dados.podeAlterarPercentual === false && (
          <Tooltip label="Só o responsável pelo orçamento, supervisor autorizado ou administrador altera o percentual de comissão.">
            <Text size="xs" c="orange">Percentual protegido</Text>
          </Tooltip>
        )}
        {editavel && dados.podeAlterarPercentual !== false && (
          <Group gap="xs">
            <Tooltip label="Descarta os ajustes e carrega de novo os agentes do cadastro do cliente">
              <Button size="xs" variant="default" leftSection={<IconRefresh size={14} />} onClick={recarregar} loading={salvando}>
                Recarregar do cliente
              </Button>
            </Tooltip>
            <Button size="xs" variant="light" onClick={iniciarEdicao}>Editar agentes</Button>
          </Group>
        )}
      </Group>

      {linhas.length === 0 ? (
        <Text size="sm" c="dimmed" py="md" ta="center">
          Não há agentes de comissão neste orçamento.
        </Text>
      ) : (
        <Table striped withTableBorder verticalSpacing={4} fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Agente</Table.Th>
              <Table.Th w={70}>Papel</Table.Th>
              <Table.Th w={90} ta="right">%</Table.Th>
              {tiragens.length > 0
                ? tiragens.map((t) => (
                    <Table.Th key={t.tiragem} ta="right">Tiragem {t.tiragem.toLocaleString('pt-BR')}</Table.Th>
                  ))
                : <Table.Th ta="right">Valor</Table.Th>}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {linhas.map((l, i) => (
              <Table.Tr key={l.agenteId ?? i}>
                <Table.Td>{l.descricao}</Table.Td>
                <Table.Td>{l.papel ?? '—'}</Table.Td>
                <Table.Td ta="right">{formatarPercentualOriginal(l.percentual)}</Table.Td>
                {tiragens.length > 0
                  ? tiragens.map((t) => <Table.Td key={t.tiragem} ta="right">{formatarMoeda(t.valores[i] ?? 0)}</Table.Td>)
                  : <Table.Td ta="right">{formatarMoeda(l.valor)}</Table.Td>}
              </Table.Tr>
            ))}
          </Table.Tbody>
          <Table.Tfoot>
            <Table.Tr>
              <Table.Th colSpan={2}>Total de comissões</Table.Th>
              <Table.Th ta="right">{formatarPercentualOriginal(dados.percentualTotal ?? 0)}</Table.Th>
              {tiragens.length > 0
                ? tiragens.map((t) => <Table.Th key={t.tiragem} ta="right">{formatarMoeda(t.total)}</Table.Th>)
                : <Table.Th ta="right">{formatarMoeda(linhas.reduce((s, l) => s + l.valor, 0))}</Table.Th>}
            </Table.Tr>
          </Table.Tfoot>
        </Table>
      )}
    </Stack>
  )
}
