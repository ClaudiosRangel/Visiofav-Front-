import { describe, it, expect } from 'vitest'
import { montarLayout, melhorGrade, caixasDoPalete } from './layout3d'
import { faixaFefo, corFifo, faixasIdadePorProduto } from './cores'
import type { EnderecoDTO, LayoutParams } from './tipos'

const P: LayoutParams = {
  larguraCorredorM: 3, espacoEntreRuasM: 1, larguraBaiaM: 2.7, profundidadeM: 1.1,
  alturaNivelM: 1.8, margemGalpaoM: 4, alturaGalpaoM: 12,
}

const end = (rua: string, predio: string, nivel: string, apto = '1', extra: Partial<EnderecoDTO> = {}): EnderecoDTO => ({
  id: `${rua}-${predio}-${nivel}-${apto}`, codigo: null, rua, predio, nivel, apto, tipo: 'ARMAZENAGEM', area: null,
  zona: null, bloqueado: false, motivoBloqueio: null, quarentena: false, inventarioAtivo: false,
  estrutura: null, capacidadeNivel: null, saldos: [], ...extra,
})

describe('montarLayout', () => {
  it('prédio ímpar e par ficam em lados opostos do corredor, na mesma baia', () => {
    const l = montarLayout([end('1', '1', '1'), end('1', '2', '1')], P)
    const [a, b] = l.slots
    expect(a.lado).toBe('IMPAR')
    expect(b.lado).toBe('PAR')
    expect(a.z).toBe(b.z)
    expect(b.x - a.x).toBeCloseTo(1.1 + 3, 5)
  })

  it('prédios consecutivos avançam uma baia por par de prédios', () => {
    const l = montarLayout([end('1', '1', '1'), end('1', '3', '1')], P)
    expect(l.slots[1].z - l.slots[0].z).toBeCloseTo(2.7, 5)
  })

  it('níveis sobem e aptos dividem a baia', () => {
    const l = montarLayout([end('1', '1', '1', '1'), end('1', '1', '1', '2'), end('1', '1', '2', '1'), end('1', '1', '2', '2')], P)
    expect(l.slots[0].w).toBeCloseTo(1.35, 5)
    expect(l.slots[2].y).toBeGreaterThan(l.slots[0].y)
  })

  it('estrutura BLOCADO não gera vigas', () => {
    const e = end('1', '1', '1', '1', { estrutura: { descricao: 'x', tipo: 'BLOCADO', largura: null, altura: null, comprimento: null, capacidadeKg: null } })
    const l = montarLayout([e], P)
    expect(l.vigas.length).toBe(0)
    expect(l.slots[0].y).toBe(0)
  })

  it('gera uma placa por prédio, na face do corredor de cada lado', () => {
    const l = montarLayout([end('1', '001', '1'), end('1', '002', '1'), end('1', '003', '2')], P)
    expect(l.predios.map((p) => p.codigo).sort()).toEqual(['001', '002', '003'])
    const impar = l.predios.find((p) => p.codigo === '001')!
    const par = l.predios.find((p) => p.codigo === '002')!
    expect(impar.lado).toBe('IMPAR')
    expect(par.xFace - impar.xFace).toBeCloseTo(3 - 0.04, 5)
    expect(l.alturaEstantes).toBeCloseTo(2 * 1.8, 5)
  })

  it('ruas diferentes ocupam faixas de x distintas', () => {
    const l = montarLayout([end('1', '1', '1'), end('2', '1', '1')], P)
    expect(l.slots[1].x).toBeGreaterThan(l.slots[0].x + 4)
  })
})

describe('melhorGrade / caixasDoPalete', () => {
  it('lastro 6 de caixa 40x30 cabe em 3x2 sem ajuste', () => {
    const g = melhorGrade(6, 0.4, 0.3)
    expect(g.nx * g.ny).toBeGreaterThanOrEqual(6)
    expect(g.ajustado).toBe(false)
  })
  it('gera exatamente o número de caixas pedido, em camadas', () => {
    const cx = caixasDoPalete(14, 5, { largura: 0.4, altura: 0.25, comprimento: 0.3 })
    expect(cx).toHaveLength(14)
    expect(Math.max(...cx.map((c) => c.y))).toBeCloseTo(0.25 * 2 + 0.125, 5)
  })
  it('caixa maior que o palete é ajustada em vez de quebrar', () => {
    expect(melhorGrade(4, 2, 2).ajustado).toBe(true)
  })
})

describe('cores', () => {
  it('FEFO por faixa de dias', () => {
    expect(faixaFefo(-1).id).toBe('vencido')
    expect(faixaFefo(10).id).toBe('critico')
    expect(faixaFefo(60).id).toBe('atencao')
    expect(faixaFefo(200).id).toBe('ok')
    expect(faixaFefo(null).id).toBe('sem')
  })
  it('FIFO: mais antigo do produto fica vermelho e o mais novo verde', () => {
    const mk = (idade: number) => ({ produtoId: 'p', idadeDias: idade } as never)
    const e = end('1', '1', '1', '1', { saldos: [mk(1), mk(100)] })
    const f = faixasIdadePorProduto([e])
    expect(corFifo(mk(100), f)).toBe('#ef4444')
    expect(corFifo(mk(1), f)).toBe('#22c55e')
  })
})
