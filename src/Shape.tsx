import type { ReactNode } from 'react'
import type { Kind } from './model'
import ServiceIcon from './ServiceIcon'

type Any = Kind | 'Projet'
interface P { X: number; Y: number }
export interface Cam { turn(x: number, y: number): { rx: number; ry: number }; at(x: number, y: number, z?: number): P }
type Tone = 'light' | 'dark' | 'blue'
type Face = (u: number, v: number) => P

const pts = (p: P[]) => p.map((q) => `${q.X.toFixed(1)},${q.Y.toFixed(1)}`).join(' ')
/** Chaque face s'éclaire selon son orientation. */
const SIDE: Record<Tone, (l: number) => string> = {
  light: (l) => `hsl(218 22% calc(var(--side) + ${l * 10}%))`, dark: (l) => `hsl(224 22% calc(var(--rack) + ${l * 9}%))`, blue: (l) => `hsl(224 55% ${62 + l * 14}%)`,
}
const TOP: Record<Tone, string> = { light: 'var(--cap)', dark: 'hsl(224 18% 34%)', blue: 'hsl(224 80% 92%)' }

/** Un volume droit posé au sol, à partir de son contour. `deco` dessine sur chaque face visible, de (0,0) en bas à (1,1) en haut. */
function Prism({ cam, outline, z, h, tone, deco }: { cam: Cam; outline: [number, number][]; z: number; h: number; tone: Tone; deco?(f: Face, side: number): ReactNode }) {
  return (
    <>
      {outline.map((a, i) => {
        const b = outline[(i + 1) % outline.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const n = cam.turn((b[1] - a[1]) / len, (a[0] - b[0]) / len)
        if (n.ry <= 0.001) return null
        const fill = SIDE[tone]((n.rx / 1.2247 + 1) / 2)
        const f: Face = (u, v) => cam.at(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, z + h * v)
        return <g key={i}><polygon className="iso-side" fill={fill} stroke={fill} points={pts([f(0, 1), f(1, 1), f(1, 0), f(0, 0)])} />{deco?.(f, i)}</g>
      })}
      <polygon className="iso-cap" fill={TOP[tone]} points={pts(outline.map(([x, y]) => cam.at(x, y, z + h)))} />
    </>
  )
}
const box = (x: number, y: number, w: number, d: number): [number, number][] => [[x - w, y - d], [x + w, y - d], [x + w, y + d], [x - w, y + d]]
const round = (x: number, y: number, r: number): [number, number][] => Array.from({ length: 24 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 12), y + r * Math.sin((i * Math.PI) / 12)])
const Quad = ({ f, u0, u1, v0, v1, fill }: { f: Face; u0: number; u1: number; v0: number; v1: number; fill: string }) => <polygon fill={fill} points={pts([f(u0, v0), f(u1, v0), f(u1, v1), f(u0, v1)])} />
const Line = ({ p, color, width = 2 }: { p: P[]; color: string; width?: number }) => <polyline fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" points={pts(p)} />
const Led = ({ p, color = '#5b7cff' }: { p: P; color?: string }) => <circle cx={p.X} cy={p.Y} r="2.2" fill={color} />

const BLUE = 'var(--shape-blue)', INK = 'var(--pencil)', PALE = 'var(--pale)'
/** Les faces avant et arrière d'un panneau debout, celles qui portent le dessin. */
const flat = (side: number) => side % 2 === 0

const rack = (units: number) => (f: Face) => Array.from({ length: units }, (_, k) => {
  const v0 = (k + 0.14) / units, v1 = (k + 0.86) / units, v = (v0 + v1) / 2
  return <g key={k}><Quad f={f} u0={0.08} u1={0.92} v0={v0} v1={v1} fill="hsl(224 22% 11%)" /><Led p={f(0.18, v)} /><Led p={f(0.3, v)} color={k % 2 ? '#5b7cff' : '#3ddc97'} /><Line p={[f(0.46, v), f(0.84, v)]} color="#56627f" /></g>
})

const HEIGHTS: Record<Any, number> = { 'Base de données': 54, API: 48, Serveur: 58, 'Site web': 56, Stockage: 48, 'E-mail': 50, Authentification: 60, Paiement: 46, IA: 26, Domaine: 58, Autre: 34, Projet: 42 }
export const shapeHeight = (kind: Any) => HEIGHTS[kind]

