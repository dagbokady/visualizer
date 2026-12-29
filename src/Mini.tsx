import { splitBases } from './layout'
import type { Project } from './model'
import ServiceIcon from './ServiceIcon'

const SCALE = 0.36, BOX = 52, W = 320, H = 136, PAD = 16

/** Le schéma du projet en miniature, avec les positions choisies par l'utilisateur. Le domaine reste dans la liste d'hébergeurs. */
export default function Mini({ project }: { project: Project }) {
  const rest = splitBases(project.services).rest
  const shown = rest.length ? rest : project.services
  if (!shown.length) return <div className="mini none">Schéma à construire</div>
  const at = new Map(shown.map((s) => [s.id, { x: s.x * SCALE, y: s.y * SCALE }]))
  const xs = [...at.values()].map((p) => p.x), ys = [...at.values()].map((p) => p.y)
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 + BOX, h = Math.max(...ys) - y0 + BOX
  const vw = Math.max(W, w + PAD * 2), vh = Math.max(H, h + PAD * 2)
  return (
    <svg className="mini" viewBox={`${x0 - (vw - w) / 2} ${y0 - (vh - h) / 2} ${vw} ${vh}`} aria-hidden="true">
      {project.links.map((l) => {
        const a = at.get(l.from), b = at.get(l.to)
        const d = a && b && `M${a.x + BOX / 2} ${a.y + BOX / 2}L${b.x + BOX / 2} ${b.y + BOX / 2}`
        return d && <g key={l.id} className="tube"><path d={d} /><path d={d} /><path d={d} /></g>
      })}
      {shown.map((s) => {
        const p = at.get(s.id)!
        return <g key={s.id}><rect x={p.x} y={p.y} width={BOX} height={BOX} rx="12" /><ServiceIcon provider={s.provider} kind={s.kind} size={26} x={p.x + 13} y={p.y + 13} /></g>
      })}
    </svg>
  )
}
