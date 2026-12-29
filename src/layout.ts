import type { FlowLink } from './flow'

export interface LayoutSize { cellX: number; cellY: number; gapX: number; gapY: number; pad: number; /** Dessine aussi la zone d'un hébergeur qui n'a qu'un bloc. */ solo?: boolean }
export interface Zone { key: string; ids: string[]; x0: number; y0: number; x1: number; y1: number }
export interface Layout { at: Map<string, { x: number; y: number }>; zones: Zone[]; zoneOf: Map<string, Zone> }

/** Rang de chaque nœud : le plus long chemin depuis une source. Les liens qui referment une boucle sont ignorés. */
function ranks(ids: string[], links: { from: string; to: string }[]): Map<string, number> {
  const next = new Map<string, string[]>(ids.map((i) => [i, []]))
  for (const l of links) if (l.from !== l.to) next.get(l.from)?.push(l.to)
  const state = new Map<string, 1 | 2>(), order: string[] = [], kept: { from: string; to: string }[] = []
  const visit = (id: string) => {
    state.set(id, 1)
    for (const to of next.get(id)!) {
      if (state.get(to) === 1) continue
      kept.push({ from: id, to })
      if (!state.has(to)) visit(to)
    }
    state.set(id, 2); order.unshift(id)
  }
  const targets = new Set(links.map((l) => l.to))
  for (const id of [...ids.filter((i) => !targets.has(i)), ...ids]) if (!state.has(id)) visit(id)
  const rank = new Map(ids.map((i) => [i, 0]))
  for (const id of order) for (const l of kept) if (l.from === id) rank.set(l.to, Math.max(rank.get(l.to)!, rank.get(id)! + 1))
  return rank
}

/**
 * Place les blocs de gauche à droite dans le sens des liens. Deux services ou plus chez le même
 * hébergeur partagent une zone. Chaque colonne est centrée, pour un schéma équilibré.
 */
export function layout(nodes: { id: string; group: string; /** Dans une zone, les blocs de même valeur restent ensemble. */ lane?: string }[], links: FlowLink[], size: LayoutSize): Layout {
  const count = new Map<string, number>()
  const norm = (g: string) => g.trim().toLowerCase()
  for (const n of nodes) count.set(norm(n.group), (count.get(norm(n.group)) ?? 0) + 1)
  const keyOf = new Map(nodes.map((n) => [n.id, norm(n.group) && (size.solo || count.get(norm(n.group))! > 1) ? norm(n.group) : `#${n.id}`]))
  const members = new Map<string, string[]>()
  for (const n of nodes) members.set(keyOf.get(n.id)!, [...(members.get(keyOf.get(n.id)!) ?? []), n.id])
  const known = links.filter((l) => keyOf.has(l.from) && keyOf.has(l.to))
  const outer = known.map((l) => ({ from: keyOf.get(l.from)!, to: keyOf.get(l.to)! })).filter((l) => l.from !== l.to)

  const keys = [...members.keys()]
  const rank = ranks(keys, outer)
  const joined = new Set(outer.flatMap((l) => [l.from, l.to]))
  const columns: string[][] = []
  for (const k of keys) if (joined.has(k) || !joined.size) (columns[rank.get(k)!] ??= []).push(k)
  // Sans aucun lien, on évite une seule longue file.
  if (!joined.size) { const per = Math.ceil(Math.sqrt(keys.length)); columns.length = 0; keys.forEach((k, i) => (columns[Math.floor(i / per)] ??= []).push(k)) }
  else for (const k of keys) if (!joined.has(k)) columns.reduce((a, b) => (b.length < a.length ? b : a)).push(k)

  const at: Layout['at'] = new Map(), zones: Zone[] = [], zoneOf: Layout['zoneOf'] = new Map()
  const laneOf = new Map(nodes.map((n) => [n.id, n.lane]))
  const zoned = (k: string) => members.get(k)!.length > 1 || (!!size.solo && !k.startsWith('#'))
  /** Les projets l'un sous l'autre, dans une seule colonne : aucun lien ne passe sous le bloc d'à côté. */
  const laned = (k: string) => members.get(k)!.some((id) => laneOf.get(id) !== undefined)
  const lanes = [...new Set(nodes.map((n) => n.lane))]
  const shape = (k: string) => { const n = members.get(k)!.length, cols = n > 3 && !laned(k) ? 2 : 1, p = zoned(k) ? size.pad : 0; return { cols, p, w: cols * size.cellX + p * 2, h: Math.ceil(n / cols) * size.cellY + p * 2 } }
  let x = 0
  for (const column of columns) {
    const pull = (k: string) => { const from = known.filter((l) => keyOf.get(l.to) === k && keyOf.get(l.from) !== k && at.has(l.from)).map((l) => at.get(l.from)!.y); return from.length ? from.reduce((a, b) => a + b, 0) / from.length : 0 }
    const sorted = column.map((k, i) => ({ k, i, y: pull(k) })).sort((a, b) => a.y - b.y || a.i - b.i).map((c) => c.k)
    const width = Math.max(...sorted.map((k) => shape(k).w))
    let y = -(sorted.reduce((s, k) => s + shape(k).h, 0) + size.gapY * (sorted.length - 1)) / 2
    for (const k of sorted) {
      const s = shape(k), x0 = x + (width - s.w) / 2
      const inside = ranks(members.get(k)!, known.filter((l) => keyOf.get(l.from) === k && keyOf.get(l.to) === k))
      const ids = [...members.get(k)!].sort((a, b) => (laned(k) ? lanes.indexOf(laneOf.get(a)) - lanes.indexOf(laneOf.get(b)) : 0) || inside.get(a)! - inside.get(b)!)
      ids.forEach((id, i) => at.set(id, { x: x0 + s.p + ((i % s.cols) + 0.5) * size.cellX, y: y + s.p + (Math.floor(i / s.cols) + 0.5) * size.cellY }))
      const zone = { key: k, ids, x0, y0: y, x1: x0 + s.w, y1: y + s.h }
      for (const id of ids) zoneOf.set(id, zone)
      if (zoned(k)) zones.push(zone)
      y += s.h + size.gapY
    }
    x += width + size.gapX
  }
  return { at, zones, zoneOf }
}

export const FLAT: LayoutSize = { cellX: 260, cellY: 165, gapX: 90, gapY: 45, pad: 16 }
/** Range les blocs de la vue 2D (x et y y désignent le coin haut gauche des cartes). */
export function tidy<T extends { id: string; provider: string; x: number; y: number }>(services: T[], links: FlowLink[]): T[] {
  const { at } = layout(services.map((s) => ({ id: s.id, group: s.provider })), links, FLAT)
  return services.map((s) => ({ ...s, x: Math.round(at.get(s.id)!.x - 115), y: Math.round(at.get(s.id)!.y - 66) }))
}
