'use client'

/**
 * Mostra a página de um PDF como imagem (pdf.js no navegador). Enquanto carrega, mostra um
 * indicador; se o PDF não puder ser lido, cai no ícone de PDF com o nome do arquivo.
 * `carregar` busca os bytes (o ERP usa o cliente HTTP autenticado, sem expor token na URL).
 */
import { useEffect, useState } from 'react'
import { Center, Loader, Stack, Text } from '@mantine/core'
import { IconFileTypePdf } from '@tabler/icons-react'
import { pdfParaImagens } from '@/lib/pdf-para-imagem'

const cache = new Map<string, Promise<ArrayBuffer>>()

/** Bytes do PDF com cache por chave (miniatura e visualizador não baixam duas vezes). */
export function bytesPdf(chave: string, carregar: () => Promise<ArrayBuffer>): Promise<ArrayBuffer> {
  let p = cache.get(chave)
  if (!p) {
    p = carregar().catch((e) => { cache.delete(chave); throw e })
    cache.set(chave, p)
  }
  return p
}

export default function PdfComoImagem({
  chave, carregar, nome, pagina = 1, larguraMax, escala, altura, style, onPaginas,
}: {
  chave: string
  carregar: () => Promise<ArrayBuffer>
  nome?: string
  pagina?: number
  larguraMax?: number
  escala?: number
  /** Altura do quadro enquanto carrega / no erro. */
  altura?: number | string
  style?: React.CSSProperties
  onPaginas?: (n: number) => void
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    let vivo = true
    setSrc(null)
    setErro(false)
    bytesPdf(chave, carregar)
      .then(async (dados) => {
        const [img] = await pdfParaImagens(dados, { paginas: [pagina], larguraMax, escala })
        if (!vivo) return
        if (!img) throw new Error('página inexistente')
        setSrc(img.dataUrl)
        if (onPaginas) {
          const { contarPaginasPdf } = await import('@/lib/pdf-para-imagem')
          onPaginas(await contarPaginasPdf(dados))
        }
      })
      .catch(() => { if (vivo) setErro(true) })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, pagina, larguraMax, escala])

  if (erro) {
    return (
      <Center h={altura} style={style}>
        <Stack gap={4} align="center">
          <IconFileTypePdf size={36} color="var(--mantine-color-red-6)" />
          {nome && <Text size="xs" ta="center" lineClamp={2}>{nome}</Text>}
        </Stack>
      </Center>
    )
  }
  if (!src) return <Center h={altura} style={style}><Loader size="sm" /></Center>
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={nome ?? 'PDF'} style={{ display: 'block', ...style }} />
}
