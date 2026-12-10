'use client'

/**
 * Converte páginas de PDF em imagem no navegador (pdf.js). Usado para mostrar a arte em PDF
 * como imagem e para gerar PNG a partir do PDF (anexo de arte/mockup).
 * Carregado sob demanda: o pdf.js só é baixado quando há PDF na tela.
 */
type PdfJs = typeof import('pdfjs-dist')
let pdfjsPromise: Promise<PdfJs> | null = null

function carregarPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
      return pdfjs
    })
  }
  return pdfjsPromise
}

export interface PaginaRenderizada { pagina: number; blob: Blob; dataUrl: string; largura: number; altura: number }

/** Lê o PDF e devolve o documento do pdf.js (cada chamada recebe uma cópia dos bytes). */
async function abrir(dados: ArrayBuffer) {
  const pdfjs = await carregarPdfJs()
  return pdfjs.getDocument({ data: new Uint8Array(dados.slice(0)) }).promise
}

export async function contarPaginasPdf(dados: ArrayBuffer): Promise<number> {
  const doc = await abrir(dados)
  try { return doc.numPages } finally { void doc.destroy() }
}

/**
 * Renderiza páginas do PDF em PNG. `larguraMax` limita o tamanho (miniatura); sem ela usa `escala`.
 * Fundo branco (arte com transparência fica legível).
 */
export async function pdfParaImagens(
  dados: ArrayBuffer,
  opcoes: { paginas?: number[]; escala?: number; larguraMax?: number; formato?: 'image/png' | 'image/jpeg' } = {},
): Promise<PaginaRenderizada[]> {
  const doc = await abrir(dados)
  try {
    const paginas = (opcoes.paginas?.length ? opcoes.paginas : [1]).filter((p) => p >= 1 && p <= doc.numPages)
    const saida: PaginaRenderizada[] = []
    for (const numero of paginas) {
      const page = await doc.getPage(numero)
      const base = page.getViewport({ scale: 1 })
      const escala = opcoes.larguraMax ? Math.min(4, opcoes.larguraMax / base.width) : (opcoes.escala ?? 2)
      const viewport = page.getViewport({ scale: escala })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvasContext: ctx, viewport }).promise
      const formato = opcoes.formato ?? 'image/png'
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Falha ao gerar a imagem'))), formato, 0.92))
      saida.push({ pagina: numero, blob, dataUrl: canvas.toDataURL(formato, 0.92), largura: canvas.width, altura: canvas.height })
      page.cleanup()
    }
    return saida
  } finally {
    void doc.destroy()
  }
}

export const ehPdf = (tipo?: string | null, nome?: string | null) =>
  (tipo || '').toLowerCase() === 'application/pdf' || /\.pdf$/i.test(nome || '')
