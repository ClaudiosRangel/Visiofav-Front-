/**
 * Layout físico do galpão (funções PURAS, testáveis).
 *
 * Convenção adotada (a mesma dos WMS de mercado):
 *  - RUA é um corredor com duas fileiras de estantes de frente uma para a outra.
 *  - Prédios ÍMPARES ficam de um lado do corredor; PARES do outro.
 *  - A posição ao longo do corredor é a baia = ceil(prédio / 2).
 *  - NÍVEL é a altura da viga; APTO divide a baia lateralmente.
 *
 * Eixos: x = entre ruas, y = altura, z = ao longo do corredor. Unidades: metros.
 */
import type { EnderecoDTO, LayoutParams } from './tipos'

export const PALETE_COMPRIMENTO_M = 1.2 // ao longo do corredor (z)
export const PALETE_LARGURA_M = 1.0 // profundidade na estante (x)
export const ESPESSURA_VIGA_M = 0.12

export interface SlotLayout {
  idx: number
  end: EnderecoDTO
  x: number
  y: number // base do vão (topo da viga)
  z: number
  w: number // ao longo do corredor
  h: number // altura livre
  d: number // profundidade
  lado: 'IMPAR' | 'PAR'
  nivelRank: number
}

export interface Viga { x: number; y: number; z: number; len: number }
export interface Poste { x: number; z: number; h: number }
export interface RuaInfo { codigo: string; xCentro: number; zIni: number; zFim: number; larguraBloco: number }
/** Placa de identificação do prédio, na face da estante voltada para o corredor. */
export interface PredioInfo { rua: string; codigo: string; lado: 'IMPAR' | 'PAR'; xFace: number; z: number; largura: number }

export interface CenaLayout {
  slots: SlotLayout[]
  vigas: Viga[]
  postes: Poste[]
  ruas: RuaInfo[]
  predios: PredioInfo[]
  /** Altura do topo das estantes (m), para as placas suspensas das ruas. */
  alturaEstantes: number
  levelH: number
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; altura: number }
}

const numero = (v: string | null | undefined): number => {
  const m = String(v ?? '').match(/\d+/)
  return m ? parseInt(m[0], 10) : 0
}
const sane = (v: number | null | undefined, min: number, max: number) =>
  v != null && Number.isFinite(v) && v >= min && v <= max ? v : null

