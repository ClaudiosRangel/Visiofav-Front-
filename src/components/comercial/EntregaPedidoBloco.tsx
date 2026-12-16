'use client'
/**
 * Entrega do pedido para todos os setores: datas/quantidades, local de entrega (endereço completo)
 * e as alterações que o representante fez depois do envio.
 */
import { useEffect, useState } from 'react'
import { Alert, Paper, Stack, Text } from '@mantine/core'
import { IconTruckDelivery } from '@tabler/icons-react'
import { api } from '@/lib/api'

export interface DadosEntregaPedido {
  programacaoEntrega?: string | null
  enderecoEntrega?: string | null
  enderecoCliente?: string | null
  alteracoesRep?: Array<{ em: string; itens: Array<{ rotulo: string; antes: string; depois: string }> }>
}

function data(iso: string) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export default function EntregaPedidoBloco({
  pedidoId, dados, compacto,
}: { pedidoId: string; dados?: DadosEntregaPedido; compacto?: boolean }) {
  const [d, setD] = useState<DadosEntregaPedido | null>(dados ?? null)
  useEffect(() => {
    if (dados) { setD(dados); return }
    let ativo = true
    api.get(`/orcamento-grafico/pedidos-proposta/${pedidoId}/resumo-tecnico`)
      .then(({ data: r }) => { if (ativo) setD(r) })
      .catch(() => { if (ativo) setD({}) })
    return () => { ativo = false }
  }, [pedidoId, dados])

  if (!d) return null
  const ultima = d.alteracoesRep && d.alteracoesRep.length ? d.alteracoesRep[d.alteracoesRep.length - 1] : null
  if (!d.programacaoEntrega && !d.enderecoEntrega && !ultima) return null
  const tam = compacto ? 'xs' : 'sm'
  return (
    <Stack gap={6}>
      {ultima && (
        <Alert color="orange" variant="light" p="xs" title={`Alterado pelo representante em ${data(ultima.em)}`}>
          {ultima.itens.map((i, k) => (
            <Text key={k} size="xs">{i.rotulo}: {i.antes || 'vazio'} → <b>{i.depois || 'vazio'}</b></Text>
          ))}
        </Alert>
      )}
      {(d.programacaoEntrega || d.enderecoEntrega) && (
        <Paper withBorder p={compacto ? 'xs' : 'sm'} radius="md">
          <Stack gap={4}>
            <Text size={tam} fw={600} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <IconTruckDelivery size={15} /> Entrega
            </Text>
            {d.programacaoEntrega && (
              <div><Text size="10px" c="dimmed" tt="uppercase">Datas</Text><Text size={tam}>{d.programacaoEntrega}</Text></div>
            )}
            {d.enderecoEntrega && (
              <div><Text size="10px" c="dimmed" tt="uppercase">Local de entrega</Text><Text size={tam}>{d.enderecoEntrega}</Text></div>
            )}
            {d.enderecoCliente && d.enderecoCliente !== d.enderecoEntrega && (
              <div><Text size="10px" c="dimmed" tt="uppercase">Endereço do cliente</Text><Text size={tam}>{d.enderecoCliente}</Text></div>
            )}
          </Stack>
        </Paper>
      )}
    </Stack>
  )
}
