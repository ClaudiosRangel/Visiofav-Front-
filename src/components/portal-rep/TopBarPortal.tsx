'use client'

/**
 * Barra superior do Portal do Representante: título e subtítulo da tela, busca rápida
 * (clientes e orçamentos), notificações, calendário, conversas com o Comercial e menu do usuário.
 */
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  ActionIcon, Avatar, Box, Group, Indicator, Menu, Paper, Popover, ScrollArea, Stack, Text, TextInput, Tooltip, UnstyledButton,
} from '@mantine/core'
import { DatePicker } from '@mantine/dates'
import { IconBell, IconCalendar, IconFileInvoice, IconKey, IconLogout, IconSearch, IconUser, IconUsers } from '@tabler/icons-react'
import { usePortalRepClientes } from '@/data/hooks/portal-rep-app/usePortalRepClientes'
import { usePortalRepOrcamentos } from '@/data/hooks/portal-rep-app/usePortalRepOrcamentos'
import ConversasPortalRep from './ConversasPortalRep'
import { iniciais } from './SidebarDesktop'

interface TituloTela { titulo: string; subtitulo: string }

export function tituloDaTela(pathname: string, nome?: string): TituloTela {
  const primeiro = (nome || '').trim().split(/\s+/)[0]
  const p = pathname.replace(/\/+$/, '')
  if (p.startsWith('/portal-rep/dashboard')) {
    return { titulo: 'Dashboard', subtitulo: `Olá${primeiro ? ` ${primeiro}` : ''}, bem-vindo de volta! • Visão geral de vendas e operações` }
  }
  if (p === '/portal-rep/clientes/novo') return { titulo: 'Clientes', subtitulo: 'Cadastro de novo cliente' }
  if (p.startsWith('/portal-rep/clientes/')) return { titulo: 'Clientes', subtitulo: 'Detalhe do cliente' }
  if (p.startsWith('/portal-rep/clientes')) return { titulo: 'Clientes', subtitulo: 'Sua carteira de clientes' }
  if (p === '/portal-rep/orcamentos/novo') return { titulo: 'Orçamentos', subtitulo: 'Nova solicitação de orçamento' }
  if (p.startsWith('/portal-rep/orcamentos/')) return { titulo: 'Orçamentos', subtitulo: 'Detalhe da solicitação' }
  if (p.startsWith('/portal-rep/orcamentos')) return { titulo: 'Orçamentos', subtitulo: 'Solicitações enviadas ao Comercial' }
  if (p.startsWith('/portal-rep/acompanhamento')) return { titulo: 'Acompanhamento', subtitulo: 'Em que etapa está cada orçamento' }
  if (p.startsWith('/portal-rep/pipeline/')) return { titulo: 'Pipeline', subtitulo: 'Linha do tempo do pedido' }
  if (p.startsWith('/portal-rep/pipeline')) return { titulo: 'Pipeline', subtitulo: 'Pedidos do orçamento à entrega' }
  if (p.startsWith('/portal-rep/comissoes')) return { titulo: 'Comissões', subtitulo: 'Comissões projetadas e realizadas' }
  if (p.startsWith('/portal-rep/notificacoes')) return { titulo: 'Notificações', subtitulo: 'Avisos do Comercial e do sistema' }
  if (p.startsWith('/portal-rep/perfil')) return { titulo: 'Perfil', subtitulo: 'Seus dados e senha' }
  return { titulo: 'Portal do Representante', subtitulo: '' }
}

