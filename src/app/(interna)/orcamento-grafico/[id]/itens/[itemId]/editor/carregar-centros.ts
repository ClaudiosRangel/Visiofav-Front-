import { api } from '@/lib/api'
import { centrosDaApi, type CentroOpcao } from './editor-calculo'

/**
 * Centros de produção ativos da empresa, todas as páginas (a API aceita no máximo 100 por página).
 * `incluirIds`: centros que entram mesmo inativos — o centro do cadastro da atividade. Sem isso, a
 * atividade cujo centro de orçamento está inativo (ex.: Cortadeira Grande, Bobst E) não aparecia na
 * lista e o usuário acabava escolhendo outra máquina (ex.: a coladeira para a Bobst E).
 */
export async function carregarCentros(incluirIds: readonly string[] = []): Promise<CentroOpcao[]> {
  const extras = new Set(incluirIds.filter(Boolean))
  const todos: unknown[] = []
  for (let page = 1; page <= 20; page++) {
    const { data } = await api.get('/centros-producao', {
      params: { limit: 100, page, ...(extras.size > 0 ? {} : { status: 'true' }) },
    })
    const lista = (Array.isArray(data) ? data : data?.data ?? []) as unknown[]
    todos.push(...lista)
    const total = Number(data?.total ?? 0)
    if (lista.length < 100 || (total > 0 && todos.length >= total)) break
  }
  const filtrados =
    extras.size > 0
      ? (todos as Array<Record<string, unknown>>).filter((c) => c?.status !== false || extras.has(String(c?.id)))
      : todos
  return centrosDaApi(filtrados)
}
