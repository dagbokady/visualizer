import { RotateCcw, RotateCw } from 'lucide-react'
import { memo, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import FlowDots from './FlowDots'
import { flowThrough, touched, type FlowLink } from './flow'
import { layout } from './layout'
import type { Kind } from './model'
import ServiceIcon from './ServiceIcon'

export interface IsoItem { id: string; title: string; subtitle: string; meta: string; alert?: boolean; provider: string; kind: Kind | 'Projet'; lane?: string }

const HALF = 52, HEIGHT = 26, LIFT = 16, FLOOR = 10
const SIZE = { cellX: 215, cellY: 215, gapX: 105, gapY: 60, pad: 14, solo: true }
/** Hauteur gardée libre en bas pour les boutons. */
const TOOLS = 64
const START = { yaw: 45, tilt: 0.577 }
const cut = (s: string, n = 24) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

interface P { X: number; Y: number }
/** Caméra : on tourne le sol autour de son centre, puis on l'écrase selon l'inclinaison. */
function camera(yaw: number, tilt: number, cx: number, cy: number) {
  const a = (yaw * Math.PI) / 180, cos = Math.cos(a) * 1.2247, sin = Math.sin(a) * 1.2247
  const up = Math.sqrt(1 - tilt * tilt) * 1.2247
  const turn = (x: number, y: number) => ({ rx: x * cos - y * sin, ry: x * sin + y * cos })
  return {
    up, turn,
    at(x: number, y: number, z = 0): P { const t = turn(x - cx, y - cy); return { X: t.rx, Y: t.ry * tilt - z * up } },
  }
}
type Camera = ReturnType<typeof camera>
const pts = (p: P[]) => p.map((q) => `${q.X.toFixed(1)},${q.Y.toFixed(1)}`).join(' ')

/** Un pavé posé au sol : ses faces visibles dépendent de l'angle de vue. */
function Slab({ cam, x0, y0, x1, y1, z, h, className, blue }: { cam: Camera; x0: number; y0: number; x1: number; y1: number; z: number; h: number; className: string; blue?: boolean }) {
  const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const
  const normals = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const
  return (
    <>
      {normals.map(([nx, ny], i) => {
        const n = cam.turn(nx, ny)
        if (n.ry <= 0.001) return null
        const a = c[i], b = c[(i + 1) % 4], light = (n.rx / 1.2247 + 1) / 2
        const fill = blue ? `hsl(227 100% ${48 + light * 14}%)` : `hsl(218 20% ${87 + light * 8}%)`
        return <polygon key={i} className="iso-side" fill={fill} stroke={fill} points={pts([cam.at(a[0], a[1], z + h), cam.at(b[0], b[1], z + h), cam.at(b[0], b[1], z), cam.at(a[0], a[1], z)])} />
      })}
      <polygon className={className} points={pts(c.map(([x, y]) => cam.at(x, y, z + h)))} />
    </>
  )
}

interface BlockProps { item: IsoItem; cam: Camera; x: number; y: number; z: number; active: boolean; onSelect(): void }
function Block({ item, cam, x, y, z, active, onSelect }: BlockProps) {
  const c = cam.at(x, y, z + HEIGHT), foot = Math.max(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => cam.at(x + a * HALF, y + b * HALF, z).Y))
  return (
    <g className={`iso-block${active ? ' active' : ''}`} role="button" tabIndex={0} aria-pressed={active} aria-label={[item.title, item.subtitle, item.provider, item.meta].filter(Boolean).join(', ')}
      onClick={onSelect} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect() } }}>
      <polygon className="iso-shadow" points={pts([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => cam.at(x + a * HALF * 1.12, y + b * HALF * 1.12, z)))} />
      <g className="iso-body" style={{ transform: active ? `translateY(-${LIFT}px)` : undefined }}>
        <Slab cam={cam} x0={x - HALF} x1={x + HALF} y0={y - HALF} y1={y + HALF} z={z} h={HEIGHT} className="iso-top" blue={active} />
        {/* Debout, pas couché sur la face : un logo déformé ne se reconnaît plus. */}
        <ellipse className="iso-spot" cx={c.X} cy={c.Y + 8} rx="24" ry="9" />
        <ServiceIcon provider={item.provider} kind={item.kind} size={48} x={c.X - 24} y={c.Y - 48} />
      </g>
      <g className="iso-label" textAnchor="middle" transform={`translate(${c.X} ${foot + 24})`}>
        <text className="iso-title">{cut(item.title)}</text>
        {item.subtitle && <text y={18}>{cut(item.subtitle, 34)}</text>}
        <text y={item.subtitle ? 35 : 18} className={item.alert ? 'late' : ''}>{cut(item.meta, 40)}</text>
      </g>
    </g>
  )
}

