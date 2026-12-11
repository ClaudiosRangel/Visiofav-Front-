'use client'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { CenaLayout } from './layout3d'

/**
 * Placas de identificação desenhadas DENTRO da cena (textura de canvas), em vez de
 * rótulos HTML sobrepostos: ficam visíveis de qualquer ângulo e não somem
 * conforme a posição da câmera.
 */

const cacheTexturas = new Map<string, THREE.CanvasTexture>()

function texturaPlaca(texto: string, sub: string | null, cor: string, fundo: string): THREE.CanvasTexture {
  const chave = `${texto}|${sub}|${cor}|${fundo}`
  const pronta = cacheTexturas.get(chave)
  if (pronta) return pronta
  const W = 512, H = sub ? 224 : 160
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  const r = 26
  g.fillStyle = fundo
  g.beginPath()
  g.moveTo(r, 0); g.lineTo(W - r, 0); g.quadraticCurveTo(W, 0, W, r)
  g.lineTo(W, H - r); g.quadraticCurveTo(W, H, W - r, H)
  g.lineTo(r, H); g.quadraticCurveTo(0, H, 0, H - r)
  g.lineTo(0, r); g.quadraticCurveTo(0, 0, r, 0)
  g.fill()
  g.lineWidth = 10
  g.strokeStyle = cor
  g.stroke()
  g.fillStyle = '#ffffff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `800 ${sub ? 92 : 104}px Arial, Helvetica, sans-serif`
  g.fillText(texto, W / 2, sub ? 88 : H / 2 + 4)
  if (sub) {
    g.font = '600 52px Arial, Helvetica, sans-serif'
    g.fillStyle = '#cbd5e1'
    g.fillText(sub, W / 2, 172)
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  cacheTexturas.set(chave, t)
  return t
}

const semZeros = (c: string) => c.replace(/^0+(?=\d)/, '')

export default function Placas3D({ layout }: { layout: CenaLayout }) {
  // Libera a GPU quando o depósito muda (as texturas são recriadas sob demanda).
  useEffect(() => () => {
    cacheTexturas.forEach((t) => t.dispose())
    cacheTexturas.clear()
  }, [layout])

  const yRua = layout.alturaEstantes + 1.1
  const ruas = useMemo(() => layout.ruas.map((r) => ({
    r,
    tex: texturaPlaca(`RUA ${semZeros(r.codigo)}`, null, '#38bdf8', 'rgba(8,47,73,0.92)'),
  })), [layout])

  const predios = useMemo(() => layout.predios.map((p) => ({
    p,
    tex: texturaPlaca(`P ${semZeros(p.codigo)}`, `Rua ${semZeros(p.rua)}`, p.lado === 'IMPAR' ? '#f97316' : '#a78bfa', 'rgba(15,23,42,0.92)'),
  })), [layout])

  return (
    <group>
      {ruas.map(({ r, tex }) => (
        // Uma placa em cada ponta da rua, sempre de frente para a câmera.
        [r.zIni - 1.2, r.zFim + 1.2].map((z, i) => (
          <sprite key={`${r.codigo}-${i}`} position={[r.xCentro, yRua, z]} scale={[3.2, 1.0, 1]} renderOrder={10}>
            <spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
          </sprite>
        ))
      ))}
      {ruas.map(({ r }) => (
        // Haste da placa até o topo da estante, para parecer suspensa.
        [r.zIni - 1.2, r.zFim + 1.2].map((z, i) => (
          <mesh key={`h-${r.codigo}-${i}`} position={[r.xCentro, (layout.alturaEstantes + yRua) / 2 - 0.25, z]}>
            <cylinderGeometry args={[0.025, 0.025, yRua - layout.alturaEstantes - 0.5, 6]} />
            <meshBasicMaterial color="#64748b" />
          </mesh>
        ))
      ))}
      {predios.map(({ p, tex }) => {
        const rotY = p.lado === 'IMPAR' ? Math.PI / 2 : -Math.PI / 2
        const w = Math.min(1.1, p.largura * 0.42)
        // Placa no pé e no topo da estante, na face do corredor.
        return [0.55, layout.alturaEstantes + 0.25].map((y, i) => (
          <mesh key={`${p.rua}-${p.lado}-${p.codigo}-${i}`} position={[p.xFace, y, p.z]} rotation={[0, rotY, 0]} renderOrder={5}>
            <planeGeometry args={[w, w * (224 / 512)]} />
            <meshBasicMaterial map={tex} transparent toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        ))
      })}
    </group>
  )
}
