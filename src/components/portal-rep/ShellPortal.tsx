'use client'

/**
 * Moldura das telas autenticadas do Portal do Representante: barra lateral escura (desktop),
 * barra superior com título/busca/notificações/conversas, área de conteúdo em fundo claro e
 * barra inferior no celular. Todas as telas do portal herdam este visual.
 */
import { useCountNaoLidas } from '@/data/hooks/portal-rep-app/usePortalRepNotificacoes'
import { BottomNav } from './BottomNav'
import SidebarDesktop, { LARGURA_SIDEBAR } from './SidebarDesktop'
import TopBarPortal from './TopBarPortal'
import './portal-rep-shell.css'

export default function ShellPortal({
  children, representanteNome, onLogout,
}: { children: React.ReactNode; representanteNome?: string; onLogout: () => void }) {
  const { data: naoLidas } = useCountNaoLidas()
  const notificationCount = typeof naoLidas === 'number' ? naoLidas : 0

  return (
    <div className="portal-shell">
      <SidebarDesktop notificationCount={notificationCount} onLogout={onLogout} representanteNome={representanteNome} />
      <div className="portal-shell-conteudo" style={{ ['--portal-sidebar' as string]: `${LARGURA_SIDEBAR}px` }}>
        <TopBarPortal representanteNome={representanteNome} notificationCount={notificationCount} onLogout={onLogout} />
        <main className="portal-shell-main">{children}</main>
      </div>
      <BottomNav notificationCount={notificationCount} />
    </div>
  )
}
