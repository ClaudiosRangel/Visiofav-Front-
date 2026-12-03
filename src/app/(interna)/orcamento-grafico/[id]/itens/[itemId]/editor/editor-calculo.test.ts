import { describe, expect, it } from 'vitest'
import {
  aplicadoSobre, centrosDaApi, coresDaImpressao, corpoAtividades, lerFormato, textoFormato, textoImpressao, totalChapas, type AtividadeApi,
} from './editor-calculo'

const at = (p: Partial<AtividadeApi>): AtividadeApi => ({
  id: 'x', folhaId: null, acabamentoId: 'a', nome: 'A', sequencia: 1, detalhes: null, materiais: null, infoComplementar: null, camposManuais: [], ...p,
})

describe('editor-calculo (puro)', () => {
  it('aplicadoSobre agrupa por atividade com os planos e marca as do produto', () => {
    const m = aplicadoSobre([
      at({ id: '1', acabamentoId: 'bimac', nome: 'Bimac', folhaId: 'f2', sequencia: 2 }),
      at({ id: '2', acabamentoId: 'bimac', nome: 'Bimac', folhaId: 'f4', sequencia: 3 }),
      at({ id: '3', acabamentoId: 'selad', nome: 'Seladora', folhaId: null, sequencia: 1 }),
    ])
    expect(m.get('bimac')).toEqual({ nome: 'Bimac', folhaIds: ['f2', 'f4'], produto: false })
    expect(m.get('selad')?.produto).toBe(true)
    expect(corpoAtividades(m)).toEqual({
      atividades: [{ acabamentoId: 'selad', folhaIds: [] }, { acabamentoId: 'bimac', folhaIds: ['f2', 'f4'] }],
    })
  })
  it('formatos e impressão', () => {
    expect(lerFormato('815 x 520')).toEqual([815, 520])
    expect(lerFormato('81,5x52')).toEqual([81.5, 52])
    expect(lerFormato('abc')).toBeNull()
    expect(textoFormato(490, 790)).toBe('490 x 790')
    expect(textoFormato(null, 790)).toBe('—')
    expect(textoImpressao({ papel: 'CAPA', impressao: [{ cores: '6x0', processoImpressao: 'Offset Plana' }] })).toBe('6x0 - Offset Plana')
    expect(textoImpressao({ papel: 'MICRO', impressao: [{ cores: '6x0' }] })).toBe('—')
  })
  it('chapas = quantidade (padrão cores) × jogos (padrão 1) e cores de "NxM"', () => {
    expect(coresDaImpressao({ cores: '5x0' })).toBe(5)
    expect(coresDaImpressao({ cores: '4x1' })).toBe(5)
    expect(coresDaImpressao({ cores: null, tintas: [{}, {}] })).toBe(2)
    expect(totalChapas(null, null, 5)).toBe(5)
    expect(totalChapas(4, 2, 5)).toBe(8)
  })
  it('centros: impressão só com formato de folha', () => {
    const c = centrosDaApi([
      { id: 'k', codigo: 'KBA', descricao: 'KBA 6 cores', tipoProcesso: { codigo: 'IMPRESSAO' }, formatoFolhaLargura: 720, formatoFolhaAltura: 1020 },
      { id: 'p', codigo: '19', descricao: 'KBA PDF', tipoProcesso: { codigo: 'IMPRESSAO' } },
      { id: 'b', codigo: 'BOBST', descricao: 'Bobst E', tipoProcesso: { codigo: 'ACABAMENTO' } },
    ])
    expect(c.map((x) => [x.id, x.impressao])).toEqual([['k', true], ['p', false], ['b', false]])
    expect(c[0].nome).toBe('KBA - KBA 6 cores')
  })
})
