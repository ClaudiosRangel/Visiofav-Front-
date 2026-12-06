/**
 * Preço unitário de um item de pedido de venda.
 *
 * A API grava o preço unitário em `precoBase` (antes do desconto); não existe
 * coluna `precoUnitario`. Ordem: precoUnitario (formulário) → precoBase →
 * precoFinal → valorTotal ÷ quantidade (itens antigos sem preço base).
 * Função pura.
 */
export function precoUnitarioDoItem(item: {
  precoUnitario?: number | string | null
  precoBase?: number | string | null
  precoFinal?: number | string | null
  valorTotal?: number | string | null
  quantidade?: number | string | null
}): number {
  const n = (v: unknown) => {
    const x = Number(v)
    return Number.isFinite(x) ? x : 0
  }
  if (n(item.precoUnitario) > 0) return n(item.precoUnitario)
  if (n(item.precoBase) > 0) return n(item.precoBase)
  if (n(item.precoFinal) > 0) return n(item.precoFinal)
  const qtd = n(item.quantidade)
  return qtd > 0 ? n(item.valorTotal) / qtd : 0
}
