'use client'

/**
 * Cartão da tela de Módulos: carrossel com mensagens de fim de ano e as novidades da área fiscal na
 * Reforma Tributária (IBS e CBS — EC 132/2023 e LC 214/2025). Troca sozinho a cada 6 s, pausa com o
 * mouse em cima e pode ser navegado pelos pontos. Respeita "reduzir movimento" do sistema operacional.
 */
import { useEffect, useState, type ReactNode } from 'react'
import {
  IconBuildingBank,
  IconCalculator,
  IconChristmasTree,
  IconCircleCheck,
  IconFileInvoice,
  IconReceiptRefund,
  IconReceiptTax,
  IconSparkles,
  IconStarFilled,
  IconScale,
} from '@tabler/icons-react'

interface Slide {
  id: string
  fundo: string
  claro?: boolean
  arte: ReactNode
  selo?: string
  titulo: string
  texto: string
}

const INTERVALO_MS = 6000

const ESTILOS = `
@keyframes vzNeve { 0% { transform: translateY(-12px) translateX(0); opacity: 0 } 10% { opacity: .9 } 100% { transform: translateY(270px) translateX(14px); opacity: 0 } }
@keyframes vzBrilho { 0%,100% { opacity: .35; transform: scale(.85) } 50% { opacity: 1; transform: scale(1.15) } }
@keyframes vzFogo { 0% { transform: scale(0); opacity: 1 } 70% { opacity: 1 } 100% { transform: scale(1); opacity: 0 } }
@keyframes vzFlutua { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-5px) } }
@keyframes vzEntra { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: translateY(0) } }
@keyframes vzBarra { from { width: 0 } to { width: 100% } }
.vz-flutua { animation: vzFlutua 3.2s ease-in-out infinite }
.vz-entra { animation: vzEntra .6s ease-out both }
@media (prefers-reduced-motion: reduce) {
  .vz-anim, .vz-flutua, .vz-entra { animation: none !important }
}
`

/** Flocos de neve caindo (posições fixas para não mudar a cada render). */
function Neve() {
  const flocos = [6, 14, 22, 31, 39, 47, 55, 63, 71, 79, 87, 94]
  return (
    <>
      {flocos.map((x, i) => (
        <span
          key={x}
          className="vz-anim absolute rounded-full bg-white"
          style={{
            left: `${x}%`,
            top: 0,
            width: i % 3 === 0 ? 5 : 3,
            height: i % 3 === 0 ? 5 : 3,
            animation: `vzNeve ${5 + (i % 4)}s linear ${(i * 0.45).toFixed(2)}s infinite`,
          }}
        />
      ))}
    </>
  )
}

/** Fogos de artifício (anéis que se abrem). */
function Fogos() {
  const fogos = [
    { x: 18, y: 22, c: '#FBBF24', d: 0 },
    { x: 80, y: 18, c: '#F472B6', d: 0.9 },
    { x: 62, y: 40, c: '#60A5FA', d: 1.7 },
    { x: 30, y: 48, c: '#34D399', d: 2.4 },
  ]
  return (
    <>
      {fogos.map((f) => (
        <span
          key={`${f.x}-${f.y}`}
          className="vz-anim absolute rounded-full"
          style={{
            left: `${f.x}%`,
            top: `${f.y}%`,
            width: 54,
            height: 54,
            marginLeft: -27,
            marginTop: -27,
            border: `2px dotted ${f.c}`,
            boxShadow: `0 0 12px ${f.c}`,
            animation: `vzFogo 2.6s ease-out ${f.d}s infinite`,
          }}
        />
      ))}
    </>
  )
}

/** Brilhos piscando (estrelinhas). */
function Brilhos({ cor }: { cor: string }) {
  const pontos = [
    { x: 10, y: 15 }, { x: 88, y: 12 }, { x: 92, y: 62 }, { x: 8, y: 70 }, { x: 50, y: 8 },
  ]
  return (
    <>
      {pontos.map((p, i) => (
        <IconStarFilled
          key={`${p.x}-${p.y}`}
          size={i % 2 ? 8 : 11}
          className="vz-anim absolute"
          style={{ left: `${p.x}%`, top: `${p.y}%`, color: cor, animation: `vzBrilho 2.4s ease-in-out ${i * 0.5}s infinite` }}
        />
      ))}
    </>
  )
}

/** Ícone central em "placa" de vidro, com selo. */
function Placa({ icone, cor, claro }: { icone: ReactNode; cor: string; claro?: boolean }) {
  return (
    <div className="vz-flutua relative">
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
        style={{
          background: claro ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.14)',
          border: claro ? `1px solid ${cor}33` : '1px solid rgba(255,255,255,.28)',
          backdropFilter: 'blur(4px)',
        }}
      >
        {icone}
      </div>
    </div>
  )
}

