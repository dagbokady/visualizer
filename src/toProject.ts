import type { Detection } from './detect'
import { tidy } from './layout'
import type { Project, Service } from './model'

const norm = (s: string) => s.trim().toLowerCase()
const slug = (s: string) => norm(s).replace(/[^a-z0-9]+/g, '')

/** Le projet déjà créé pour ce dépôt, s'il existe. */
export const projectFor = (projects: Project[], name: string, repo: string) =>
  projects.find((p) => p.repo && norm(p.repo) === norm(repo)) ?? projects.find((p) => !p.repo && slug(p.name) === slug(name))

/** Crée un projet avec les éléments retenus, ou ajoute à un projet existant ceux qui lui manquent. */
export function toProject(name: string, d: Detection, keep: Set<string>, repo?: string, existing?: Project): Project {
  const kept = d.findings.filter((f) => keep.has(f.key))
  const ids = new Map<string, string>(), used = new Set<string>(), added: Service[] = []
  const free = (test: (s: Service) => boolean) => existing?.services.find((s) => !used.has(s.id) && test(s))
  for (const f of kept) {
    const same = free((s) => s.kind === f.kind && norm(s.name) === norm(f.name) && (!f.provider || !s.provider || norm(s.provider) === norm(f.provider)))
      ?? free((s) => s.kind === f.kind && norm(s.provider) === norm(f.provider) && !f.key.startsWith('part:'))
      // Les anciens imports rangeaient l'IA sous « Autre ».
      ?? free((s) => f.kind === 'IA' && s.kind === 'Autre' && norm(s.provider) === norm(f.provider))
    const id = same?.id ?? crypto.randomUUID()
    ids.set(f.key, id); used.add(id)
    if (!same) added.push({
      id, name: f.name, kind: f.kind, provider: f.provider, url: '', price: null, currency: 'USD',
      cycle: f.free ? 'free' : f.kind === 'Domaine' ? 'yearly' : 'monthly', renewsOn: '', anchorDay: null, x: 0, y: 0,
    })
  }
  const old = existing?.links ?? []
  const links = [...old, ...d.links.filter((l) => ids.has(l.from) && ids.has(l.to)).map((l) => ({ id: crypto.randomUUID() as string, from: ids.get(l.from)!, to: ids.get(l.to)! }))
    .filter((l) => l.from !== l.to && !old.some((o) => o.from === l.from && o.to === l.to))]
  return { id: existing?.id ?? crypto.randomUUID(), name: existing?.name ?? name, url: existing?.url || d.url, repo, services: tidy([...(existing?.services ?? []), ...added], links), links }
}
