import { useQuery } from '@tanstack/react-query'
import { portalRepApi } from './portal-rep-api'

export interface EmpresaPortalRep {
  nome: string
  /** Só dígitos; usado para achar o logo em /logos. */
  cnpj: string
  whatsapp: string | null
  telefone: string | null
  email: string | null
}

/** Nome e CNPJ da empresa do representante (logo do menu lateral). Muda raramente: cache longo. */
export function usePortalRepEmpresa() {
  return useQuery<EmpresaPortalRep>({
    queryKey: ['portal-rep-empresa'],
    queryFn: async () => (await portalRepApi.get('/catalogo/empresa')).data,
    staleTime: 30 * 60 * 1000,
    retry: 1,
  })
}