export default memo(IsoScene)
function IsoScene({ items, links, selected, onSelect }: { items: IsoItem[]; links: FlowLink[]; selected: string | null; onSelect(id: string | null): void }) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const [size, setSize] = useState({ w: 1, h: 1 })
  const [view, setView] = useState({ ...START, zoom: 1, dx: 0, dy: 0 })

  // Molette et souris envoient plus d'événements que l'écran n'a d'images : on les regroupe.
  const waiting = useRef<((v: typeof view) => typeof view)[]>([]), frame_ = useRef(0)
  const soon = (fn: (v: typeof view) => typeof view) => {
    waiting.current.push(fn)
    if (!frame_.current) frame_.current = requestAnimationFrame(() => { const all = waiting.current; waiting.current = []; frame_.current = 0; setView((v) => all.reduce((a, f) => f(a), v)) })
  }
  // Mesuré avant le premier affichage, pour ne pas montrer un cadre vide.
  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => setSize({ w: Math.max(el.clientWidth, 1), h: Math.max(el.clientHeight, 1) })
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    // React pose un écouteur « passif » sur la molette : il faut le nôtre pour empêcher la page de défiler.
    const wheel = (e: WheelEvent) => { e.preventDefault(); soon((v) => ({ ...v, zoom: Math.min(4, Math.max(0.4, v.zoom * Math.exp(-e.deltaY * 0.002))) })) }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => { cancelAnimationFrame(frame_.current); frame_.current = 0; watch.disconnect(); el.removeEventListener('wheel', wheel) }
  }, [])

  const plan = useMemo(() => layout(items.map((i) => ({ id: i.id, group: i.provider, lane: i.lane })), links, SIZE), [items, links])
  const ground = useMemo(() => {
    const p = [...plan.at.values()]
    return p.length ? { x: (Math.min(...p.map((q) => q.x)) + Math.max(...p.map((q) => q.x))) / 2, y: (Math.min(...p.map((q) => q.y)) + Math.max(...p.map((q) => q.y))) / 2 } : { x: 0, y: 0 }
  }, [plan])
  const cam = camera(view.yaw, view.tilt, ground.x, ground.y)

  // Le cadre suit la rotation : tout reste visible, quel que soit l'angle.
  const spots = [...plan.at.values()].map((p) => cam.at(p.x, p.y))
  const corners = plan.zones.flatMap((z) => [cam.at(z.x0, z.y0), cam.at(z.x1, z.y0), cam.at(z.x1, z.y1), cam.at(z.x0, z.y1)])
  const xs = [...spots.flatMap((p) => [p.X - 165, p.X + 165]), ...corners.flatMap((p) => [p.X - 70, p.X + 70])], ys = [...spots.flatMap((p) => [p.Y - 105, p.Y + 145]), ...corners.flatMap((p) => [p.Y - 45, p.Y + 20])]
  const frame = xs.length ? { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } : { x0: 0, x1: 1, y0: 0, y1: 1 }
  const scale = Math.min(size.w / (frame.x1 - frame.x0), Math.max(size.h - TOOLS, 1) / (frame.y1 - frame.y0), 1.5) * view.zoom
  const w = size.w / scale, h = size.h / scale
  const left = (frame.x0 + frame.x1) / 2 - w / 2 - view.dx, top = (frame.y0 + frame.y1) / 2 - h / 2 + TOOLS / 2 / scale - view.dy

  // Sans choix, tout communique. Avec un choix, il ne reste que ce qui passe par ce bloc.
  const order = useMemo(() => (selected ? flowThrough(selected, links) : new Map(links.map((l) => [l.id, 0]))), [selected, links])
  const lit = useMemo(() => (selected ? touched(selected, links, order) : null), [selected, links, order])
  const shown = (id: string) => !lit || lit.has(id)
  const sorted = items.filter((i) => shown(i.id)).map((i) => ({ i, p: plan.at.get(i.id)! })).sort((a, b) => cam.turn(a.p.x, a.p.y).ry - cam.turn(b.p.x, b.p.y).ry)
  const inZone = (id: string) => plan.zones.includes(plan.zoneOf.get(id)!)

  const paths = links.flatMap((l) => {
    const a = plan.at.get(l.from), b = plan.at.get(l.to)
    if (!a || !b) return []
    const from = plan.zoneOf.get(l.from)!, to = plan.zoneOf.get(l.to)!
    // Entre deux zones, le lien tourne dans le couloir juste avant l'arrivée, sans traverser les cases.
    const bend = from === to || to.x0 < from.x1 ? (a.x + b.x) / 2 : to.x0 - SIZE.gapX / 2
    // Un bloc posé entre les deux cacherait le lien : il passe alors derrière lui.
    const hidden = Math.abs(a.y - b.y) < 1 && [...plan.at].some(([id, p]) => shown(id) && Math.abs(p.y - a.y) < 1 && p.x > Math.min(a.x, b.x) + 1 && p.x < Math.max(a.x, b.x) - 1)
    const side = Math.sign(b.x - a.x) * (HALF + 24), back = a.y - HALF - 28
    const route = hidden ? [a, { x: a.x + side, y: a.y }, { x: a.x + side, y: back }, { x: b.x - side, y: back }, { x: b.x - side, y: b.y }, b] : Math.abs(a.x - b.x) < 1 ? [a, b] : [a, { x: bend, y: a.y }, { x: bend, y: b.y }, b]
    if (!order.has(l.id)) return []
    const line = route.map((q) => cam.at(q.x, q.y, FLOOR))
    return [{ id: l.id, d: `M${line.map((q) => `${q.X.toFixed(1)} ${q.Y.toFixed(1)}`).join('L')}`, line: line.flatMap((q) => [q.X, q.Y]) }]
  })

  const track = { x: -left * scale, y: -top * scale, scale, routes: paths.map((p) => p.line) }

  const down = (e: PointerEvent) => { if (!(e.target as Element).closest('button')) drag.current = { x: e.clientX, y: e.clientY, moved: false } }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    if (!d.moved) { d.moved = true; box.current?.setPointerCapture(e.pointerId) }
    d.x = e.clientX; d.y = e.clientY
    if (e.shiftKey) soon((v) => ({ ...v, dx: v.dx + dx / scale, dy: v.dy + dy / scale }))
    else soon((v) => ({ ...v, yaw: v.yaw - dx * 0.4, tilt: Math.min(0.9, Math.max(0.35, v.tilt + dy * 0.002)) }))
  }
  const up = (e: PointerEvent) => {
    if (drag.current && !drag.current.moved && !(e.target as Element).closest('.iso-block')) onSelect(null)
    drag.current = null
  }
  const turn = (by: number) => setView((v) => ({ ...v, yaw: v.yaw + by }))
  const moved = view.zoom !== 1 || view.dx !== 0 || view.dy !== 0 || view.yaw !== START.yaw || view.tilt !== START.tilt

  return (
    <div className="iso" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}>
      <svg viewBox={`${left} ${top} ${w} ${h}`} width={size.w} height={size.h} aria-hidden="true">
        {plan.zones.filter((z) => z.ids.some(shown)).map((z) => {
          return (
            <g key={z.key} className="iso-zone">
              <Slab cam={cam} x0={z.x0} x1={z.x1} y0={z.y0} y1={z.y1} z={0} h={FLOOR} className="iso-floor" />
            </g>
          )
        })}
        {paths.map((p) => <path key={p.id} d={p.d} className="iso-link" />)}
      </svg>
      <FlowDots read={() => track} />
      <svg viewBox={`${left} ${top} ${w} ${h}`} width={size.w} height={size.h} role="group" aria-label="Schéma en 3D">
        {plan.zones.filter((z) => z.ids.some(shown)).map((z) => {
          const back = [cam.at(z.x0, z.y0, FLOOR), cam.at(z.x1, z.y0, FLOOR), cam.at(z.x1, z.y1, FLOOR), cam.at(z.x0, z.y1, FLOOR)].reduce((a, b) => (b.Y < a.Y ? b : a))
          const first = items.find((i) => i.id === z.ids[0])!
          const name = first.provider
          const wide = name.length * 8.5 + 28
          return (
            <g key={z.key} className="iso-zone">
              <rect className="iso-plate" x={back.X - wide / 2 - 6} y={back.Y - 38} width={wide + 12} height={28} rx="8" />
              <ServiceIcon provider={first.provider} kind={first.kind} size={20} x={back.X - wide / 2} y={back.Y - 34} />
              <text x={back.X - wide / 2 + 28} y={back.Y - 18.5}>{cut(name)}</text>
            </g>
          )
        })}
        {sorted.map(({ i, p }) => <Block key={i.id} item={i} cam={cam} x={p.x} y={p.y} z={inZone(i.id) ? FLOOR : 0} active={i.id === selected} onSelect={() => onSelect(i.id === selected ? null : i.id)} />)}
      </svg>
      {items.length > 0 && (
        <div className="iso-tools">
          <button onClick={() => turn(45)} aria-label="Tourner vers la gauche"><RotateCcw size={18} aria-hidden="true" /></button>
          <button onClick={() => turn(-45)} aria-label="Tourner vers la droite"><RotateCw size={18} aria-hidden="true" /></button>
          {moved ? <button onClick={() => setView({ ...START, zoom: 1, dx: 0, dy: 0 })}>Recentrer</button> : <span className="hint">Glisse pour tourner autour</span>}
        </div>
      )}
    </div>
  )
}