function moda(valores: number[]): number | null {
  if (!valores.length) return null
  const cont = new Map<number, number>()
  for (const v of valores) cont.set(v, (cont.get(v) ?? 0) + 1)
  return [...cont.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

export function montarLayout(enderecos: EnderecoDTO[], p: LayoutParams): CenaLayout {
  const levelH = moda(
    enderecos.map((e) => sane(e.estrutura?.altura, 0.6, 4)).filter((v): v is number => v != null),
  ) ?? p.alturaNivelM

  const niveisOrdenados = [...new Set(enderecos.map((e) => numero(e.nivel)))].sort((a, b) => a - b)
  const rankNivel = new Map(niveisOrdenados.map((n, i) => [n, i]))

  const porRua = new Map<string, EnderecoDTO[]>()
  for (const e of enderecos) {
    const k = e.rua ?? '0'
    const l = porRua.get(k) ?? []
    l.push(e)
    porRua.set(k, l)
  }
  const ruasOrdenadas = [...porRua.keys()].sort((a, b) => numero(a) - numero(b) || a.localeCompare(b))

  const slots: SlotLayout[] = []
  const vigas: Viga[] = []
  const postes: Poste[] = []
  const ruas: RuaInfo[] = []
  const predios: PredioInfo[] = []
  const alturaTotal = Math.max(1, niveisOrdenados.length) * levelH

  let x0 = p.margemGalpaoM
  let maxZ = 0

  for (const rua of ruasOrdenadas) {
    const lista = porRua.get(rua)!
    const baiaW = moda(lista.map((e) => sane(e.estrutura?.largura, 0.8, 6)).filter((v): v is number => v != null)) ?? p.larguraBaiaM
    const depth = moda(lista.map((e) => sane(e.estrutura?.comprimento, 0.6, 3)).filter((v): v is number => v != null)) ?? p.profundidadeM
    const blocoW = depth * 2 + p.larguraCorredorM

    // Conta aptos distintos por (lado, baia, nível) para dividir a baia.
    const chaveBaia = (e: EnderecoDTO) => {
      const predio = Math.max(1, numero(e.predio))
      const lado = predio % 2 === 1 ? 'IMPAR' : 'PAR'
      const baia = Math.ceil(predio / 2) - 1
      return { lado: lado as 'IMPAR' | 'PAR', baia, nivel: numero(e.nivel) }
    }
    const aptosPorChave = new Map<string, Set<number>>()
    const predioPorBaia = new Map<string, string>() // lado|baia → código do prédio como cadastrado
    let nBaias = 1
    for (const e of lista) {
      const c = chaveBaia(e)
      nBaias = Math.max(nBaias, c.baia + 1)
      const kp = `${c.lado}|${c.baia}`
      if (!predioPorBaia.has(kp)) predioPorBaia.set(kp, e.predio ?? String(c.baia * 2 + (c.lado === 'IMPAR' ? 1 : 2)))
      const k = `${c.lado}|${c.baia}|${c.nivel}`
      const s = aptosPorChave.get(k) ?? new Set<number>()
      s.add(numero(e.apto))
      aptosPorChave.set(k, s)
    }

    const estantesComViga = new Set<string>() // lado|baia|rankNivel
    const ladosComEstrutura = new Set<'IMPAR' | 'PAR'>()

    for (const e of lista) {
      const c = chaveBaia(e)
      const aptos = [...(aptosPorChave.get(`${c.lado}|${c.baia}|${c.nivel}`) ?? [0])].sort((a, b) => a - b)
      const aptoRank = Math.max(0, aptos.indexOf(numero(e.apto)))
      const slotW = baiaW / aptos.length
      const nivelRank = rankNivel.get(c.nivel) ?? 0
      const xLado = c.lado === 'IMPAR' ? x0 + depth / 2 : x0 + depth + p.larguraCorredorM + depth / 2
      const noChao = e.estrutura?.tipo === 'BLOCADO'
      slots.push({
        idx: slots.length,
        end: e,
        x: xLado,
        y: nivelRank * levelH + (noChao ? 0 : ESPESSURA_VIGA_M),
        z: c.baia * baiaW + (aptoRank + 0.5) * slotW,
        w: slotW,
        h: levelH - (noChao ? 0 : ESPESSURA_VIGA_M),
        d: depth,
        lado: c.lado,
        nivelRank,
      })
      if (!noChao) {
        estantesComViga.add(`${c.lado}|${c.baia}|${nivelRank}`)
        ladosComEstrutura.add(c.lado)
      }
    }

    for (const chave of estantesComViga) {
      const [lado, baiaStr, nivelStr] = chave.split('|')
      const xLado = lado === 'IMPAR' ? x0 + depth / 2 : x0 + depth + p.larguraCorredorM + depth / 2
      const zIni = Number(baiaStr) * baiaW
      const y = Number(nivelStr) * levelH + ESPESSURA_VIGA_M / 2
      const zc = zIni + baiaW / 2
      vigas.push({ x: xLado - depth / 2 + 0.05, y, z: zc, len: baiaW })
      vigas.push({ x: xLado + depth / 2 - 0.05, y, z: zc, len: baiaW })
    }
    for (const lado of ladosComEstrutura) {
      const xLado = lado === 'IMPAR' ? x0 + depth / 2 : x0 + depth + p.larguraCorredorM + depth / 2
      for (let b = 0; b <= nBaias; b++) {
        postes.push({ x: xLado - depth / 2 + 0.05, z: b * baiaW, h: alturaTotal + 0.3 })
        postes.push({ x: xLado + depth / 2 - 0.05, z: b * baiaW, h: alturaTotal + 0.3 })
      }
    }

    for (const [kp, codigo] of predioPorBaia) {
      const [lado, baiaStr] = kp.split('|') as ['IMPAR' | 'PAR', string]
      predios.push({
        rua,
        codigo,
        lado,
        // Face voltada para o corredor: ímpar à esquerda do corredor, par à direita.
        xFace: lado === 'IMPAR' ? x0 + depth + 0.02 : x0 + depth + p.larguraCorredorM - 0.02,
        z: (Number(baiaStr) + 0.5) * baiaW,
        largura: baiaW,
      })
    }
    ruas.push({ codigo: rua, xCentro: x0 + blocoW / 2, zIni: 0, zFim: nBaias * baiaW, larguraBloco: blocoW })
    maxZ = Math.max(maxZ, nBaias * baiaW)
    x0 += blocoW + p.espacoEntreRuasM
  }

  return {
    slots,
    vigas,
    postes,
    ruas,
    predios,
    alturaEstantes: alturaTotal,
    levelH,
    bounds: {
      minX: 0,
      maxX: x0 - p.espacoEntreRuasM + p.margemGalpaoM,
      minZ: -p.margemGalpaoM,
      maxZ: maxZ + p.margemGalpaoM,
      altura: Math.max(p.alturaGalpaoM, alturaTotal + 1.5),
    },
  }
}

/** Altura (m) da carga de um saldo, incluindo o estrado, limitada ao vão. */
export function alturaCargaM(
  c: { caixasTotal: number; lastro: number | null; camadas: number | null; paletesCheios: number; caixaCm: { altura: number } | null },
  vaoM: number,
): number {
  const ESTRADO = 0.14
  if (c.caixaCm && c.lastro && c.camadas) {
    const camadasUsadas = c.paletesCheios > 0 ? c.camadas : Math.min(c.camadas, Math.ceil(c.caixasTotal / c.lastro))
    return Math.min(vaoM * 0.97, ESTRADO + camadasUsadas * (c.caixaCm.altura / 100))
  }
  return Math.min(vaoM * 0.97, ESTRADO + (vaoM - ESTRADO) * 0.6)
}

export interface CaixaPos { x: number; y: number; z: number; sx: number; sy: number; sz: number }
export interface GradePalete { nx: number; ny: number; ajustado: boolean; sx: number; sz: number }

/**
 * Melhor arranjo de `lastro` caixas (largura x comprimento em metros) na base do
 * palete (1,2 x 1,0 m). Testa as duas orientações e escolhe a que cabe com menos
 * sobra. Quando nenhuma cabe, escala as caixas (marcado como `ajustado`).
 */
export function melhorGrade(lastro: number, cw: number, cd: number): GradePalete {
  const L = PALETE_COMPRIMENTO_M, W = PALETE_LARGURA_M
  let melhor: (GradePalete & { score: number }) | null = null
  for (const [a, b] of [[cw, cd], [cd, cw]] as const) {
    for (let nx = 1; nx <= lastro; nx++) {
      const ny = Math.ceil(lastro / nx)
      if (nx * a > L * 1.02 || ny * b > W * 1.02) continue
      const score = (nx * ny - lastro) * 10 + (L - nx * a) + (W - ny * b)
      if (!melhor || score < melhor.score) melhor = { nx, ny, ajustado: false, sx: a, sz: b, score }
    }
  }
  if (melhor) return { nx: melhor.nx, ny: melhor.ny, ajustado: false, sx: melhor.sx, sz: melhor.sz }
  const nx = Math.max(1, Math.round(Math.sqrt((lastro * L) / W)))
  const ny = Math.ceil(lastro / nx)
  return { nx, ny, ajustado: true, sx: L / nx, sz: W / ny }
}

/**
 * Posição exata de cada caixa de UM palete, relativa ao centro da base do palete
 * (y = 0 no topo do estrado). `caixas` = total de caixas neste palete.
 */
export function caixasDoPalete(
  caixas: number,
  lastro: number,
  caixaM: { largura: number; altura: number; comprimento: number },
): CaixaPos[] {
  const g = melhorGrade(lastro, caixaM.largura, caixaM.comprimento)
  const alturaCaixa = caixaM.altura
  const out: CaixaPos[] = []
  const ox = -(g.nx * g.sx) / 2 + g.sx / 2
  const oz = -(g.ny * g.sz) / 2 + g.sz / 2
  for (let i = 0; i < caixas; i++) {
    const camada = Math.floor(i / lastro)
    const naCamada = i % lastro
    const ix = naCamada % g.nx
    const iz = Math.floor(naCamada / g.nx)
    out.push({
      x: ox + ix * g.sx,
      y: camada * alturaCaixa + alturaCaixa / 2,
      z: oz + iz * g.sz,
      sx: g.sx,
      sy: alturaCaixa,
      sz: g.sz,
    })
  }
  return out
}
