
/**
 * SecaoFechamento — seção "Fechamento" do Editor de Item do Orçamento Gráfico.
 *
 * Reaproveita o sub-form `StepRevisao` (do wizard `/novo`), que mostra o custo de produção e, para
 * cada tiragem, o valor total com 10%, 20% e 30% de margem. O cálculo é do backend — esta seção não
 * recalcula nem persiste nada.
 *
 * A antiga "pré-visualização de faixas de margem" (com CEV simulável) saiu: repetia os valores por
 * tiragem e poluía a tela. As props de base/CEV/margem continuam aceitas para não quebrar quem chama.
 */

import StepRevisao from '../../novo/StepRevisao'
import type { WizardFormData } from '../../novo/page'

interface Props {
  formData: WizardFormData
  updateForm: (partial: Partial<WizardFormData>) => void
  baseCusto?: number | null
  cevPct?: number | null
  margemAtualPct?: number | null
}

export default function SecaoFechamento({ formData, updateForm }: Props) {
  return <StepRevisao formData={formData} updateForm={updateForm} />
}
