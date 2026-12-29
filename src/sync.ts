import { tidy } from './layout'
import type { Currency, Kind, Project, Service } from './model'

/** Une chose qui existe vraiment chez un hébergeur, dans un format commun. */
export interface Resource {
  ref: string
  provider: string
  name: string
  kind: Kind
  repo: string
  rootDir: string
  site: string
  billing: string
  plan: string
  free: boolean | null
  /** Fin d'une offre gratuite, ou échéance d'un domaine. AAAA-MM-JJ ou ''. */
  expiresOn: string
  /** Prix public de l'offre en dollars, hors consommation. */
  price?: number
  yearly?: boolean
  currency?: Currency
  /** Abonnement du compte, commun à plusieurs ressources. */
  shared?: string
  /** Autres projets du même hébergeur qui publient exactement le même code. */
  twins?: string[]
}
export type Target = { id: string } | { create: string }

const norm = (s: string) => s.trim().toLowerCase()
const slug = (s: string) => norm(s).normalize('NFD').replace(/[^a-z0-9]+/g, '')
const last = (p: string) => p.split('/').filter(Boolean).at(-1) ?? ''
const HOSTED = /\.(vercel\.app|netlify\.app|onrender\.com|railway\.app|fly\.dev|pages\.dev|workers\.dev|web\.app|firebaseapp\.com|github\.io|herokuapp\.com|amazonaws\.com|amplifyapp\.com|awsapprunner\.com|elasticbeanstalk\.com|cloudfront\.net|run\.app|appspot\.com|cloudfunctions\.net|azurewebsites\.net|azurestaticapps\.net|azurecontainerapps\.io|cloudapp\.azure\.com|oraclecloud\.com|oraclecloudapps\.com|customer-oci\.com|ondigitalocean\.app)$/
const WEB: Kind[] = ['Site web', 'API', 'Serveur']

export function hostOf(url: string): string {
  try { return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.toLowerCase() } catch { return '' }
}
/** « www.exemple.co.uk » donne « exemple.co.uk ». Suffisant pour interroger un registre. */
export function baseDomain(host: string): string {
  const h = norm(host).replace(/\.$/, '')
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) || /^[\d.]+$/.test(h) || HOSTED.test(h) || h.endsWith('.localhost')) return ''
  const p = h.split('.')
  return p.slice(/^(co|com|org|net|gov|edu|ac|go|gouv)$/.test(p.at(-2)!) && p.at(-1)!.length === 2 ? -3 : -2).join('.')
}
export const domainsIn = (projects: Project[]) => [...new Set(projects.flatMap((p) => [p.url, ...p.services.filter((s) => s.kind === 'Domaine').map((s) => s.name)]).map((u) => baseDomain(hostOf(u))).filter(Boolean))]

/** Le service déjà présent que cette ressource décrit, s'il y en a un. */
export function findService(p: Project, r: Resource): Service | undefined {
  const linked = p.services.find((s) => s.ref === r.ref)
  if (linked) return linked
  let best: Service | undefined, top = 0
  for (const s of p.services) {
    if (s.ref) continue
    if (r.kind === 'Domaine') { if (s.kind === 'Domaine' && baseDomain(hostOf(s.name)) === r.name) return s; continue }
    const same = norm(s.provider) === norm(r.provider), kind = s.kind === r.kind || (WEB.includes(s.kind) && WEB.includes(r.kind))
    if (!kind || !(same || !s.provider.trim())) continue
    const named = [last(r.rootDir), r.name].some((n) => n && slug(n) === slug(s.name))
    const score = (named ? 4 : 0) + (same ? 2 : 0) + (s.kind === r.kind ? 1 : 0)
    if (score > top) { top = score; best = s }
  }
  // Un bloc sans hébergeur ni nom commun ne suffit pas pour un site : on risquerait de se tromper de partie.
  return top >= 2 || (best && !WEB.includes(best.kind)) ? best : undefined
}

export function findProject(projects: Project[], r: Resource): Target {
  const by = (f: (p: Project) => boolean) => projects.find(f)
  const hit = by((p) => p.services.some((s) => s.ref === r.ref))
    ?? (r.repo ? by((p) => norm(p.repo ?? '') === r.repo) ?? by((p) => slug(p.name) === slug(last(r.repo))) : undefined)
    ?? (r.kind === 'Domaine' ? by((p) => domainsIn([p]).includes(r.name)) : undefined)
    ?? by((p) => slug(p.name).length > 3 && slug(r.name).includes(slug(p.name)))
  if (hit) return { id: hit.id }
  if ((r.kind === 'Base de données' || r.kind === 'Stockage') && !r.repo) {
    const waiting = projects.filter((p) => findService(p, r))
    if (waiting.length === 1) return { id: waiting[0].id }
  }
  return { create: r.repo ? last(r.repo) : r.name }
}

/** Vercel permet de brancher deux projets sur le même dossier d'un dépôt : c'est une seule partie, donc un seul bloc. */
export function foldTwins(resources: Resource[], projects: Project[]): Resource[] {
  const groups = new Map<string, Resource[]>()
  for (const r of resources) {
    const k = r.provider === 'Vercel' && r.kind === 'Site web' && r.repo ? `${r.repo}:${r.rootDir}` : r.ref
    groups.set(k, [...(groups.get(k) ?? []), r])
  }
  // On garde celui dont le bloc est déjà relié, puis celui qui est déjà là, puis celui qui a une adresse.
  const score = (r: Resource) => {
    const p = projects.find((p) => p.services.some((s) => s.ref === r.ref)), s = p?.services.find((s) => s.ref === r.ref)
    return (s && p!.links.some((l) => l.from === s.id || l.to === s.id) ? 4 : 0) + (s ? 2 : 0) + (r.site ? 1 : 0)
  }
  return [...groups.values()].map((g) => {
    if (g.length === 1) return g[0]
    const main = g.reduce((a, b) => (score(b) > score(a) ? b : a))
    return { ...main, plan: [main.plan, `${g.length} projets ${main.provider} pour le même code`].filter(Boolean).join(', '), twins: g.filter((r) => r !== main).map((r) => r.ref) }
  })
}