/** La forme 3D d'un type d'élément, centrée en x, y et posée à la hauteur z. */
export function Shape3D({ cam, kind, x, y, z }: { cam: Cam; kind: Any; x: number; y: number; z: number }) {
  const h = HEIGHTS[kind]
  switch (kind) {
    case 'Base de données': return <>{[0, 1, 2].map((k) => <Prism key={k} cam={cam} outline={round(x, y, 36)} z={z + k * 19} h={16} tone="blue" />)}</>
    case 'API': return <Prism cam={cam} outline={box(x, y, 38, 38)} z={z} h={h} tone="dark" deco={rack(3)} />
    case 'Serveur': return <Prism cam={cam} outline={box(x, y, 27, 27)} z={z} h={h} tone="dark" deco={rack(5)} />
    case 'Site web': return <Prism cam={cam} outline={box(x, y, 46, 7)} z={z} h={h} tone="light" deco={(f, i) => flat(i) && <>
      <Quad f={f} u0={0.04} u1={0.96} v0={0.06} v1={0.94} fill="var(--paper)" /><Quad f={f} u0={0.04} u1={0.96} v0={0.76} v1={0.94} fill={BLUE} />
      {[0.1, 0.17, 0.24].map((u) => <Led key={u} p={f(u, 0.85)} color="#fff" />)}
      <Quad f={f} u0={0.1} u1={0.46} v0={0.18} v1={0.64} fill={PALE} /><Line p={[f(0.56, 0.58), f(0.88, 0.58)]} color={INK} /><Line p={[f(0.56, 0.42), f(0.88, 0.42)]} color={INK} /><Line p={[f(0.56, 0.26), f(0.76, 0.26)]} color={INK} /></>} />
    case 'E-mail': return <Prism cam={cam} outline={box(x, y, 44, 6)} z={z} h={h} tone="light" deco={(f, i) => flat(i) && <>
      <Quad f={f} u0={0.04} u1={0.96} v0={0.06} v1={0.94} fill="var(--paper)" />
      <Line p={[f(0.04, 0.06), f(0.38, 0.5)]} color={INK} /><Line p={[f(0.96, 0.06), f(0.62, 0.5)]} color={INK} /><Line p={[f(0.04, 0.94), f(0.5, 0.36), f(0.96, 0.94)]} color={BLUE} width={2.5} /></>} />
    case 'Paiement': return <Prism cam={cam} outline={box(x, y, 44, 4)} z={z} h={h} tone="light" deco={(f, i) => flat(i) && <>
      <Quad f={f} u0={0} u1={1} v0={0} v1={1} fill={BLUE} /><Quad f={f} u0={0} u1={1} v0={0.66} v1={0.84} fill="#14161a" /><Quad f={f} u0={0.1} u1={0.28} v0={0.28} v1={0.52} fill="#f2c14e" /><Line p={[f(0.5, 0.24), f(0.88, 0.24)]} color="#fff" /></>} />
    case 'Stockage': return <Prism cam={cam} outline={box(x, y, 36, 36)} z={z} h={h} tone="light" deco={(f) => [0, 1].map((k) => (
      <g key={k}><Quad f={f} u0={0.07} u1={0.93} v0={k / 2 + 0.05} v1={k / 2 + 0.45} fill="var(--paper)" /><Line p={[f(0.38, k / 2 + 0.27), f(0.62, k / 2 + 0.27)]} color={BLUE} width={3.5} /></g>))} />
    case 'Authentification': {
      const arch = Array.from({ length: 13 }, (_, i) => { const a = (i * Math.PI) / 12; return cam.at(x + 19 * Math.cos(a), y, z + 30 + 22 * Math.sin(a)) })
      return <><Line p={arch} color="#7f8ba3" width={7} /><Prism cam={cam} outline={box(x, y, 32, 12)} z={z} h={30} tone="blue" deco={(f, i) => flat(i) && <><Led p={f(0.5, 0.6)} color="#14161a" /><Line p={[f(0.5, 0.56), f(0.5, 0.32)]} color="#14161a" width={3} /></>} /></>
    }
    case 'IA': return <>
      {[-24, -8, 8, 24].flatMap((o) => [[x + o, y, 2.5, 48], [x, y + o, 48, 2.5]].map(([px, py, w, d], i) => <Prism key={`${o}${i}`} cam={cam} outline={box(px, py, w, d)} z={z} h={5} tone="blue" />))}
      <Prism cam={cam} outline={box(x, y, 38, 38)} z={z + 5} h={13} tone="dark" /><Prism cam={cam} outline={box(x, y, 20, 20)} z={z + 18} h={8} tone="blue" /></>
    case 'Domaine': {
      const c = cam.at(x, y, z + 28), line = { fill: 'none', stroke: BLUE, strokeWidth: 2 }
      return <><circle cx={c.X} cy={c.Y} r="31" fill="var(--paper)" stroke="var(--zone-line)" /><ellipse cx={c.X} cy={c.Y} rx="13" ry="31" {...line} /><ellipse cx={c.X} cy={c.Y} rx="31" ry="11" {...line} /></>
    }
    case 'Projet': return <><Prism cam={cam} outline={box(x - 18, y, 20, 14)} z={z} h={h} tone="blue" /><Prism cam={cam} outline={box(x, y, 42, 14)} z={z} h={h - 8} tone="blue" /></>
    default: return <Prism cam={cam} outline={box(x, y, 30, 30)} z={z} h={h} tone="light" deco={(f) => <Quad f={f} u0={0.42} u1={0.58} v0={0} v1={1} fill={PALE} />} />
  }
}

