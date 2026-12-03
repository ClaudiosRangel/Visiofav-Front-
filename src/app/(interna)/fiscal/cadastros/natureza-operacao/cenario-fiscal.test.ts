import { describe, expect, it } from 'vitest'
import { corpoCenario, formDaNatureza, pendenciasCenario, textoCondicoes, textoSobrescritas } from './cenario-fiscal'

describe('cenário fiscal da natureza (puro)', () => {
  it('form ↔ corpo: vazio vira null, números ficam números', () => {
    const f = formDaNatureza({ cfopSaida: '5101', icmsAliquotaInterna: '20.00', pisAliquota: 1.65 } as never)
    expect(f.cfopInterno).toBe('5101')
    const b = corpoCenario({ ...f, cfopInterestadual: ' ', icmsCst: '00' })
    expect(b).toMatchObject({ cfopInterno: '5101', cfopInterestadual: null, icmsAliquotaInterna: 20, pisAliquota: 1.65, icmsCst: '00', icmsReducao: null })
  })
  it('pendências só com o cenário ligado', () => {
    const f = formDaNatureza(null)
    expect(pendenciasCenario(f)).toEqual([])
    expect(pendenciasCenario({ ...f, usaCenarioFiscal: true }).length).toBe(4)
    expect(pendenciasCenario({ ...f, usaCenarioFiscal: true, cfopInterno: '5101', icmsCst: '00', pisCst: '01', cofinsCst: '01', ipiCst: '50' })).toEqual([])
  })
  it('textos de condição e sobrescrita', () => {
    expect(textoCondicoes({ produtoId: null, ncmPrefixo: '4819', ufDestino: 'SP', perfil: 'SIMPLES' })).toBe('NCM 4819* · UF SP · Optante do Simples')
    expect(textoSobrescritas({ icmsCst: '90', ipiAliquota: 0 })).toBe('CST ICMS 90 · IPI % 0')
  })
})
