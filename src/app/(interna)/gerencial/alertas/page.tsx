'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { Badge, Button, Card, Group, SimpleGrid, Stack, Text, ThemeIcon } from '@mantine/core'
import { IconAlertTriangle, IconChevronRight, IconCircleCheck } from '@tabler/icons-react'
import {
  baixarCsv, Carregando, CartaoIndicador, COR_GRAVIDADE, ErroCarga, GerencialCabecalho, rotaDaTela, ROTULO_GRAVIDADE,
  SemAcesso, useAcessoTela, useDadosGerencial, usePeriodoGerencial,
  type GravidadeAlerta, type TelaGerencial,
} from '../_componentes/gerencial-ui'

interface Alerta { id: string; gravidade: GravidadeAlerta; titulo: string; detalhe: string; tela: TelaGerencial }

export default function GerencialAlertasPage() {
  useEffect(() => { document.title = 'Vizor - Gerencial - Alertas' }, [])
  const acesso = useAcessoTela('alertas')
  const periodoCtl = usePeriodoGerencial()
  const { dados, carregando, erro, recarregar } = useDadosGerencial<{ alertas: Alerta[] }>('/gerencial/alertas', periodoCtl.periodo, acesso.estado === 'liberado')

  if (acesso.estado === 'carregando') return <Carregando />
  if (acesso.estado === 'negado') return <SemAcesso />

  const alertas = dados?.alertas ?? []
  const contar = (g: GravidadeAlerta) => alertas.filter((a) => a.gravidade === g).length

  return (
    <Stack gap="md">
      <GerencialCabecalho
        titulo="Alertas"
        subtitulo="O que precisa de decisão agora, em ordem de gravidade."
        periodoCtl={periodoCtl}
        tela="alertas"
        aoExportarCsv={dados ? () => baixarCsv(`gerencial-alertas-${periodoCtl.periodo.inicio}`, ['Gravidade', 'Alerta', 'Detalhe'], alertas.map((a) => [ROTULO_GRAVIDADE[a.gravidade], a.titulo, a.detalhe])) : undefined}
      />

      {carregando && !dados ? <Carregando /> : erro ? <ErroCarga mensagem={erro} aoTentar={recarregar} /> : (
        <>
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
            <CartaoIndicador rotulo="Gravidade alta" valor={String(contar('alta'))} semaforo={contar('alta') > 0 ? 'vermelho' : 'verde'} icone={<span />} />
            <CartaoIndicador rotulo="Gravidade média" valor={String(contar('media'))} semaforo={contar('media') > 0 ? 'ambar' : 'verde'} icone={<span />} />
            <CartaoIndicador rotulo="Gravidade baixa" valor={String(contar('baixa'))} icone={<span />} />
          </SimpleGrid>

          {alertas.length === 0 ? (
            <Card withBorder radius="md" p="xl">
              <Group justify="center" gap="sm">
                <ThemeIcon color="teal" variant="light" radius="xl" size="lg"><IconCircleCheck size={20} /></ThemeIcon>
                <Text fw={600}>Nenhum alerta no período. Tudo dentro do esperado.</Text>
              </Group>
              <Text size="xs" c="dimmed" ta="center" mt="xs">Alertas de margem, desvio, prazo e conversão dependem das metas cadastradas.</Text>
            </Card>
          ) : (
            <Stack gap="sm">
              {alertas.map((a) => (
                <Card key={a.id} withBorder radius="md" padding="md" style={{ borderLeft: `5px solid var(--mantine-color-${COR_GRAVIDADE[a.gravidade]}-6)` }}>
                  <Group justify="space-between" wrap="nowrap" align="center">
                    <Group gap="md" wrap="nowrap" align="flex-start">
                      <ThemeIcon color={COR_GRAVIDADE[a.gravidade]} variant="light" radius="xl" size="lg"><IconAlertTriangle size={18} /></ThemeIcon>
                      <div>
                        <Group gap="xs">
                          <Text fw={700}>{a.titulo}</Text>
                          <Badge size="xs" variant="light" color={COR_GRAVIDADE[a.gravidade]}>{ROTULO_GRAVIDADE[a.gravidade]}</Badge>
                        </Group>
                        <Text size="sm" c="dimmed">{a.detalhe}</Text>
                      </div>
                    </Group>
                    <Button component={Link} href={rotaDaTela(a.tela)} size="xs" variant="light" rightSection={<IconChevronRight size={14} />}>Analisar</Button>
                  </Group>
                </Card>
              ))}
            </Stack>
          )}
        </>
      )}
    </Stack>
  )
}
