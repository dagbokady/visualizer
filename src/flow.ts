export interface FlowLink { id: string; from: string; to: string }

/**
 * Liens traversés quand on clique sur un bloc : ce qui arrive jusqu'à lui, puis ce qui en repart.
 * La valeur est l'étape à laquelle le flux passe dans le lien, à partir de 0.
 */
export function flowThrough(id: string, links: FlowLink[]): Map<string, number> {
  const walk = (next: (l: FlowLink, at: string) => string | null) => {
    const found = new Map<string, number>(), seen = new Set([id])
    let front = [id]
    for (let step = 0; front.length; step++) {
      const after: string[] = []
      for (const at of front) for (const l of links) {
        const to = next(l, at)
        if (to === null || found.has(l.id)) continue
        found.set(l.id, step)
        if (!seen.has(to)) { seen.add(to); after.push(to) }
      }
      front = after
    }
    return found
  }
  const up = walk((l, at) => (l.to === at ? l.from : null))
  const down = walk((l, at) => (l.from === at ? l.to : null))
  const upSteps = up.size ? Math.max(...up.values()) + 1 : 0
  const order = new Map<string, number>()
  for (const [l, s] of up) order.set(l, upSteps - 1 - s)
  for (const [l, s] of down) if (!order.has(l)) order.set(l, upSteps + s)
  return order
}

export function touched(id: string, links: FlowLink[], order: Map<string, number>): Set<string> {
  const ids = new Set([id])
  for (const l of links) if (order.has(l.id)) { ids.add(l.from); ids.add(l.to) }
  return ids
}
