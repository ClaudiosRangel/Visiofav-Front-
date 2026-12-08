import { describe, expect, it } from 'vitest'
import { criarPedidoVendaSchema, dataDoPedidoAceita } from './pedidoVendaSchema'

const hoje = new Date('2026-12-08T12:00:00')

describe('datas do pedido', () => {
  it('pedido novo: data no passado é barrada; hoje e depois passam', () => {
    expect(dataDoPedidoAceita('2026-12-01', null, hoje)).toBe(false)
    expect(dataDoPedidoAceita('2026-12-08', null, hoje)).toBe(true)
    expect(dataDoPedidoAceita('2026-12-20', null, hoje)).toBe(true)
    expect(dataDoPedidoAceita(undefined, null, hoje)).toBe(true)
  })

  it('pedido em edição: a data que já estava gravada pode ficar, mesmo vencida', () => {
    expect(dataDoPedidoAceita('2026-12-01', '2026-12-01', hoje)).toBe(true)
    // Trocar para outra data passada continua barrado.
    expect(dataDoPedidoAceita('2026-11-30', '2026-12-01', hoje)).toBe(false)
  })

  it('o schema usa as datas originais informadas', () => {
    const schema = criarPedidoVendaSchema(() => ({ dataEntrega: '2020-01-10' }))
    const r = schema.safeParse({ clienteId: 'c', tabelaPrecoId: 't', dataEntrega: '2020-01-10', itens: [{ produtoId: 'p', quantidade: 1, precoUnitario: 1 }] })
    expect(r.success).toBe(true)
  })
})
