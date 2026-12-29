import { RotateCcw, RotateCw } from 'lucide-react'
import { memo, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import FlowDots from './FlowDots'
import { flowThrough, touched, type FlowLink } from './flow'
import { around, layout, splitBases } from './layout'
import type { Kind } from './model'
import ServiceIcon from './ServiceIcon'
import { Shape3D, shapeHeight } from './Shape'

export interface IsoItem { id: string; title: string; subtitle: string; meta: string; alert?: boolean; provider: string; kind: Kind | 'Projet'; lane?: string }

const HALF = 52, HEIGHT = 8, LIFT = 16, FLOOR = 10, PLINTH = 14
const SIZE = { cellX: 200, cellY: 200, gapX: 90, gapY: 40, pad: 14, solo: true }
/** Hauteur gardée libre en bas pour les boutons. */
const TOOLS = 64
const START = { yaw: 45, tilt: 0.577 }
const cut = (s: string, n = 24) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/** Arrondit les coudes d'un lien, au sol. */
function soften(route: { x: number; y: number }[], radius = 26) {
  return route.flatMap((q, i) => {
    const a = route[i - 1], b = route[i + 1]
    if (!a || !b) return [q]
    const la = Math.hypot(a.x - q.x, a.y - q.y), lb = Math.hypot(b.x - q.x, b.y - q.y), r = Math.min(radius, la / 2, lb / 2)
    if (r < 1) return [q]
    const s = { x: q.x + ((a.x - q.x) * r) / la, y: q.y + ((a.y - q.y) * r) / la }, e = { x: q.x + ((b.x - q.x) * r) / lb, y: q.y + ((b.y - q.y) * r) / lb }
    return [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => ({ x: (1 - t) ** 2 * s.x + 2 * t * (1 - t) * q.x + t * t * e.x, y: (1 - t) ** 2 * s.y + 2 * t * (1 - t) * q.y + t * t * e.y }))
  })
}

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
        const fill = blue ? `hsl(227 100% ${48 + light * 14}%)` : `hsl(218 20% calc(var(--slab) + ${light * 8}%))`
        return <polygon key={i} className="iso-side" fill={fill} stroke={fill} points={pts([cam.at(a[0], a[1], z + h), cam.at(b[0], b[1], z + h), cam.at(b[0], b[1], z), cam.at(a[0], a[1], z)])} />
      })}
      <polygon className={className} points={pts(c.map(([x, y]) => cam.at(x, y, z + h)))} />
    </>
  )
}

interface BlockProps { item: IsoItem; cam: Camera; x: number; y: number; z: number; active: boolean; onSelect(): void }
function Block({ item, cam, x, y, z, active, onSelect }: BlockProps) {
  const c = cam.at(x, y, z + HEIGHT + shapeHeight(item.kind))
  return (
    <g className={`iso-block${active ? ' active' : ''}`} role="button" tabIndex={0} aria-pressed={active} aria-label={[item.title, item.subtitle, item.provider, item.meta].filter(Boolean).join(', ')}
      onClick={onSelect} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect() } }}>
      <polygon className="iso-shadow" points={pts([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => cam.at(x + a * HALF * 1.12, y + b * HALF * 1.12, z)))} />
      <g className="iso-body" style={{ transform: active ? `translateY(-${LIFT}px)` : undefined }}>
        <Slab cam={cam} x0={x - HALF} x1={x + HALF} y0={y - HALF} y1={y + HALF} z={z} h={HEIGHT} className="iso-top" blue={active} />
        <Shape3D cam={cam} kind={item.kind} x={x} y={y} z={z + HEIGHT} />
        {/* Debout, pas couché sur la face : un logo déformé ne se reconnaît plus. */}
        {item.provider && <><circle className="iso-badge" cx={c.X} cy={c.Y - 20} r="21" /><ServiceIcon provider={item.provider} kind={item.kind} size={26} x={c.X - 13} y={c.Y - 33} /></>}
      </g>
    </g>
  )
}

