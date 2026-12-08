/**
 * Datas "só dia" do formulário (AAAA-MM-DD) no fuso local. `new Date('2026-12-08')` é meia-noite UTC e, no
 * Brasil, aparece como 07/12; aqui a data é montada no dia local certo. Puro.
 */
export function dataLocalDeTexto(v: string | null | undefined): Date | null {
  if (!v) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v))
  if (!m) {
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** Date (do seletor) → AAAA-MM-DD pelo dia local. */
export function textoDeDataLocal(d: Date | string | null | undefined): string | undefined {
  if (!d) return undefined
  const x = typeof d === 'string' ? dataLocalDeTexto(d) : d
  if (!x || Number.isNaN(x.getTime())) return undefined
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}
