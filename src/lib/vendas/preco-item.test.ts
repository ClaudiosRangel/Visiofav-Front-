import { describe, expect, it } from 'vitest'
import { precoUnitarioDoItem } from './preco-item'

describe('precoUnitarioDoItem', () => {
  it('usa o precoBase que a API devolve (não existe precoUnitario no banco)', () => {
    expect(precoUnitarioDoItem({ precoBase: 0.235, precoFinal: 0.235, quantidade: 3750, valorTotal: 881.25 })).toBe(0.235)
  })

  it('aceita Decimal serializado como texto', () => {
    expect(precoUnitarioDoItem({ precoBase: '12.5000' })).toBe(12.5)
  })

  it('item antigo sem preço base: deriva do total', () => {
    expect(precoUnitarioDoItem({ valorTotal: 881.25, quantidade: 3750 })).toBeCloseTo(0.235, 6)
  })

  it('preço do formulário tem prioridade', () => {
    expect(precoUnitarioDoItem({ precoUnitario: 2, precoBase: 1 })).toBe(2)
  })

  it('sem dados: 0', () => {
    expect(precoUnitarioDoItem({})).toBe(0)
  })
})