/** Dessiné après tous les blocs : un voisin ne cache jamais un nom. */
function Label({ item, cam, x, y, z, tight, onSelect }: Omit<BlockProps, 'active'> & { /** Un bloc juste dessous : il ne reste de la place que pour le nom. */ tight: boolean }) {
  const foot = Math.max(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => cam.at(x + a * HALF, y + b * HALF, z).Y))
  return (
    <g className="iso-label" aria-hidden="true" textAnchor="middle" transform={`translate(${cam.at(x, y).X} ${foot + (tight ? 17 : 24)})`} onClick={onSelect}>
      <text className="iso-title">{cut(item.title, 22)}</text>
      {!tight && item.subtitle && <text y={18}>{cut(item.subtitle, 28)}</text>}
      {!tight && <text y={item.subtitle ? 35 : 18} className={item.alert ? 'late' : ''}>{cut(item.meta, 40)}</text>}
    </g>
  )
}

export default memo(IsoScene)
function IsoScene({ items: all, links: allLinks, selected, onSelect, embedded = false }: { items: IsoItem[]; links: FlowLink[]; selected: string | null; onSelect(id: string | null): void; /** Posé dans une page : la molette et le glissement vertical font défiler la page. */ embedded?: boolean }) {
  const { bases, rest: items } = useMemo(() => splitBases(all), [all])
  const links = useMemo(() => { const under = new Set(bases.flatMap((b) => b.ids)); return under.size ? allLinks.filter((l) => !under.has(l.from) && !under.has(l.to)) : allLinks }, [allLinks, bases])
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean; at: number; speed: number } | null>(null)
  const [size, setSize] = useState({ w: 1, h: 1 })
  const [view, setView] = useState({ ...START, zoom: 1, dx: 0, dy: 0 })

  // Molette et souris envoient plus d'événements que l'écran n'a d'images : on les regroupe.
  const waiting = useRef<((v: typeof view) => typeof view)[]>([]), frame_ = useRef(0)
  const soon = (fn: (v: typeof view) => typeof view) => {
    waiting.current.push(fn)
    if (!frame_.current) frame_.current = requestAnimationFrame(() => { const all = waiting.current; waiting.current = []; frame_.current = 0; setView((v) => all.reduce((a, f) => f(a), v)) })
  }
  // Rotation : elle accélère puis ralentit vers son but (boutons), ou continue sur son élan (souris, doigt).
  const spin = useRef({ frame: 0, speed: 0, goal: null as number | null, yaw: START.yaw })
  if (!spin.current.frame) spin.current.yaw = view.yaw
  const still = () => { cancelAnimationFrame(spin.current.frame); Object.assign(spin.current, { frame: 0, speed: 0, goal: null }) }
  const run = () => {
    const s = spin.current
    if (s.frame) return
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(Math.max(now - last, 0) / 1000, 0.032)
      last = now
      if (s.goal === null) s.speed *= Math.exp(-dt * 3.5)
      else s.speed += ((s.goal - s.yaw) * 70 - s.speed * 16.7) * dt
      s.yaw += s.speed * dt
      const done = Math.abs(s.speed) < 2 && (s.goal === null || Math.abs(s.goal - s.yaw) < 0.1)
      const yaw = done ? s.goal ?? s.yaw : s.yaw
      if (done) still(); else s.frame = requestAnimationFrame(step)
      setView((v) => ({ ...v, yaw }))
    }
    s.frame = requestAnimationFrame(step)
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
    if (!embedded) el.addEventListener('wheel', wheel, { passive: false })
    return () => { still(); cancelAnimationFrame(frame_.current); frame_.current = 0; watch.disconnect(); el.removeEventListener('wheel', wheel) }
  }, [])

  const plan = useMemo(() => layout(items.map((i) => ({ id: i.id, group: i.provider, lane: i.lane })), links, SIZE), [items, links])
  const ground = useMemo(() => {
    const p = [...plan.at.values()]
    return p.length ? { x: (Math.min(...p.map((q) => q.x)) + Math.max(...p.map((q) => q.x))) / 2, y: (Math.min(...p.map((q) => q.y)) + Math.max(...p.map((q) => q.y))) / 2 } : { x: 0, y: 0 }
  }, [plan])
  const cam = camera(view.yaw, view.tilt, ground.x, ground.y)

  // Les grands socles, l'un sous l'autre, un peu plus larges à chaque fois.
  const edge = items.length ? around(plan) : null
  const plinths = edge ? bases.map((b, i) => { const pad = 60 + i * 60; return { ...b, z: -PLINTH * (i + 1), x0: edge.x0 - pad, y0: edge.y0 - pad, x1: edge.x1 + pad, y1: edge.y1 + pad } }) : []
  const rim = (b: (typeof plinths)[number]) => [cam.at(b.x0, b.y0, b.z), cam.at(b.x1, b.y0, b.z), cam.at(b.x1, b.y1, b.z), cam.at(b.x0, b.y1, b.z)]

  // Le cadre suit la rotation : tout reste visible, quel que soit l'angle.
  const spots = [...plan.at.values()].map((p) => cam.at(p.x, p.y))
  const corners = plan.zones.flatMap((z) => [cam.at(z.x0, z.y0), cam.at(z.x1, z.y0), cam.at(z.x1, z.y1), cam.at(z.x0, z.y1)])
  const xs = [...spots.flatMap((p) => [p.X - 165, p.X + 165]), ...corners.flatMap((p) => [p.X - 70, p.X + 70]), ...plinths.flatMap((b) => rim(b).flatMap((p) => [p.X - 24, p.X + 24]))], ys = [...spots.flatMap((p) => [p.Y - 105, p.Y + 145]), ...corners.flatMap((p) => [p.Y - 45, p.Y + 20]), ...plinths.flatMap((b) => rim(b).flatMap((p) => [p.Y - 40 - b.ids.length * 20, p.Y + 24]))]
  const frame = xs.length ? { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } : { x0: 0, x1: 1, y0: 0, y1: 1 }
  const scale = Math.min(size.w / (frame.x1 - frame.x0), Math.max(size.h - TOOLS, 1) / (frame.y1 - frame.y0), 1.5) * view.zoom
  const w = size.w / scale, h = size.h / scale
  const left = (frame.x0 + frame.x1) / 2 - w / 2 - view.dx, top = (frame.y0 + frame.y1) / 2 - h / 2 + TOOLS / 2 / scale - view.dy

  // Sans choix, tout communique. Avec un choix, il ne reste que ce qui passe par ce bloc.
  // Un domaine choisi montre tout son projet.
  const base = all.find((i) => i.id === selected && bases.some((b) => b.ids.includes(i.id)))
  const own = useMemo(() => (base ? new Set(items.filter((i) => i.lane === base.lane).map((i) => i.id)) : null), [base, items])
  const order = useMemo(() => (selected && !own ? flowThrough(selected, links) : new Map(links.filter((l) => !own?.size || own.has(l.from)).map((l) => [l.id, 0]))), [selected, links, own])
  const lit = useMemo(() => (own ? (own.size ? own : null) : selected ? touched(selected, links, order) : null), [selected, links, order, own])
  const lanesShown = lit && new Set(items.filter((i) => lit.has(i.id)).map((i) => i.lane))
  const held = plinths.map((b) => ({ ...b, domains: b.ids.map((id) => all.find((i) => i.id === id)!).filter((i) => !lanesShown || lanesShown.has(i.lane)) })).filter((b) => b.domains.length)
  const shown = (id: string) => !lit || lit.has(id)
  const sorted = items.filter((i) => shown(i.id)).map((i) => ({ i, p: plan.at.get(i.id)! })).sort((a, b) => cam.turn(a.p.x, a.p.y).ry - cam.turn(b.p.x, b.p.y).ry)
  const under = (p: { x: number; y: number }) => { const a = cam.at(p.x, p.y); return sorted.some((o) => { const b = cam.at(o.p.x, o.p.y); return Math.abs(b.X - a.X) < 110 && b.Y - a.Y > 1 && b.Y - a.Y < 190 }) }
  const inZone = (id: string) => plan.zones.includes(plan.zoneOf.get(id)!)

  /** Milieu du couloir entre deux zones, juste avant l'arrivée : le lien n'y traverse aucune case. */
  const corridor = (l: FlowLink) => {
    const from = plan.zoneOf.get(l.from)!, to = plan.zoneOf.get(l.to)!
    return from === to || to.x0 < from.x1 ? null : to.x0 - SIZE.gapX / 2
  }
  // Chaque départ a sa propre voie dans le couloir, dans l'ordre qui évite les croisements.
  const lanes = useMemo(() => {
    const groups = new Map<string, Map<string, number>>()
    for (const l of links) {
      const a = plan.at.get(l.from), b = plan.at.get(l.to)
      if (!a || !b || Math.abs(a.y - b.y) < 1) continue
      const c = corridor(l)
      if (c === null) continue
      const k = String(Math.round(c)), g = groups.get(k) ?? new Map<string, number>()
      g.set(l.from, (g.get(l.from) ?? 0) + (b.y > a.y ? -a.y : a.y)); groups.set(k, g)
    }
    const out = new Map<string, number>()
    for (const [k, g] of groups) [...g].sort((p, q) => p[1] - q[1]).forEach(([id], i, all) => out.set(`${k}:${id}`, (i - (all.length - 1) / 2) * Math.min(18, 50 / all.length)))
    return out
  }, [links, plan])

  const paths = links.flatMap((l) => {
    const a = plan.at.get(l.from), b = plan.at.get(l.to)
    if (!a || !b) return []
    const mid = corridor(l), bend = mid === null ? (a.x + b.x) / 2 : mid + (lanes.get(`${Math.round(mid)}:${l.from}`) ?? 0)
    // Un bloc posé entre les deux cacherait le lien : il passe alors derrière lui.
    const hidden = Math.abs(a.y - b.y) < 1 && [...plan.at].some(([id, p]) => shown(id) && Math.abs(p.y - a.y) < 1 && p.x > Math.min(a.x, b.x) + 1 && p.x < Math.max(a.x, b.x) - 1)
    const side = Math.sign(b.x - a.x) * (HALF + 24), back = a.y - HALF - 28
    const route = hidden ? [a, { x: a.x + side, y: a.y }, { x: a.x + side, y: back }, { x: b.x - side, y: back }, { x: b.x - side, y: b.y }, b] : Math.abs(a.x - b.x) < 1 || Math.abs(a.y - b.y) < 1 ? [a, b] : [a, { x: bend, y: a.y }, { x: bend, y: b.y }, b]
    if (!order.has(l.id)) return []
    const line = soften(route).map((q) => cam.at(q.x, q.y, FLOOR))
    return [{ id: l.id, d: `M${line.map((q) => `${q.X.toFixed(1)} ${q.Y.toFixed(1)}`).join('L')}`, line: line.flatMap((q) => [q.X, q.Y]) }]
  })

  const track = { x: -left * scale, y: -top * scale, scale, routes: paths.map((p) => p.line) }

  const down = (e: PointerEvent) => { if (!(e.target as Element).closest('button')) { still(); drag.current = { x: e.clientX, y: e.clientY, moved: false, at: e.timeStamp, speed: 0 } } }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    if (!d.moved) { d.moved = true; box.current?.setPointerCapture(e.pointerId) }
    const dt = Math.max(e.timeStamp - d.at, 1) / 1000
    d.speed = e.shiftKey ? 0 : d.speed * 0.6 + ((-dx * 0.4) / dt) * 0.4
    d.x = e.clientX; d.y = e.clientY; d.at = e.timeStamp
    if (e.shiftKey) soon((v) => ({ ...v, dx: v.dx + dx / scale, dy: v.dy + dy / scale }))
    else soon((v) => ({ ...v, yaw: v.yaw - dx * 0.4, tilt: Math.min(0.9, Math.max(0.35, v.tilt + dy * 0.002)) }))
  }
  const up = (e: PointerEvent) => {
    if (drag.current && !drag.current.moved && !(e.target as Element).closest('.iso-block, .iso-label, .iso-domain')) onSelect(null)
    const d = drag.current
    drag.current = null
    // Un geste arrêté avant de relâcher ne doit pas repartir.
    if (d?.moved && e.timeStamp - d.at < 80 && Math.abs(d.speed) > 20 && !calm()) { spin.current.speed = Math.max(-360, Math.min(360, d.speed)); run() }
  }
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const turn = (by: number) => {
    const s = spin.current
    if (calm()) return setView((v) => ({ ...v, yaw: v.yaw + by }))
    s.goal = (s.goal ?? view.yaw) + by
    run()
  }
  const moved = view.zoom !== 1 || view.dx !== 0 || view.dy !== 0 || view.yaw !== START.yaw || view.tilt !== START.tilt

  return (
    <div className={embedded ? 'iso embedded' : 'iso'} ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}>
      <svg viewBox={`${left} ${top} ${w} ${h}`} width={size.w} height={size.h} aria-hidden="true">
        {[...held].reverse().map((b) => <g key={b.key} className="iso-zone"><Slab cam={cam} x0={b.x0} x1={b.x1} y0={b.y0} y1={b.y1} z={b.z - PLINTH} h={PLINTH} className="iso-base" /></g>)}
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
        {held.map((b) => {
          const back = rim(b).reduce((p, q) => (q.Y < p.Y ? q : p)), name = b.provider || 'Domaine', wide = name.length * 8.5 + 28, top = back.Y - 24 - b.domains.length * 20
          return (
            <g key={b.key} className="iso-zone">
              <ServiceIcon provider={b.provider} kind="Domaine" size={20} x={back.X - wide / 2} y={top - 15} />
              <text x={back.X - wide / 2 + 28} y={top}>{cut(name)}</text>
              {b.domains.map((d, i) => (
                <g key={d.id} className={`iso-domain${d.id === selected ? ' active' : ''}`} role="button" tabIndex={0} aria-pressed={d.id === selected} aria-label={[d.title, d.lane && d.subtitle, d.provider, d.meta].filter(Boolean).join(', ')}
                  onClick={() => onSelect(d.id === selected ? null : d.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(d.id === selected ? null : d.id) } }}>
                  <text textAnchor="middle" x={back.X} y={top + 20 * (i + 1)}><tspan className="iso-title">{cut(d.title, 34)}</tspan>{d.lane ? `  ${cut(d.subtitle, 24)}` : ''}  {d.meta}</text>
                </g>
              ))}
            </g>
          )
        })}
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
        {sorted.map(({ i, p }) => <Label key={i.id} item={i} cam={cam} x={p.x} y={p.y} z={inZone(i.id) ? FLOOR : 0} tight={under(p)} onSelect={() => onSelect(i.id === selected ? null : i.id)} />)}
      </svg>
      {all.length > 0 && (
        <div className="iso-tools">
          <button onClick={() => turn(90)} aria-label="Tourner vers la gauche"><RotateCcw size={18} aria-hidden="true" /></button>
          <button onClick={() => turn(-90)} aria-label="Tourner vers la droite"><RotateCw size={18} aria-hidden="true" /></button>
          {moved ? <button onClick={() => { still(); setView({ ...START, zoom: 1, dx: 0, dy: 0 }) }}>Recentrer</button> : <span className="hint">Glisse pour tourner autour</span>}
        </div>
      )}
    </div>
  )
}
