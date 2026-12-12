'use client'
/**
 * Logo da empresa. Procura o arquivo estático /logos/<cnpj>.png (fundo claro) ou
 * /logos/<cnpj>-claro.png (versão com letras brancas, para fundo escuro). Sem arquivo para o CNPJ,
 * mostra o nome da empresa em texto. Para ativar o logo de outra empresa basta colocar os arquivos
 * em public/logos com o CNPJ (só dígitos) no nome.
 */
import { useEffect, useState } from 'react'
import { Text } from '@mantine/core'

export type VarianteLogo = 'normal' | 'claro'

export function urlLogoEmpresa(cnpj: string | null | undefined, variante: VarianteLogo = 'normal'): string | null {
  const digitos = (cnpj ?? '').replace(/\D/g, '')
  if (!digitos) return null
  return `/logos/${digitos}${variante === 'claro' ? '-claro' : ''}.png`
}

interface Props {
  cnpj?: string | null
  nome?: string | null
  variante?: VarianteLogo
  /** Altura da imagem em px. */
  altura?: number
}

export default function LogoEmpresa({ cnpj, nome, variante = 'normal', altura = 40 }: Props) {
  const src = urlLogoEmpresa(cnpj, variante)
  const [falhou, setFalhou] = useState(false)
  useEffect(() => { setFalhou(false) }, [src])

  if (!src || falhou) {
    if (!nome) return null
    return <Text fw={800} size="lg" lh={1.1} c={variante === 'claro' ? 'white' : undefined}>{nome}</Text>
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={nome ? `Logo ${nome}` : 'Logo da empresa'}
      height={altura}
      style={{ height: altura, width: 'auto', display: 'block' }}
      onError={() => setFalhou(true)}
    />
  )
}