const LINE = { fill: 'none', stroke: INK, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
const FRAME = { fill: 'var(--paper)', stroke: 'var(--zone-line)', strokeWidth: 1.5 }
const server = (x: number, w: number, units: number, unit: number) => (
  <>
    <rect x={x} y={(48 - units * unit - 4) / 2} width={w} height={units * unit + 4} rx="4" fill="#232938" stroke="#4a5470" />
    {Array.from({ length: units }, (_, k) => { const y = (48 - units * unit) / 2 + k * unit; return <g key={k}><rect x={x + 3} y={y + 1} width={w - 6} height={unit - 2} rx="1.5" fill="#141824" /><circle cx={x + 7} cy={y + unit / 2} r="1.6" fill="#5b7cff" /><circle cx={x + 12} cy={y + unit / 2} r="1.6" fill={k % 2 ? '#5b7cff' : '#3ddc97'} /><path d={`M${x + 17} ${y + unit / 2}H${x + w - 7}`} stroke="#56627f" strokeWidth="1.8" strokeLinecap="round" /></g> })}
  </>
)
/** Les mêmes objets, à plat, dans un carré de 48. */
function drawing(kind: Any): ReactNode {
  switch (kind) {
    case 'Base de données': return <>{[30, 19, 8].map((y) => <g key={y}><path d={`M6 ${y + 3}v7c0 3 8 5.5 18 5.5s18-2.5 18-5.5v-7z`} fill="#8ea6ec" /><ellipse cx="24" cy={y + 3} rx="18" ry="5.5" fill="#dfe7ff" stroke="#8ea6ec" /></g>)}</>
    case 'API': return server(3, 42, 3, 12)
    case 'Serveur': return server(9, 30, 5, 8.4)
    case 'Site web': return <><rect x="2" y="6" width="44" height="36" rx="5" {...FRAME} /><path d="M2 15v-4a5 5 0 0 1 5-5h34a5 5 0 0 1 5 5v4z" fill={BLUE} /><g fill="#fff"><circle cx="8" cy="10.5" r="1.5" /><circle cx="13" cy="10.5" r="1.5" /><circle cx="18" cy="10.5" r="1.5" /></g><rect x="7" y="20" width="15" height="16" rx="2" fill={PALE} /><path d="M27 22h13M27 28h13M27 34h8" {...LINE} /></>
    case 'E-mail': return <><rect x="2" y="8" width="44" height="32" rx="4" {...FRAME} /><path d="M4 38l14-13M44 38L30 25" {...LINE} /><path d="M4 10l20 17L44 10" {...LINE} stroke={BLUE} strokeWidth="2.5" /></>
    case 'Paiement': return <><rect x="2" y="9" width="44" height="30" rx="5" fill={BLUE} /><path d="M2 15h44v6H2z" fill="#14161a" /><rect x="7" y="26" width="9" height="7" rx="1.5" fill="#f2c14e" /><path d="M24 32h16" {...LINE} stroke="#fff" /></>
    case 'Stockage': return <>{[5, 25].map((y) => <g key={y}><rect x="4" y={y} width="40" height="18" rx="4" {...FRAME} /><path d={`M18 ${y + 9}h12`} {...LINE} stroke={BLUE} strokeWidth="3" /></g>)}</>
    case 'Authentification': return <><path d="M14 23v-7a10 10 0 0 1 20 0v7" {...LINE} stroke="#7f8ba3" strokeWidth="5" /><rect x="7" y="21" width="34" height="23" rx="5" fill="#8ea6ec" /><path d="M24 31v5" {...LINE} stroke="#14161a" strokeWidth="3" /><circle cx="24" cy="30" r="2.8" fill="#14161a" /></>
    case 'IA': return <><path d="M15 3v42M24 3v42M33 3v42M3 15h42M3 24h42M3 33h42" {...LINE} stroke="#8ea6ec" strokeWidth="3" /><rect x="8" y="8" width="32" height="32" rx="5" fill="#232938" /><rect x="16" y="16" width="16" height="16" rx="3" fill="#dfe7ff" /></>
    case 'Domaine': return <><circle cx="24" cy="24" r="20" {...FRAME} /><path d="M4 24h40M24 4c-12 11-12 29 0 40M24 4c12 11 12 29 0 40" {...LINE} /></>
    case 'Projet': return <path d="M3 12a4 4 0 0 1 4-4h11l5 5h18a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" fill="#8ea6ec" />
    default: return <><rect x="6" y="8" width="36" height="32" rx="4" {...FRAME} /><path d="M20 8h8v32h-8z" fill={PALE} /></>
  }
}

/** La forme à plat du type d'élément, avec le logo de l'hébergeur dans le coin. */
export default function Shape2D({ kind, provider }: { kind: Any; provider: string }) {
  return (
    <span className="shape">
      <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">{drawing(kind)}</svg>
      {provider && <span className="shape-logo"><ServiceIcon provider={provider} kind={kind} size={16} /></span>}
    </span>
  )
}