const SLIDES: Slide[] = [
  {
    id: 'natal',
    fundo: 'linear-gradient(145deg, #7F1D1D 0%, #B91C1C 45%, #14532D 100%)',
    arte: (
      <div className="vz-flutua relative">
        <IconChristmasTree size={62} stroke={1.4} color="#BBF7D0" />
        <IconStarFilled
          size={16}
          className="vz-anim absolute"
          style={{ left: 23, top: -6, color: '#FDE047', animation: 'vzBrilho 1.8s ease-in-out infinite' }}
        />
      </div>
    ),
    titulo: 'Feliz Natal!',
    texto: 'Que a paz e a alegria desta época iluminem sua família e sua empresa.',
  },
  {
    id: 'ano-novo',
    fundo: 'linear-gradient(145deg, #0B1026 0%, #1E1B4B 55%, #312E81 100%)',
    arte: (
      <div className="vz-flutua text-center">
        <span
          className="block font-extrabold tracking-tight"
          style={{
            fontSize: 46,
            lineHeight: 1,
            background: 'linear-gradient(180deg, #FDE68A 0%, #F59E0B 100%)',
            WebkitBackgroundClip: 'text',
            color: 'transparent',
            textShadow: '0 0 18px rgba(251,191,36,.35)',
          }}
        >
          2027
        </span>
      </div>
    ),
    titulo: 'Feliz Ano Novo!',
    texto: 'Um ano de conquistas, boas parcerias e muito crescimento para todos nós.',
  },
  {
    id: 'emissao',
    fundo: 'linear-gradient(150deg, #ECFDF5 0%, #D1FAE5 100%)',
    claro: true,
    selo: 'Reforma Tributária',
    arte: <Placa claro cor="#059669" icone={<IconFileInvoice size={34} stroke={1.5} color="#059669" />} />,
    titulo: 'NF-e, NFC-e e CT-e com IBS e CBS',
    texto: 'Grupo IBS/CBS no XML, conforme a LC 214/2025 e as NTs 2025.002 e 2025.001.',
  },
  {
    id: 'creditos',
    fundo: 'linear-gradient(150deg, #EFF6FF 0%, #DBEAFE 100%)',
    claro: true,
    selo: 'Reforma Tributária',
    arte: <Placa claro cor="#2563EB" icone={<IconReceiptTax size={34} stroke={1.5} color="#2563EB" />} />,
    titulo: 'Créditos nas compras',
    texto: 'O IBS e a CBS destacados nas NF-e de entrada viram crédito automaticamente.',
  },
  {
    id: 'apuracao',
    fundo: 'linear-gradient(150deg, #F5F3FF 0%, #EDE9FE 100%)',
    claro: true,
    selo: 'Reforma Tributária',
    arte: <Placa claro cor="#7C3AED" icone={<IconCalculator size={34} stroke={1.5} color="#7C3AED" />} />,
    titulo: 'Apuração mensal de IBS e CBS',
    texto: 'Débitos e créditos apurados separadamente, com saldo a pagar ou a recuperar.',
  },
  {
    id: 'receita',
    fundo: 'linear-gradient(150deg, #FFFBEB 0%, #FEF3C7 100%)',
    claro: true,
    selo: 'Reforma Tributária',
    arte: <Placa claro cor="#D97706" icone={<IconBuildingBank size={34} stroke={1.5} color="#D97706" />} />,
    titulo: 'Conferência com a Receita',
    texto: 'Compare seus documentos com a apuração assistida da CBS da Receita Federal.',
  },
  {
    id: 'ajuste',
    fundo: 'linear-gradient(150deg, #FDF2F8 0%, #FCE7F3 100%)',
    claro: true,
    selo: 'Reforma Tributária',
    arte: <Placa claro cor="#DB2777" icone={<IconReceiptRefund size={34} stroke={1.5} color="#DB2777" />} />,
    titulo: 'Notas de crédito e de débito',
    texto: 'Ajuste o IBS e a CBS a partir de uma NF-e já autorizada, sem retrabalho.',
  },
  {
    id: 'orcamento',
    fundo: 'linear-gradient(150deg, #F0FDFA 0%, #CCFBF1 100%)',
    claro: true,
    selo: 'Reforma Tributária',
    arte: <Placa claro cor="#0D9488" icone={<IconScale size={34} stroke={1.5} color="#0D9488" />} />,
    titulo: 'Orçamento pronto para 2027',
    texto: 'O cálculo do orçamento já troca o PIS/Cofins pela CBS e considera o crédito de IBS/CBS.',
  },
  {
    id: 'integracao',
    fundo: 'linear-gradient(150deg, #ECFDF5 0%, #ECFDF5 100%)',
    claro: true,
    arte: (
      <div className="vz-flutua relative">
        <div className="w-32 h-20 rounded-lg bg-white/80 border border-green-200 shadow-sm flex items-center justify-center gap-2">
          <div className="flex items-end gap-1 h-10">
            <div className="w-2 h-4 rounded-sm bg-green-300" />
            <div className="w-2 h-7 rounded-sm bg-green-400" />
            <div className="w-2 h-5 rounded-sm bg-green-300" />
            <div className="w-2 h-9 rounded-sm bg-green-500" />
            <div className="w-2 h-6 rounded-sm bg-green-400" />
          </div>
        </div>
        <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-green-500 flex items-center justify-center shadow-md">
          <IconCircleCheck size={20} color="white" fill="#16A34A" />
        </div>
      </div>
    ),
    titulo: 'Tudo em um só lugar',
    texto: 'Integração completa entre os módulos para uma gestão mais eficiente.',
  },
]

