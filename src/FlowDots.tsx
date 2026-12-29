import { useEffect, useRef } from 'react'
import { onTheme } from './theme'

export interface Track { x: number; y: number; scale: number; routes: number[][] }
const STEP = 13, SPEED = 32
/** Suite de 0 et de 1 sans motif visible, toujours la même pour un rang donné. */
const bit = (i: number) => (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1 > 0.5 ? '1' : '0')

/**
 * Des tubes clairs où circulent des 0 et des 1. Un seul calque est redessiné à chaque image : animer le SVG
 * obligeait le navigateur à repeindre tout le schéma. `read` donne les tracés du moment, en x, y, x, y…
 */
export default function FlowDots({ read }: { read(): Track }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef(read)
  latest.current = read
  useEffect(() => {
    const el = canvas.current!, ctx = el.getContext('2d')
    if (!ctx) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let color = '', shine = '', tube: [number, string][] = []
    const paint = () => {
      const css = getComputedStyle(el), read = (name: string) => css.getPropertyValue(name).trim()
      color = css.color; shine = read('--tube-shine')
      // Du contour vers l'intérieur : largeur, couleur.
      tube = [[21, read('--tube-line')], [18.5, read('--tube')]]
    }
    paint()
    const unwatch = onTheme(paint)
    const trace = (routes: number[][], lift = 0) => {
      ctx.beginPath()
      for (const r of routes) for (let i = 0; i < r.length; i += 2) { if (i) ctx.lineTo(r[i], r[i + 1] + lift); else ctx.moveTo(r[i], r[i + 1] + lift) }
    }
    let w = 0, h = 0, frame = 0, before = 0, shift = 0
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const watch = new ResizeObserver(() => { w = el.clientWidth; h = el.clientHeight; el.width = w * dpr; el.height = h * dpr })
    watch.observe(el)
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (!calm) shift += (Math.min((now - before) / 1000, 0.1) * SPEED) / STEP
      before = now
      const { x, y, scale, routes } = latest.current()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, el.width, el.height)
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, x * dpr, y * dpr)
      ctx.lineCap = ctx.lineJoin = 'round'
      // Tous les contours d'abord : des tubes qui partent du même service forment un seul conduit.
      trace(routes)
      for (const [width, style] of tube) { ctx.lineWidth = width; ctx.strokeStyle = style; ctx.stroke() }
      trace(routes, -5.5); ctx.lineWidth = 2; ctx.strokeStyle = shine; ctx.stroke()

      ctx.font = "600 12px ui-monospace, 'SF Mono', Menlo, Consolas, monospace"
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color
      const moved = Math.floor(shift), rest = (shift - moved) * STEP, drawn: number[] = []
      for (const r of routes) {
        let done = 0, k = 0
        for (let i = 2; i < r.length; i += 2) {
          const dx = r[i] - r[i - 2], dy = r[i + 1] - r[i - 1], len = Math.hypot(dx, dy)
          for (let at = k * STEP + rest; at <= done + len; at = ++k * STEP + rest) {
            const px = r[i - 2] + (dx * (at - done)) / (len || 1), py = r[i - 1] + (dy * (at - done)) / (len || 1)
            // Là où des tubes se rejoignent ou se croisent, un seul chiffre à la fois, sinon ils se superposent.
            let free = true
            for (let d = 0; d < drawn.length && free; d += 2) free = Math.abs(drawn[d] - px) > 8 || Math.abs(drawn[d + 1] - py) > 10
            // Debout : un chiffre couché le long du tube se lit mal.
            if (free) { drawn.push(px, py); ctx.fillText(bit(k - moved), px, py + 0.5) }
          }
          done += len
        }
      }
    }
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); watch.disconnect(); unwatch() }
  }, [])
  return <canvas ref={canvas} className="flow-dots" aria-hidden="true" />
}
