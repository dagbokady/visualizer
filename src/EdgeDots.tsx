import { useReactFlow } from '@xyflow/react'
import { useRef } from 'react'
import FlowDots from './FlowDots'

/** Les points de la vue 2D : on suit les courbes déjà tracées par React Flow. */
export default function EdgeDots() {
  const flow = useReactFlow(), box = useRef<HTMLDivElement>(null)
  const known = useRef(new Map<string, number[]>())
  const read = () => {
    const { x, y, zoom: scale } = flow.getViewport()
    const next = new Map<string, number[]>()
    for (const path of box.current?.closest('.react-flow')?.querySelectorAll<SVGPathElement>('.react-flow__edge-path') ?? []) {
      const d = path.getAttribute('d') ?? ''
      let r = known.current.get(d)
      if (!r) { r = []; const total = path.getTotalLength(); for (let i = 0; i <= 24; i++) { const p = path.getPointAtLength((total * i) / 24); r.push(p.x, p.y) } }
      next.set(d, r)
    }
    known.current = next
    return { x, y, scale, routes: [...next.values()] }
  }
  return <div ref={box} className="edge-dots"><FlowDots read={read} /></div>
}
