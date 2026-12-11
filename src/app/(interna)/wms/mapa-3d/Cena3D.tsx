'use client'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import {
  type CenaLayout, type SlotLayout, alturaCargaM, caixasDoPalete,
  PALETE_COMPRIMENTO_M, PALETE_LARGURA_M,
} from './layout3d'
import { corDoSaldo, misturar } from './cores'
import type { ModoCor, SaldoDTO } from './tipos'
import Placas3D from './Placas3D'

export interface CenaProps {
  layout: CenaLayout
  modo: ModoCor
  faixasIdade: Map<string, { min: number; max: number }>
  selecionadoId: string | null
  onSelecionar: (id: string | null) => void
  /** Retorna true quando o saldo atende ao filtro/busca (true para todos se não há filtro). */
  atende: (slot: SlotLayout, s: SaldoDTO) => boolean
  temFiltro: boolean
  visaoGeralSinal: number
  saldoFocoChave: string | null
}

interface Inst { p: [number, number, number]; s: [number, number, number]; c: string }

const COR_APAGADA = '#1e293b'

function Instanciados({
  itens, children, castShadow = false, receiveShadow = false, pickable = false,
  onPointerMove, onPointerOut, onClick,
}: {
  itens: Inst[]
  children: React.ReactNode
  castShadow?: boolean
  receiveShadow?: boolean
  pickable?: boolean
  onPointerMove?: (e: ThreeEvent<PointerEvent>) => void
  onPointerOut?: () => void
  onClick?: (e: ThreeEvent<MouseEvent>) => void
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    const col = new THREE.Color()
    itens.forEach((it, i) => {
      o.position.set(...it.p)
      o.scale.set(...it.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, col.set(it.c))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
    m.computeBoundingBox()
  }, [itens])
  if (itens.length === 0) return null
  return (
    <instancedMesh
      key={itens.length}
      ref={ref}
      args={[undefined as never, undefined as never, itens.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      raycast={pickable ? undefined : () => null}
      onPointerMove={onPointerMove}
      onPointerOut={onPointerOut}
      onClick={onClick}
    >
      <boxGeometry args={[1, 1, 1]} />
      {children}
    </instancedMesh>
  )
}

function Contorno({ slot, cor }: { slot: SlotLayout; cor: string }) {
  const geo = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(slot.d, slot.h, slot.w)), [slot])
  return (
    <lineSegments geometry={geo} position={[slot.x, slot.y + slot.h / 2, slot.z]}>
      <lineBasicMaterial color={cor} linewidth={2} toneMapped={false} />
    </lineSegments>
  )
}

function Estantes({ layout }: { layout: CenaLayout }) {
  const postes = useMemo<Inst[]>(
    () => layout.postes.map((p) => ({ p: [p.x, p.h / 2, p.z], s: [0.08, p.h, 0.08], c: '#1d4ed8' })),
    [layout],
  )
  const vigas = useMemo<Inst[]>(
    () => layout.vigas.map((v) => ({ p: [v.x, v.y, v.z], s: [0.06, 0.12, v.len], c: '#f97316' })),
    [layout],
  )
  return (
    <>
      <Instanciados itens={postes} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.45} metalness={0.5} />
      </Instanciados>
      <Instanciados itens={vigas} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.4} metalness={0.4} />
      </Instanciados>
    </>
  )
}

