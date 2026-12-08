import { describe, expect, it } from 'vitest'
import { dataLocalDeTexto, textoDeDataLocal } from './data-local'

describe('datas só-dia sem deslocar pelo fuso', () => {
  it('AAAA-MM-DD vira o mesmo dia local (não o anterior)', () => {
    const d = dataLocalDeTexto('2026-12-08')!
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2026, 12, 8])
    // Data gravada com hora (ex.: 2026-12-08T15:00:00.000Z) mantém o dia do texto.
    expect(dataLocalDeTexto('2026-12-08T15:00:00.000Z')!.getDate()).toBe(8)
  })

  it('ida e volta mantém o dia', () => {
    expect(textoDeDataLocal(dataLocalDeTexto('2026-01-31'))).toBe('2026-01-31')
    expect(textoDeDataLocal(new Date(2026, 11, 8))).toBe('2026-12-08')
  })

  it('vazio', () => {
    expect(dataLocalDeTexto('')).toBeNull()
    expect(textoDeDataLocal(null)).toBeUndefined()
  })
})