/** Retire les blocs en double et rend leurs liens au bloc gardé. Un bloc au prix saisi à la main reste. */
function absorb(p: Project, r: Resource): Project {
  const main = p.services.find((s) => s.ref === r.ref)
  const gone = new Set(p.services.filter((s) => s.ref && r.twins?.includes(s.ref) && (s.price === null || s.estimated)).map((s) => s.id))
  if (!main || !gone.size) return p
  const seen = new Set<string>(), swap = (id: string) => (gone.has(id) ? main.id : id)
  const links = p.links.map((l) => ({ ...l, from: swap(l.from), to: swap(l.to) })).filter((l) => { const k = `${l.from}>${l.to}`; return l.from !== l.to && !seen.has(k) && !!seen.add(k) })
  return { ...p, services: p.services.filter((s) => !gone.has(s.id)), links }
}

function update(s: Service, r: Resource): Service {
  // Un prix saisi par l'utilisateur n'est jamais remplacé.
  const auto = s.price === null || !!s.estimated
  const next: Service = { ...s, ref: r.ref, provider: r.provider || s.provider, plan: r.plan || undefined, url: s.url || r.billing }
  if (r.kind === 'Domaine') {
    // Le registre fait foi, sauf sur une date saisie à la main avant la première connexion.
    if (r.expiresOn && (!s.renewsOn || s.ref === r.ref)) { next.renewsOn = r.expiresOn; next.anchorDay = Number(r.expiresOn.slice(8)); if (s.price === null) next.cycle = 'yearly' }
    if (auto && r.price !== undefined) Object.assign(next, { price: r.price, currency: r.currency ?? 'USD', cycle: 'yearly', estimated: true })
    return next
  }
  if (r.free === true && auto) Object.assign(next, { cycle: 'free', price: null, estimated: undefined, shared: undefined })
  if (r.free === false && s.cycle === 'free') next.cycle = 'monthly'
  if (auto && r.free !== true) {
    if (r.price !== undefined) Object.assign(next, { price: r.price, currency: r.currency ?? 'USD', cycle: r.yearly ? 'yearly' : 'monthly', estimated: true, shared: r.shared })
    // L'offre a changé et son prix n'est pas connu : l'ancien prix serait faux.
    else if (s.estimated) Object.assign(next, { price: null, estimated: undefined, shared: undefined })
  }
  next.expiresOn = r.expiresOn || (s.ref === r.ref ? undefined : s.expiresOn)
  return next
}

export function applyResource(p: Project, r: Resource): Project {
  const found = findService(p, r)
  const project = { ...p, repo: p.repo || r.repo || undefined, url: p.url || r.site }
  if (found) return absorb({ ...project, services: p.services.map((s) => (s === found ? update(s, r) : s)) }, r)
  const column = r.kind === 'Domaine' ? 0 : r.kind === 'Site web' ? 1 : r.kind === 'API' ? 2 : 3
  const x = column * 310
  const below = p.services.filter((s) => Math.abs(s.x - x) < 230).map((s) => s.y + 180)
  const blank: Service = { id: crypto.randomUUID(), name: r.name, kind: r.kind, provider: '', url: '', price: null, currency: 'USD', cycle: 'monthly', renewsOn: '', anchorDay: null, x, y: below.length ? Math.max(...below) : 0 }
  // Une base trouvée à côté d'une seule API, chez le même hébergeur et pour le même dépôt : c'est elle qui s'en sert.
  const apis = r.kind === 'Base de données' && r.repo ? p.services.filter((s) => s.kind === 'API' && norm(s.provider) === norm(r.provider)) : []
  const links = apis.length === 1 ? [...p.links, { id: crypto.randomUUID(), from: apis[0].id, to: blank.id }] : p.links
  return { ...project, services: [...p.services, update(blank, r)], links }
}

/** La ressource part dans un autre projet : l'ancien bloc reste au schéma, sans les informations qui n'étaient pas les siennes. */
const release = (p: Project, ref: string): Project => (!p.services.some((s) => s.ref === ref) ? p : { ...p, services: p.services.map((s) => (s.ref !== ref ? s
  : { ...s, ref: undefined, plan: undefined, expiresOn: undefined, ...(s.estimated ? { price: null, estimated: undefined, shared: undefined } : {}) })) })

export function applyAll(projects: Project[], choices: { resource: Resource; target: Target }[]): Project[] {
  const out = [...projects], created = new Map<string, number>()
  for (const { resource, target } of choices) {
    let i: number
    if ('id' in target) i = out.findIndex((p) => p.id === target.id)
    else {
      i = created.get(target.create) ?? -1
      if (i < 0) { i = out.push({ id: crypto.randomUUID(), name: target.create, url: '', services: [], links: [] }) - 1; created.set(target.create, i) }
    }
    if (i < 0) continue
    out.forEach((p, j) => { if (j !== i) out[j] = release(p, resource.ref) })
    out[i] = applyResource(out[i], resource)
  }
  for (const i of created.values()) out[i] = { ...out[i], services: tidy(out[i].services, out[i].links) }
  return out
}
