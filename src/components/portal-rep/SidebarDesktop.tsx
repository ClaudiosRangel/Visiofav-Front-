'use client'

/**
 * Barra lateral do Portal do Representante (desktop): fundo verde-escuro, avatar com o
 * nome do representante, item ativo destacado e contador de notificações.
 */
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Avatar, Badge, Box, Group, Stack, Text, UnstyledButton } from '@mantine/core'
import LogoEmpresa from '@/components/comercial/LogoEmpresa'
import { usePortalRepEmpresa } from '@/data/hooks/portal-rep-app/usePortalRepEmpresa'
import {
  IconBell, IconCash, IconChecklist, IconFileInvoice, IconLayoutDashboard, IconLogout, IconTimeline, IconUser, IconUsers,
} from '@tabler/icons-react'

interface SidebarDesktopProps {
  notificationCount: number
  onLogout: () => void
  representanteNome?: string
}

interface NavItem {
  icon: React.ElementType
  label: string
  href: string
  badge?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { icon: IconLayoutDashboard, label: 'Dashboard', href: '/portal-rep/dashboard' },
  { icon: IconUsers, label: 'Clientes', href: '/portal-rep/clientes' },
  { icon: IconFileInvoice, label: 'Orçamentos', href: '/portal-rep/orcamentos' },
  { icon: IconChecklist, label: 'Acompanhamento', href: '/portal-rep/acompanhamento' },
  { icon: IconTimeline, label: 'Pipeline', href: '/portal-rep/pipeline' },
  { icon: IconCash, label: 'Comissões', href: '/portal-rep/comissoes' },
  { icon: IconBell, label: 'Notificações', href: '/portal-rep/notificacoes', badge: true },
  { icon: IconUser, label: 'Perfil', href: '/portal-rep/perfil' },
]

export function iniciais(nome?: string) {
  const partes = (nome || '').trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return 'R'
  return ((partes[0][0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase()
}

export const LARGURA_SIDEBAR = 232

export default function SidebarDesktop({ notificationCount, onLogout, representanteNome }: SidebarDesktopProps) {
  const pathname = usePathname()
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/')
  const primeiroNome = (representanteNome || '').trim().split(/\s+/)[0] || 'Representante'
  const { data: empresa } = usePortalRepEmpresa()

  return (
    <nav
      className="hidden md:flex"
      style={{
        position: 'fixed', left: 0, top: 0, height: '100vh', width: LARGURA_SIDEBAR, zIndex: 100,
        background: 'linear-gradient(180deg, #11402c 0%, #0c3323 55%, #0a2b1e 100%)',
        color: '#e7f5ee', display: 'flex', flexDirection: 'column',
        boxShadow: '2px 0 12px rgba(0,0,0,0.08)',
      }}
    >
      <Group gap="sm" wrap="nowrap" px="md" pt={20} pb={16} style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <Avatar radius="xl" size={40} color="green" variant="filled" style={{ border: '2px solid rgba(255,255,255,0.25)' }}>
          {iniciais(representanteNome)}
        </Avatar>
        <Box style={{ minWidth: 0 }}>
          <Text fw={800} size="md" c="white" lh={1.1}>Vizor ERP</Text>
          <Text size="xs" c="rgba(231,245,238,0.7)" truncate="end">{primeiroNome}</Text>
        </Box>
      </Group>

      {/* Logo da empresa (só aqui no menu lateral; a barra superior não leva logo) */}
      {empresa && (
        <Box px="md" py={14} style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <Text size="10px" tt="uppercase" c="rgba(231,245,238,0.55)" mb={6} lh={1.1}>Representante / Parceiro</Text>
          <LogoEmpresa cnpj={empresa.cnpj} nome={empresa.nome} variante="claro" altura={58} />
        </Box>
      )}

      <Stack gap={4} style={{ flex: 1, padding: '14px 10px 0', overflowY: 'auto' }}>
        {NAV_ITEMS.map((item) => {
          const ativo = isActive(item.href)
          return (
            <UnstyledButton
              key={item.href}
              component={Link}
              href={item.href}
              className={`portal-nav-item${ativo ? ' ativo' : ''}`}
              style={{
                display: 'flex', alignItems: 'center', gap: 12, padding: '9px 12px', borderRadius: 10,
                background: ativo ? 'linear-gradient(90deg, #1fb36b, #18a05e)' : 'transparent',
                color: ativo ? '#ffffff' : 'rgba(231,245,238,0.82)',
                boxShadow: ativo ? '0 4px 14px rgba(31,179,107,0.35)' : undefined,
                transition: 'background 150ms, color 150ms',
              }}
            >
              <item.icon size={19} stroke={1.7} />
              <Text size="sm" fw={ativo ? 700 : 500} style={{ flex: 1 }} c="inherit">{item.label}</Text>
              {item.badge && notificationCount > 0 && (
                <Badge size="sm" variant="filled" color={ativo ? 'white' : 'green'} c={ativo ? 'green' : undefined} circle={notificationCount <= 9}>
                  {notificationCount > 99 ? '99+' : notificationCount}
                </Badge>
              )}
            </UnstyledButton>
          )
        })}
      </Stack>

      <Box px={10} pb={16} pt={10} style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <UnstyledButton
          onClick={onLogout}
          className="portal-nav-item"
          style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 12px', borderRadius: 10, width: '100%', color: '#ff8a8a' }}
        >
          <IconLogout size={19} stroke={1.7} />
          <Text size="sm" fw={500} c="inherit">Sair</Text>
        </UnstyledButton>
      </Box>
    </nav>
  )
}