function normalizar(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function BuscaRapida() {
  const router = useRouter()
  const [termo, setTermo] = useState('')
  const [aberto, setAberto] = useState(false)
  const clientes = usePortalRepClientes()
  const orcamentos = usePortalRepOrcamentos()

  const resultados = useMemo(() => {
    const t = normalizar(termo.trim())
    if (t.length < 2) return { clientes: [], orcamentos: [] }
    const soDigitos = t.replace(/\D/g, '')
    const cl = (clientes.data ?? []).filter((c) => {
      const txt = normalizar(`${c.razaoSocial} ${c.nomeFantasia ?? ''} ${c.cidade ?? ''}`)
      return txt.includes(t) || (soDigitos.length >= 3 && (c.cpfCnpj || '').replace(/\D/g, '').includes(soDigitos))
    }).slice(0, 5)
    const orc = (orcamentos.data ?? []).filter((o) =>
      normalizar(`${o.clienteNome ?? ''} ${o.tipoEmbalagem ?? ''}`).includes(t)).slice(0, 5)
    return { clientes: cl, orcamentos: orc }
  }, [termo, clientes.data, orcamentos.data])

  const ir = (href: string) => { setAberto(false); setTermo(''); router.push(href) }
  const total = resultados.clientes.length + resultados.orcamentos.length

  return (
    <Popover opened={aberto && termo.trim().length >= 2} onChange={setAberto} position="bottom-start" width={360} shadow="md" radius="md">
      <Popover.Target>
        <TextInput
          placeholder="Buscar..."
          leftSection={<IconSearch size={16} />}
          radius="md"
          w={260}
          value={termo}
          onChange={(e) => { setTermo(e.currentTarget.value); setAberto(true) }}
          onFocus={() => setAberto(true)}
          onBlur={() => setTimeout(() => setAberto(false), 150)}
          styles={{ input: { background: 'var(--mantine-color-gray-0)' } }}
        />
      </Popover.Target>
      <Popover.Dropdown p={6}>
        {total === 0 ? (
          <Text size="sm" c="dimmed" p="xs">Nada encontrado.</Text>
        ) : (
          <ScrollArea.Autosize mah={360}>
            <Stack gap={2}>
              {resultados.clientes.length > 0 && <Text size="xs" fw={700} c="dimmed" px="xs" pt={4}>CLIENTES</Text>}
              {resultados.clientes.map((c) => (
                <UnstyledButton key={c.id} onMouseDown={() => ir(`/portal-rep/clientes/${c.id}`)} className="portal-busca-item">
                  <Group gap="xs" wrap="nowrap" p={6}>
                    <IconUsers size={16} color="var(--mantine-color-green-7)" />
                    <Box style={{ minWidth: 0 }}>
                      <Text size="sm" truncate="end">{c.nomeFantasia || c.razaoSocial}</Text>
                      <Text size="xs" c="dimmed" truncate="end">{[c.cidade, c.uf].filter(Boolean).join(' / ')}</Text>
                    </Box>
                  </Group>
                </UnstyledButton>
              ))}
              {resultados.orcamentos.length > 0 && <Text size="xs" fw={700} c="dimmed" px="xs" pt={4}>ORÇAMENTOS</Text>}
              {resultados.orcamentos.map((o) => (
                <UnstyledButton key={o.id} onMouseDown={() => ir(`/portal-rep/orcamentos/${o.id}`)} className="portal-busca-item">
                  <Group gap="xs" wrap="nowrap" p={6}>
                    <IconFileInvoice size={16} color="var(--mantine-color-blue-6)" />
                    <Box style={{ minWidth: 0 }}>
                      <Text size="sm" truncate="end">{o.clienteNome || 'Cliente'}</Text>
                      <Text size="xs" c="dimmed" truncate="end">{o.tipoEmbalagem}{o.quantidade ? ` — Qtd: ${o.quantidade.toLocaleString('pt-BR')}` : ''}</Text>
                    </Box>
                  </Group>
                </UnstyledButton>
              ))}
            </Stack>
          </ScrollArea.Autosize>
        )}
      </Popover.Dropdown>
    </Popover>
  )
}

export default function TopBarPortal({
  representanteNome, notificationCount, onLogout,
}: { representanteNome?: string; notificationCount: number; onLogout: () => void }) {
  const pathname = usePathname()
  const router = useRouter()
  const { titulo, subtitulo } = tituloDaTela(pathname, representanteNome)

  return (
    <Paper
      component="header"
      radius={0}
      px={{ base: 'sm', md: 'xl' }}
      py={{ base: 8, md: 12 }}
      style={{
        position: 'sticky', top: 0, zIndex: 90, borderBottom: '1px solid var(--mantine-color-gray-2)',
        background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(8px)',
      }}
    >
      <Group justify="space-between" wrap="nowrap" gap="sm">
        <Box style={{ minWidth: 0 }}>
          <Text fw={800} size="xl" lh={1.15} truncate="end">{titulo}</Text>
          {subtitulo && <Text size="xs" c="dimmed" truncate="end" className="hidden sm:block">{subtitulo}</Text>}
        </Box>

        <Group gap={8} wrap="nowrap">
          <Box className="hidden lg:block"><BuscaRapida /></Box>

          <Tooltip label="Notificações" withArrow>
            <Indicator label={notificationCount > 99 ? '99+' : notificationCount} size={16} color="red" disabled={notificationCount <= 0} offset={4}>
              <ActionIcon component={Link} href="/portal-rep/notificacoes" variant="subtle" color="gray" size="lg" radius="md" aria-label="Notificações">
                <IconBell size={20} />
              </ActionIcon>
            </Indicator>
          </Tooltip>

          <Popover position="bottom-end" shadow="md" radius="md">
            <Popover.Target>
              <Tooltip label="Calendário" withArrow>
                <ActionIcon variant="subtle" color="gray" size="lg" radius="md" className="hidden sm:flex" aria-label="Calendário">
                  <IconCalendar size={20} />
                </ActionIcon>
              </Tooltip>
            </Popover.Target>
            <Popover.Dropdown>
              <Text size="xs" c="dimmed" mb={6}>
                Hoje: {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
              </Text>
              <DatePicker defaultDate={new Date()} value={new Date()} onChange={() => router.push('/portal-rep/acompanhamento')} />
              <Text size="xs" c="dimmed" mt={6}>Clique numa data para ver o acompanhamento.</Text>
            </Popover.Dropdown>
          </Popover>

          <ConversasPortalRep />

          <Menu position="bottom-end" shadow="md" radius="md" width={200}>
            <Menu.Target>
              <UnstyledButton aria-label="Menu do usuário">
                <Avatar radius="xl" size={36} color="green" variant="filled">{iniciais(representanteNome)}</Avatar>
              </UnstyledButton>
            </Menu.Target>
            <Menu.Dropdown>
              {representanteNome && <Menu.Label>{representanteNome}</Menu.Label>}
              <Menu.Item leftSection={<IconUser size={16} />} component={Link} href="/portal-rep/perfil">Meu perfil</Menu.Item>
              <Menu.Item leftSection={<IconKey size={16} />} component={Link} href="/portal-rep/trocar-senha">Trocar senha</Menu.Item>
              <Menu.Divider />
              <Menu.Item color="red" leftSection={<IconLogout size={16} />} onClick={onLogout}>Sair</Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>
    </Paper>
  )
}
