import { api } from '@/lib/api'
import { centrosDaApi, type CentroOpcao } from './editor-calculo'

/** Centros de produção ativos da empresa, todas as páginas (a API aceita no máximo 100 por página). */
export async function carregarCentros(): Promise<CentroOpcao[]> {
  const todos: unknown[] = []
  for (let page = 1; page <= 20; page++) {
    const { data } = await api.get('/centros-producao', { params: { limit: 100, page, status: 'true' } })
    const lista = (Array.isArray(data) ? data : data?.data ?? []) as unknown[]
    todos.push(...lista)
    const total = Number(data?.total ?? 0)
    if (lista.length < 100 || (total > 0 && todos.length >= total)) break
  }
  return centrosDaApi(todos)
}
