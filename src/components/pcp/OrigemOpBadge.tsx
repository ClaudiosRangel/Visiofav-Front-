'use client'

/**
 * Selo de origem da OP no PCP: "Vizor" (nasceu no Vizor, inclui avulsa e manual) ou "Calcgraf"
 * (importada do PDF ou sincronizada pelo agente). O backend manda `origem` já classificado
 * (pcp/origem-op.ts); aqui só se desenha.
 */
import { Badge, Tooltip } from '@mantine/core'

export interface OrigemOp {
  grupo: 'VIZOR' | 'CALCGRAF_PDF' | 'CALCGRAF_AGENTE'
  rotulo: string
  detalhe: string
  nasceuNoVizor: boolean
  valor: string | null
}

export default function OrigemOpBadge({ origem, size = 'xs' }: { origem?: OrigemOp | null; size?: 'xs' | 'sm' }) {
  if (!origem) return null
  return (
    <Tooltip label={origem.detalhe} withArrow>
      <Badge size={size} variant={origem.nasceuNoVizor ? 'filled' : 'outline'} color={origem.nasceuNoVizor ? 'indigo' : 'orange'}>
        {origem.rotulo}
      </Badge>
    </Tooltip>
  )
}
