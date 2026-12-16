'use client'
/**
 * Resumo técnico COMPACTO do pedido e do orçamento ligado, para a Pré-impressão.
 * Só dados técnicos (sem preço, custo ou margem). Uma grade densa de rótulo/valor + itens do orçamento.
 */
import { useEffect, useState } from 'react'
import { Alert, Badge, Group, Loader, Paper, SimpleGrid, Text } from '@mantine/core'
import { api } from '@/lib/api'
import EntregaPedidoBloco from './EntregaPedidoBloco'
import ExplicacaoArteBloco from './ExplicacaoArteBloco'

interface Item {
  sequencia: number
  descricao: string | null
  quantidade: number
  papel: string | null
  gramatura: number | null
  numCores: number
  siglaAcabado: string | null
}
interface Resumo {
  numero: number
  cliente: string | null
  produto: string | null
  rotuloOperacao: string
  tipoEmbalagem: string | null
  quantidade: number | null
  tiragens: string | null
  cartao: string | null
  gramatura: string | null
  medidas: string | null
  variacoesArte: string | null
  acabamentos: string | null
  acondicionamento: string | null
  quantidadePorVolume: string | null
  matriz: string | null
  siglaAcabado: string | null
  dataEntrega: string | null
  exigeAmostra: boolean
  observacoes: string | null
  explicacaoArte?: string | null
  programacaoEntrega?: string | null
  enderecoEntrega?: string | null
  enderecoCliente?: string | null
  alteracoesRep?: Array<{ em: string; itens: Array<{ rotulo: string; antes: string; depois: string }> }>
  audiosExplicacao?: Array<{ id: string; nome: string; tipo: string }>
  orcamento: { id: string; numero: number; etapaCalculo: string | null; itens: Item[] } | null
}

const ETAPA_CALCULO: Record<string, string> = {
  AGUARDANDO: 'A orçar', EM_CALCULO: 'Em cálculo', VALIDAR: 'Aguardando validação', VALIDADO: 'Validado',
}

function dataBr(v: string | null): string | null {
  return v ? new Date(`${v.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : null
}

function Campo({ rotulo, valor }: { rotulo: string; valor: unknown }) {
  const v = valor == null || valor === '' ? '—' : String(valor)
  return (
    <div style={{ minWidth: 0 }}>
      <Text size="10px" c="dimmed" tt="uppercase" lh={1.2}>{rotulo}</Text>
      <Text size="xs" lh={1.3} style={{ wordBreak: 'break-word' }}>{v}</Text>
    </div>
  )
}

export default function ResumoTecnicoCompacto({ pedidoId }: { pedidoId: string }) {
  const [r, setR] = useState<Resumo | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    setR(null)
    setErro(null)
    api.get<Resumo>(`/orcamento-grafico/pedidos-proposta/${pedidoId}/resumo-tecnico`)
      .then(({ data }) => { if (vivo) setR(data) })
      .catch((e) => { if (vivo) setErro(e?.response?.data?.message || 'Não foi possível carregar o resumo.') })
    return () => { vivo = false }
  }, [pedidoId])

  if (erro) return <Alert color="red" p="xs">{erro}</Alert>
  if (!r) return <Loader size="xs" />

  return (
    <Paper withBorder p="xs" radius="md">
      <Group justify="space-between" mb={6} wrap="wrap" gap={6}>
        <Group gap={6}>
          <Text fw={600} size="sm">Pedido e orçamento</Text>
          <Badge size="xs" variant="light">{r.rotuloOperacao}</Badge>
          {r.exigeAmostra && <Badge size="xs" color="grape" variant="light">Exige amostra</Badge>}
          {r.siglaAcabado && <Badge size="xs" color="indigo" variant="light">Sigla {r.siglaAcabado}</Badge>}
        </Group>
        {r.orcamento ? (
          <Group gap={6}>
            <Badge size="xs" variant="outline">Orçamento {r.orcamento.numero}</Badge>
            {r.orcamento.etapaCalculo && <Badge size="xs" color="blue" variant="light">{ETAPA_CALCULO[r.orcamento.etapaCalculo] ?? r.orcamento.etapaCalculo}</Badge>}
          </Group>
        ) : (
          <Badge size="xs" color="gray" variant="light">Sem orçamento ainda</Badge>
        )}
      </Group>

      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing={8} verticalSpacing={6}>
        <Campo rotulo="Produto" valor={r.produto} />
        <Campo rotulo="Embalagem" valor={r.tipoEmbalagem} />
        <Campo rotulo="Quantidade" valor={r.quantidade?.toLocaleString('pt-BR')} />
        <Campo rotulo="Tiragens" valor={r.tiragens} />
        <Campo rotulo="Cartão" valor={r.cartao} />
        <Campo rotulo="Gramatura" valor={r.gramatura} />
        <Campo rotulo="Medidas (C x L x A)" valor={r.medidas} />
        <Campo rotulo="Cores / variações" valor={r.variacoesArte} />
        <Campo rotulo="Acabamentos" valor={r.acabamentos} />
        <Campo rotulo="Acondicionamento" valor={r.acondicionamento ? `${r.acondicionamento}${r.quantidadePorVolume ? ` · ${r.quantidadePorVolume}/vol.` : ''}` : null} />
        <Campo rotulo="Matriz" valor={r.matriz} />
        <Campo rotulo="Entrega" valor={dataBr(r.dataEntrega)} />
      </SimpleGrid>

      <div style={{ marginTop: 6 }}>
        <EntregaPedidoBloco compacto pedidoId={pedidoId} dados={r} />
        <ExplicacaoArteBloco compacto pedidoId={pedidoId} texto={r.explicacaoArte} audios={r.audiosExplicacao ?? []} />
      </div>
      {r.observacoes && (
        <Text size="xs" c="dimmed" mt={6} lineClamp={3} title={r.observacoes}>Obs.: {r.observacoes}</Text>
      )}

      {r.orcamento && r.orcamento.itens.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <Text size="10px" c="dimmed" tt="uppercase" mb={2}>Itens do orçamento</Text>
          {r.orcamento.itens.map((i) => (
            <Text key={i.sequencia} size="xs" lh={1.35}>
              <b>{i.sequencia}.</b> {i.descricao || 'Item'} · {i.quantidade.toLocaleString('pt-BR')} un
              {i.papel ? ` · ${i.papel}${i.gramatura ? ` ${i.gramatura} g` : ''}` : ''} · {i.numCores} cor(es)
              {i.siglaAcabado ? ` · sigla ${i.siglaAcabado}` : ''}
            </Text>
          ))}
        </div>
      )}
    </Paper>
  )
}
