import { useEffect, useRef } from 'react'

export interface Track { x: number; y: number; scale: number; routes: number[][]; /** Nombre de points par lien. Fixe, il évite les sauts quand le tracé change pendant une rotation. */ counts?: number[] }
const SPEED = 70
export const GAP = 110

/**
 * Points qui avancent le long des liens. Un seul petit calque est redessiné à chaque image :
 * animer le SVG obligeait le navigateur à repeindre tout le schéma. `read` donne les tracés du moment, en x, y, x, y…
 */
export default function FlowDots({ read }: { read(): Track }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef(read)
  latest.current = read
  useEffect(() => {
    const el = canvas.current!, ctx = el.getContext('2d')
    if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const color = getComputedStyle(el).color
    const lengths = new WeakMap<number[], number[]>()
    const measure = (r: number[]) => {
      let l = lengths.get(r)
      if (!l) { l = [0]; for (let i = 2; i < r.length; i += 2) l.push(l.at(-1)! + Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1])); lengths.set(r, l) }
      return l
    }
    let w = 0, h = 0, frame = 0, before = 0
    const phases: number[] = []
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const watch = new ResizeObserver(() => { w = el.clientWidth; h = el.clientHeight; el.width = w * dpr; el.height = h * dpr })
    watch.observe(el)
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const dt = Math.min((now - before) / 1000, 0.1)
      before = now
      const { x, y, scale, routes, counts } = latest.current()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, el.width, el.height)
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, x * dpr, y * dpr)
      ctx.fillStyle = color
      ctx.beginPath()
      for (const [j, r] of routes.entries()) {
        const l = measure(r), total = l.at(-1)!
        // Au moins un point par lien, et un nombre entier pour que la boucle soit sans saut.
        const n = counts?.[j] ?? Math.max(1, Math.round(total / GAP)), step = total / n
        // On avance depuis la position précédente : recalculer depuis l'horloge ferait sauter les points.
        const phase = phases[j] = ((phases[j] ?? 0) + (dt * SPEED) / (step || 1)) % 1
        for (let k = 0, i = 1; k < n; k++) {
          const at = (phase + k) * step
          while (i < l.length - 1 && l[i] < at) i++
          const t = (at - l[i - 1]) / (l[i] - l[i - 1] || 1), px = r[i * 2 - 2] + (r[i * 2] - r[i * 2 - 2]) * t, py = r[i * 2 - 1] + (r[i * 2 + 1] - r[i * 2 - 1]) * t
          ctx.moveTo(px + 4.5, py); ctx.arc(px, py, 4.5, 0, 7)
        }
      }
      ctx.fill()
    }
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); watch.disconnect() }
  }, [])
  return <canvas ref={canvas} className="flow-dots" aria-hidden="true" />
}