export default function IntegrationCard() {
  const [atual, setAtual] = useState(0)
  const [pausado, setPausado] = useState(false)

  useEffect(() => {
    if (pausado) return
    const t = setTimeout(() => setAtual((i) => (i + 1) % SLIDES.length), INTERVALO_MS)
    return () => clearTimeout(t)
  }, [atual, pausado])

  const s = SLIDES[atual]
  const corTitulo = s.claro ? '#111827' : '#FFFFFF'
  const corTexto = s.claro ? '#4B5563' : 'rgba(255,255,255,.85)'

  return (
    <div
      className="relative rounded-[20px] h-[260px] overflow-hidden select-none"
      style={{ background: s.fundo, transition: 'background 700ms ease' }}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      role="region"
      aria-roledescription="carrossel"
      aria-label="Mensagens e novidades"
    >
      <style>{ESTILOS}</style>

      {/* Efeitos de fundo por slide */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden>
        {s.id === 'natal' && <Neve />}
        {s.id === 'ano-novo' && (
          <>
            <Fogos />
            <Brilhos cor="#FDE68A" />
          </>
        )}
        {s.claro && s.id !== 'integracao' && (
          <div
            className="absolute -right-10 -top-10 w-40 h-40 rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(255,255,255,.7) 0%, rgba(255,255,255,0) 70%)' }}
          />
        )}
      </div>

      {/* Selo do tema */}
      {s.selo && (
        <span
          key={`selo-${s.id}`}
          className="vz-entra absolute left-4 top-4 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide"
          style={{ background: 'rgba(255,255,255,.9)', color: '#374151', boxShadow: '0 1px 3px rgba(0,0,0,.08)' }}
        >
          <IconSparkles size={12} />
          {s.selo}
        </span>
      )}

      {/* Conteúdo */}
      <div key={s.id} className={`vz-entra relative flex flex-col items-center justify-center h-full px-7 text-center ${s.selo ? "pt-9 pb-7" : "pb-6"}`} aria-live="polite">
        <div className={`flex items-center justify-center ${s.selo ? "mb-3" : "mb-4 mt-2"}`} style={{ minHeight: s.selo ? 66 : 84 }}>
          {s.arte}
        </div>
        <p className="text-base font-bold leading-snug" style={{ color: corTitulo }}>
          {s.titulo}
        </p>
        <p className="text-sm mt-1 leading-relaxed max-w-[290px]" style={{ color: corTexto }}>
          {s.texto}
        </p>
      </div>

      {/* Navegação: pontos (o atual mostra o progresso até o próximo) */}
      <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-1.5">
        {SLIDES.map((sl, i) => {
          const ativo = i === atual
          return (
            <button
              key={sl.id}
              type="button"
              aria-label={`Mostrar: ${sl.titulo}`}
              aria-current={ativo}
              onClick={() => setAtual(i)}
              className="relative h-1.5 rounded-full overflow-hidden transition-all duration-300"
              style={{
                width: ativo ? 28 : 8,
                background: s.claro ? 'rgba(17,24,39,.18)' : 'rgba(255,255,255,.35)',
              }}
            >
              {ativo && (
                <span
                  key={`${sl.id}-${pausado ? 'p' : 'r'}`}
                  className="vz-anim absolute inset-y-0 left-0 rounded-full"
                  style={{
                    background: s.claro ? '#374151' : '#FFFFFF',
                    width: pausado ? '100%' : undefined,
                    animation: pausado ? 'none' : `vzBarra ${INTERVALO_MS}ms linear forwards`,
                  }}
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
