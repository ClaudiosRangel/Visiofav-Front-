/**
 * Layout de rotas PÚBLICAS (sem autenticação) — grupo (publico).
 * Fornece APENAS o tema Mantine; NÃO monta EmpresaProvider/QueryProvider/auth
 * (que disparam GET /empresas/minhas e redirecionam para /login quando não há
 * token). Usado pela página pública de aprovação de arte do cliente.
 *
 * Tema SEMPRE claro: a página é aberta pelo cliente da empresa (não pelo usuário do ERP), o logo da
 * empresa tem letras escuras e o desenho é para fundo claro; não herda o tema escuro do navegador.
 */
'use client'
import { MantineProvider } from '@mantine/core'
import { theme } from '@/theme'

export default function PublicoLayout({ children }: { children: React.ReactNode }) {
  return (
    <MantineProvider theme={theme} forceColorScheme="light">
      {children}
    </MantineProvider>
  )
}