function Galpao({ layout }: { layout: CenaLayout }) {
  const { minX, maxX, minZ, maxZ, altura } = layout.bounds
  const w = maxX - minX, l = maxZ - minZ
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2
  const contorno = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w, altura, l)), [w, l, altura])
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0, cz]} receiveShadow>
        <planeGeometry args={[w, l]} />
        <meshStandardMaterial color="#0c1424" roughness={0.3} metalness={0.25} />
      </mesh>
      <gridHelper args={[Math.max(w, l) * 1.2, Math.round(Math.max(w, l) * 1.2), '#1e3a5f', '#12233b']} position={[cx, 0.005, cz]} />
      <lineSegments geometry={contorno} position={[cx, altura / 2, cz]}>
        <lineBasicMaterial color="#38bdf8" transparent opacity={0.35} />
      </lineSegments>
      {layout.ruas.map((r) => (
        <group key={r.codigo}>
          <mesh rotation-x={-Math.PI / 2} position={[r.xCentro, 0.01, (r.zIni + r.zFim) / 2]}>
            <planeGeometry args={[Math.max(1, r.larguraBloco - 2.4), r.zFim - r.zIni]} />
            <meshStandardMaterial color="#13203a" roughness={0.5} />
          </mesh>
          {[-1, 1].map((lado) => (
            <mesh key={lado} rotation-x={-Math.PI / 2} position={[r.xCentro + lado * (r.larguraBloco / 2 - 1.1), 0.012, (r.zIni + r.zFim) / 2]}>
              <planeGeometry args={[0.08, r.zFim - r.zIni]} />
              <meshBasicMaterial color="#facc15" toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function Cargas({ layout, modo, faixasIdade, atende, temFiltro }: Pick<CenaProps, 'layout' | 'modo' | 'faixasIdade' | 'atende' | 'temFiltro'>) {
  const { estrados, blocos } = useMemo(() => {
    const estrados: Inst[] = []
    const blocos: Inst[] = []
    for (const slot of layout.slots) {
      const n = slot.end.saldos.length
      if (!n) continue
      slot.end.saldos.forEach((s, i) => {
        const largura = (slot.w / n) * 0.94
        const z = slot.z - slot.w / 2 + (slot.w / n) * (i + 0.5)
        const prof = Math.min(slot.d * 0.92, PALETE_LARGURA_M)
        const h = alturaCargaM(s.composicao, slot.h)
        const dim = temFiltro && !atende(slot, s)
        let cor = corDoSaldo(modo, slot.end, s, faixasIdade)
        if (dim) cor = misturar(cor, COR_APAGADA, 0.88)
        estrados.push({ p: [slot.x, slot.y + 0.05, z], s: [prof, 0.1, largura], c: dim ? '#2a2f3a' : '#a16207' })
        blocos.push({ p: [slot.x, slot.y + 0.1 + (h - 0.1) / 2, z], s: [prof * 0.97, h - 0.1, largura * 0.97], c: cor })
      })
    }
    return { estrados, blocos }
  }, [layout, modo, faixasIdade, atende, temFiltro])
  return (
    <>
      <Instanciados itens={estrados} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.8} />
      </Instanciados>
      <Instanciados itens={blocos} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.55} metalness={0.05} />
      </Instanciados>
    </>
  )
}

/** Vãos vazios (modo ocupação) e superfície de seleção por clique. */
function Vaos({ layout, modo, onHover, onSelecionar }: {
  layout: CenaLayout; modo: ModoCor
  onHover: (i: number | null) => void; onSelecionar: (id: string | null) => void
}) {
  const fantasmas = useMemo<Inst[]>(
    () => modo === 'OCUPACAO'
      ? layout.slots.filter((s) => !s.end.saldos.length).map((s) => ({
          p: [s.x, s.y + s.h / 2, s.z], s: [s.d * 0.9, s.h * 0.9, s.w * 0.94],
          c: s.end.bloqueado ? '#6b7280' : '#22c55e',
        }))
      : [],
    [layout, modo],
  )
  const hit = useMemo<Inst[]>(
    () => layout.slots.map((s) => ({ p: [s.x, s.y + s.h / 2, s.z], s: [s.d, s.h, s.w], c: '#ffffff' })),
    [layout],
  )
  return (
    <>
      <Instanciados itens={fantasmas}>
        <meshBasicMaterial transparent opacity={0.1} depthWrite={false} toneMapped={false} />
      </Instanciados>
      <Instanciados
        itens={hit}
        pickable
        onPointerMove={(e) => { e.stopPropagation(); onHover(e.instanceId ?? null) }}
        onPointerOut={() => onHover(null)}
        onClick={(e) => {
          e.stopPropagation()
          if (e.instanceId != null) onSelecionar(layout.slots[e.instanceId]?.end.id ?? null)
        }}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </Instanciados>
    </>
  )
}

/** Paletes e caixas em escala real do endereço selecionado. */
function DetalheEndereco({ slot, modo, faixasIdade, saldoFocoChave }: {
  slot: SlotLayout; modo: ModoCor; faixasIdade: CenaProps['faixasIdade']; saldoFocoChave: string | null
}) {
  const MAX_PALETES = 10
  const { caixas, estrados, filmes, blocosSemDim } = useMemo(() => {
    type P = { s: SaldoDTO; caixas: number }
    const paletes: P[] = []
    for (const s of slot.end.saldos) {
      const c = s.composicao
      if (c.caixasPorPalete) {
        for (let i = 0; i < c.paletesCheios; i++) paletes.push({ s, caixas: c.caixasPorPalete })
        if (c.paleteParcial) paletes.push({ s, caixas: c.paleteParcial.caixas })
      } else paletes.push({ s, caixas: c.caixasTotal })
    }
    const lista = paletes.slice(0, MAX_PALETES)
    const passo = Math.min(PALETE_COMPRIMENTO_M + 0.05, slot.w / Math.max(1, lista.length))
    const caixas: Inst[] = [], estrados: Inst[] = [], filmes: Inst[] = [], blocosSemDim: Inst[] = []
    lista.forEach((pal, i) => {
      const zc = slot.z + (i - (lista.length - 1) / 2) * passo
      const chave = `${pal.s.produtoId}|${pal.s.lote ?? ''}`
      const apagado = saldoFocoChave != null && saldoFocoChave !== chave
      let cor = corDoSaldo(modo, slot.end, pal.s, faixasIdade)
      if (apagado) cor = misturar(cor, COR_APAGADA, 0.85)
      const yBase = slot.y + 0.14
      estrados.push({ p: [slot.x, slot.y + 0.07, zc], s: [PALETE_LARGURA_M, 0.14, PALETE_COMPRIMENTO_M], c: apagado ? '#3a3f4a' : '#b7791f' })
      const c = pal.s.composicao
      if (c.caixaCm && c.lastro) {
        const dim = { largura: c.caixaCm.largura / 100, altura: c.caixaCm.altura / 100, comprimento: c.caixaCm.comprimento / 100 }
        const cx = caixasDoPalete(pal.caixas, c.lastro, dim)
        let topo = 0
        for (const k of cx) {
          // grade: x do palete = comprimento (z do mundo); z do palete = largura (x do mundo)
          caixas.push({ p: [slot.x + k.z, yBase + k.y, zc + k.x], s: [k.sz * 0.97, k.sy * 0.97, k.sx * 0.97], c: cor })
          topo = Math.max(topo, k.y + k.sy / 2)
        }
        filmes.push({ p: [slot.x, yBase + topo / 2, zc], s: [PALETE_LARGURA_M * 1.01, topo, PALETE_COMPRIMENTO_M * 1.01], c: '#bae6fd' })
      } else {
        const h = alturaCargaM(c, slot.h) - 0.14
        blocosSemDim.push({ p: [slot.x, yBase + h / 2, zc], s: [PALETE_LARGURA_M * 0.95, h, PALETE_COMPRIMENTO_M * 0.95], c: cor })
      }
    })
    return { caixas, estrados, filmes, blocosSemDim }
  }, [slot, modo, faixasIdade, saldoFocoChave])
  return (
    <>
      <Instanciados itens={estrados} castShadow receiveShadow><meshStandardMaterial roughness={0.85} /></Instanciados>
      <Instanciados itens={caixas} castShadow receiveShadow><meshStandardMaterial roughness={0.6} /></Instanciados>
      <Instanciados itens={blocosSemDim} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.6} transparent opacity={0.85} />
      </Instanciados>
      <Instanciados itens={filmes}>
        <meshPhysicalMaterial transparent opacity={0.1} roughness={0.1} depthWrite={false} />
      </Instanciados>
    </>
  )
}

function CameraRig({ layout, slot, sinal, controlsRef }: {
  layout: CenaLayout; slot: SlotLayout | null; sinal: number; controlsRef: React.RefObject<OrbitControlsImpl | null>
}) {
  const { camera } = useThree()
  const meta = useRef<{ pos: THREE.Vector3; alvo: THREE.Vector3 } | null>(null)

  useEffect(() => {
    if (slot) {
      const alvo = new THREE.Vector3(slot.x, slot.y + slot.h * 0.45, slot.z)
      const lado = slot.lado === 'IMPAR' ? 1 : -1
      meta.current = { alvo, pos: new THREE.Vector3(slot.x + lado * 2.7, slot.y + slot.h * 0.75 + 0.4, slot.z + 1.9) }
    } else {
      const { minX, maxX, minZ, maxZ } = layout.bounds
      const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2
      const span = Math.max(maxX - minX, maxZ - minZ)
      meta.current = { alvo: new THREE.Vector3(cx, 0, cz), pos: new THREE.Vector3(cx + span * 0.75, span * 0.55 + 8, cz + span * 0.85) }
    }
  }, [slot, sinal, layout])

  useEffect(() => {
    const c = controlsRef.current
    if (!c) return
    const cancelar = () => { meta.current = null }
    c.addEventListener('start', cancelar)
    return () => c.removeEventListener('start', cancelar)
  }, [controlsRef])

  useFrame((_, dt) => {
    const m = meta.current, c = controlsRef.current
    if (!m || !c) return
    const k = 1 - Math.pow(0.0015, dt)
    camera.position.lerp(m.pos, k)
    c.target.lerp(m.alvo, k)
    c.update()
    if (camera.position.distanceTo(m.pos) < 0.05 && c.target.distanceTo(m.alvo) < 0.05) meta.current = null
  })
  return null
}

export default function Cena3D(props: CenaProps) {
  const { layout, modo, faixasIdade, selecionadoId, onSelecionar, atende, temFiltro, visaoGeralSinal, saldoFocoChave } = props
  const [hover, setHover] = useState<number | null>(null)
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const slotSel = useMemo(() => layout.slots.find((s) => s.end.id === selecionadoId) ?? null, [layout, selecionadoId])
  const slotHover = hover != null ? layout.slots[hover] ?? null : null
  const { minX, maxX, minZ, maxZ } = layout.bounds
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2
  const span = Math.max(maxX - minX, maxZ - minZ)

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ fov: 50, near: 0.05, far: 2000, position: [cx + span * 0.75, span * 0.55 + 8, cz + span * 0.85] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => onSelecionar(null)}
      style={{ background: 'radial-gradient(ellipse at 50% 30%, #0f1b33 0%, #050810 70%)' }}
    >
      <fog attach="fog" args={['#050810', span * 0.9, span * 3.2]} />
      <hemisphereLight args={['#bcd4ff', '#0a0f1c', 0.9]} />
      <directionalLight
        position={[cx + span * 0.5, span * 0.9 + 12, cz - span * 0.3]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-span * 0.7}
        shadow-camera-right={span * 0.7}
        shadow-camera-top={span * 0.7}
        shadow-camera-bottom={-span * 0.7}
        shadow-camera-far={span * 3}
        shadow-bias={-0.0004}
        target-position={[cx, 0, cz]}
      />
      <Galpao layout={layout} />
      <Estantes layout={layout} />
      <Placas3D layout={layout} />
      <Cargas layout={layout} modo={modo} faixasIdade={faixasIdade} atende={atende} temFiltro={temFiltro} />
      <Vaos layout={layout} modo={modo} onHover={setHover} onSelecionar={onSelecionar} />
      {slotSel && <DetalheEndereco slot={slotSel} modo={modo} faixasIdade={faixasIdade} saldoFocoChave={saldoFocoChave} />}
      {slotHover && slotHover.end.id !== selecionadoId && <Contorno slot={slotHover} cor="#7dd3fc" />}
      {slotSel && <Contorno slot={slotSel} cor="#fde047" />}
      {slotHover && slotHover.end.id !== selecionadoId && (
        <Html position={[slotHover.x, slotHover.y + slotHover.h + 0.15, slotHover.z]} center style={{ pointerEvents: 'none' }}>
          <div style={{
            padding: '4px 10px', borderRadius: 8, fontSize: 12, color: '#e2e8f0', whiteSpace: 'nowrap',
            background: 'rgba(15,23,42,.88)', border: '1px solid rgba(125,211,252,.5)',
          }}>
            <b>{slotHover.end.codigo ?? `${slotHover.end.rua}-${slotHover.end.predio}-${slotHover.end.nivel}-${slotHover.end.apto}`}</b>
            <div style={{ opacity: 0.7, fontSize: 11 }}>
              Rua {slotHover.end.rua} · Prédio {slotHover.end.predio} · Nível {slotHover.end.nivel} · Apto {slotHover.end.apto}
            </div>
            {slotHover.end.saldos.length === 0 && <div style={{ opacity: 0.8 }}>Vazio</div>}
            {slotHover.end.saldos.slice(0, 3).map((s, i) => (
              <div key={i} style={{ marginTop: 3, maxWidth: 320, whiteSpace: 'normal' }}>
                <div style={{ opacity: 0.9 }}>{s.codigo} · {s.nome.slice(0, 48)}</div>
                {s.op && (
                  <div style={{ color: '#fde047' }}>
                    OP {s.op.referencia}{s.op.cliente ? ` · ${s.op.cliente.slice(0, 40)}` : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Html>
      )}
      <OrbitControls
        ref={controlsRef as never}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={0.8}
        maxDistance={span * 2.5}
        maxPolarAngle={Math.PI * 0.495}
        target={[cx, 0, cz]}
      />
      <CameraRig layout={layout} slot={slotSel} sinal={visaoGeralSinal} controlsRef={controlsRef} />
    </Canvas>
  )
}
