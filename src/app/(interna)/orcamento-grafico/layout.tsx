'use client'

/**
 * Layout do módulo Orçamento Gráfico: liga a fonte maior (títulos dos campos, valores dos campos e
 * grids) enquanto o usuário está no módulo. A classe vai no <body> para valer também nas janelas e
 * gavetas (que o Mantine abre fora da página). Regras em `globals.css` (`.orcamento-fonte-maior`).
 */
import { useEffect, type ReactNode } from 'react'

const CLASSE_FONTE_ORCAMENTO = 'orcamento-fonte-maior'

export default function OrcamentoGraficoLayout({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.body.classList.add(CLASSE_FONTE_ORCAMENTO)
    return () => document.body.classList.remove(CLASSE_FONTE_ORCAMENTO)
  }, [])
  return <>{children}</>
}
