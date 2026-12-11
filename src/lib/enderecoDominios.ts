/** Domínios do cadastro de endereço (espelham src/modules/endereco/endereco-dominios.ts do back). */

export const SITUACOES_ENDERECO = [
  { value: 'ARMAZENAGEM', label: 'Armazenagem' },
  { value: 'PICKING', label: 'Picking' },
  { value: 'DOCA', label: 'Doca' },
  { value: 'TRANSIT_POINT', label: 'Transit Point' },
  { value: 'CROSS_DOCKING', label: 'Cross-Docking' },
  { value: 'STAGE', label: 'Stage' },
]

export const ESTRATEGIAS_ENDERECO = [
  { value: 'FIXO', label: 'Fixo' },
  { value: 'DINAMICO', label: 'Dinâmico' },
]

export const TIPOS_ENDERECO = [
  { value: 'INTEIRO', label: 'Inteiro' },
  { value: 'MEIO', label: 'Meio' },
  { value: 'TERCO', label: 'Terço' },
  { value: 'ESCANINHO', label: 'Escaninho' },
  { value: 'PRAT_FRACIONADO', label: 'Prat. Fracionado' },
  { value: 'DUPLO', label: 'Duplo' },
  { value: 'BLOCADO', label: 'Blocado' },
]

export const rotulo = (lista: { value: string; label: string }[], v: string | null | undefined) =>
  lista.find((x) => x.value === v)?.label ?? v ?? '—'
