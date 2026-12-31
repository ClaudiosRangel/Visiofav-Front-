'use client'
/**
 * PCP > Pedidos em Andamento > aba "Pré-impressão": acompanha as fases da Pré-impressão do pedido
 * (Mockup, Arte, Padrão), a aprovação de cada uma e a verificação final. Só leitura: o PCP não age aqui.
 */
import { Alert, Badge, Group, Stack, Table, Text } from '@mantine/core'

export interface EtapaPre {
  etapa: string
  status: string
  ordem: number
  observacao: string | null
  dataInicio: string | null
  dataConclusao: string | null
  aprovacaoStatus: string | null
  aprovacaoForma: string | null
  aprovacaoPor: string | null
  aprovacaoEm: string | null
  aprovacaoMotivo: string | null
}
export interface PreImpressaoDetalhe { etapas: EtapaPre[]; verificadaEm: string | null; verificadaPor: string | null }

const NOME_ETAPA: Record<string, string> = { MOCKUP: 'Mockup', ARTE: 'Arte', PADRAO: 'Padrão' }
const STATUS: Record<string, { rotulo: string; cor: string }> = {
  PENDENTE: { rotulo: 'Pendente', cor: 'gray' },
  EM_ANDAMENTO: { rotulo: 'Em andamento', cor: 'blue' },
  CONCLUIDA: { rotulo: 'Concluída', cor: 'green' },
}
const APROVACAO: Record<string, { rotulo: string; cor: string }> = {
  AGUARDANDO: { rotulo: 'Aguardando aprovação', cor: 'orange' },
  APROVADA: { rotulo: 'Aprovada', cor: 'green' },
  ALTERACAO: { rotulo: 'Alteração pedida', cor: 'yellow' },
  CANCELADA: { rotulo: 'Cancelada', cor: 'red' },
}
const FORMA: Record<string, string> = {
  CLIENTE_LINK: 'link do cliente', REPRESENTANTE: 'representante', EMAIL: 'e-mail', PRESENCIAL: 'presencial',
}
const data = (v: string | null) => (v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—')

export default function PreImpressaoAcompanhamento({ dados }: { dados: PreImpressaoDetalhe | null | undefined }) {
  if (!dados) return <Text size="sm" c="dimmed">Sem informações da Pré-impressão.</Text>
  return (
    <Stack gap="sm">
      <Text size="xs" c="dimmed">Acompanhamento das fases da Pré-impressão. Somente consulta.</Text>
      {dados.verificadaEm ? (
        <Alert color="green" variant="light" p="xs">
          Verificação da Pré-impressão concluída em {data(dados.verificadaEm)}{dados.verificadaPor ? ` por ${dados.verificadaPor}` : ''}.
        </Alert>
      ) : (
        <Alert color="orange" variant="light" p="xs">A Pré-impressão ainda não deu o ok de verificação.</Alert>
      )}
      {dados.etapas.length === 0 ? (
        <Text size="sm" c="dimmed">A Pré-impressão ainda não iniciou as fases deste pedido.</Text>
      ) : (
        <Table withTableBorder striped verticalSpacing={6}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Fase</Table.Th>
              <Table.Th>Situação</Table.Th>
              <Table.Th>Início</Table.Th>
              <Table.Th>Conclusão</Table.Th>
              <Table.Th>Aprovação</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {dados.etapas.map((e) => {
              const s = STATUS[e.status] ?? { rotulo: e.status, cor: 'gray' }
              const a = e.aprovacaoStatus ? APROVACAO[e.aprovacaoStatus] ?? { rotulo: e.aprovacaoStatus, cor: 'gray' } : null
              return (
                <Table.Tr key={e.etapa}>
                  <Table.Td>
                    <Text size="sm" fw={500}>{NOME_ETAPA[e.etapa] ?? e.etapa}</Text>
                    {e.observacao && <Text size="xs" c="dimmed">{e.observacao}</Text>}
                  </Table.Td>
                  <Table.Td><Badge size="sm" variant="light" color={s.cor}>{s.rotulo}</Badge></Table.Td>
                  <Table.Td><Text size="sm">{data(e.dataInicio)}</Text></Table.Td>
                  <Table.Td><Text size="sm">{data(e.dataConclusao)}</Text></Table.Td>
                  <Table.Td>
                    {a ? (
                      <Stack gap={2}>
                        <Group gap={4}><Badge size="sm" variant="light" color={a.cor}>{a.rotulo}</Badge></Group>
                        <Text size="xs" c="dimmed">
                          {[e.aprovacaoForma ? FORMA[e.aprovacaoForma] ?? e.aprovacaoForma : null, e.aprovacaoPor, e.aprovacaoEm ? data(e.aprovacaoEm) : null]
                            .filter(Boolean).join(' · ')}
                        </Text>
                        {e.aprovacaoMotivo && <Text size="xs">{e.aprovacaoMotivo}</Text>}
                      </Stack>
                    ) : <Text size="sm" c="dimmed">—</Text>}
                  </Table.Td>
                </Table.Tr>
              )
            })}
          </Table.Tbody>
        </Table>
      )}
    </Stack>
  )
}
