import { describe, expect, it } from 'vitest'
import { paramsPadraoMaterial } from './catalogo-puro'

describe('parâmetro padrão do material', () => {
  it('cobertura usa o % padrão frente do cadastro', () => {
    expect(paramsPadraoMaterial(1, { percentualDefaultFrente: '60.00' })).toEqual({ param1: 60, param2: 0 })
  })
  it('sem padrão no cadastro mantém 100%', () => {
    expect(paramsPadraoMaterial(1, { percentualDefaultFrente: null })).toEqual({ param1: 100, param2: 0 })
    expect(paramsPadraoMaterial(1)).toEqual({ param1: 100, param2: 0 })
  })
  it('outros tipos não mudam', () => {
    expect(paramsPadraoMaterial(4, { percentualDefaultFrente: 60 })).toEqual({ param1: 1, param2: null })
  })
})
