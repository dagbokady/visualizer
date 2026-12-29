export const KINDS = ['Site web', 'API', 'Serveur', 'Base de données', 'Domaine', 'Stockage', 'E-mail', 'Authentification', 'Paiement', 'IA', 'Autre'] as const
export const CURRENCIES = ['XOF', 'EUR', 'USD'] as const
export const CYCLES = { monthly: 'par mois', yearly: 'par an', free: 'gratuit' } as const

export type Kind = (typeof KINDS)[number]
export type Currency = (typeof CURRENCIES)[number]
export type Cycle = keyof typeof CYCLES

export interface Service {
  id: string
  name: string
  kind: Kind
  provider: string
  url: string
  /** null = prix pas encore renseigné, à ne pas confondre avec gratuit */
  price: number | null
  currency: Currency
  cycle: Cycle
  /** Prochaine échéance, AAAA-MM-JJ, ou '' */
  renewsOn: string
  /** Jour choisi à l'origine : évite qu'un 31 devienne un 28 pour toujours */
  anchorDay: number | null
  /** Identifiant chez l'hébergeur, quand le bloc est relié à une connexion. */
  ref?: string
  /** Nom de l'offre donné par l'hébergeur. */
  plan?: string
  /** Prix public posé automatiquement, à la place d'un prix saisi. Il suit l'offre lue chez l'hébergeur. */
  estimated?: boolean
  /** Même abonnement pour plusieurs projets : les blocs qui portent la même valeur ne comptent qu'une fois. */
  shared?: string
  /** Fin d'une offre gratuite, AAAA-MM-JJ */
  expiresOn?: string
  x: number
  y: number
}
export interface Link { id: string; from: string; to: string }
export interface Project { id: string; name: string; url: string; /** proprietaire/depot */ repo?: string; services: Service[]; links: Link[] }

export type Totals = Partial<Record<Currency, number>>

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000)
}

export function nextRenewal(date: string, cycle: Cycle, anchorDay: number | null): string {
  if (!date || cycle === 'free') return date
  const [y, m, d] = date.split('-').map(Number)
  const months = m - 1 + (cycle === 'yearly' ? 12 : 1)
  const year = y + Math.floor(months / 12)
  const month = months % 12
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return `${year}-${pad(month + 1)}-${pad(Math.min(anchorDay ?? d, last))}`
}

/** Un abonnement partagé entre des projets n'est payé qu'une fois : on garde le bloc le mieux renseigné. */
export function payable(services: Service[]): Service[] {
  const best = new Map<string, Service>()
  for (const s of services) if (s.shared) { const b = best.get(s.shared); if (!b || (b.price === null && b.cycle !== 'free')) best.set(s.shared, s) }
  return services.filter((s) => !s.shared || best.get(s.shared) === s)
}

const BILL = ['price', 'currency', 'cycle', 'renewsOn', 'anchorDay', 'expiresOn', 'plan', 'estimated'] as const
const bill = (s: Service) => Object.fromEntries(BILL.map((k) => [k, s[k]])) as Pick<Service, (typeof BILL)[number]>
const known = (s: Service) => s.price !== null || s.cycle === 'free'

/** Après une modification, recopie le prix d'un abonnement partagé dans les autres projets. */
export function spreadShared(before: Project[], after: Project[]): Project[] {
  const old = new Map(before.flatMap((p) => p.services).map((s) => [s.id, s]))
  const all = after.flatMap((p) => p.services)
  const source = new Map<string, Service>()
  for (const s of all) {
    if (!s.shared) continue
    const o = old.get(s.id), changed = !o || BILL.some((k) => o[k] !== s[k]), joined = o?.shared !== s.shared
    // Un bloc qui rejoint un abonnement prend son prix au lieu d'effacer celui des autres.
    if (joined ? known(s) && !all.some((x) => x !== s && x.shared === s.shared && known(x)) : changed) source.set(s.shared, s)
  }
  for (const s of all) if (s.shared && !source.has(s.shared) && known(s)) source.set(s.shared, s)
  if (!source.size) return after
  return after.map((p) => ({ ...p, services: p.services.map((s) => { const from = s.shared ? source.get(s.shared) : undefined; return from && from !== s ? { ...s, ...bill(from) } : s }) }))
}

/** Totaux par devise : aucune conversion, donc aucun taux inventé. */
export function monthlyTotals(services: Service[]): Totals {
  const t: Totals = {}
  for (const s of payable(services)) {
    if (s.cycle === 'free' || !s.price) continue
    t[s.currency] = (t[s.currency] ?? 0) + (s.cycle === 'yearly' ? s.price / 12 : s.price)
  }
  return t
}

/** La date qui compte : renouvellement si c'est payant, fin de l'offre si c'est gratuit. */
export const dueDate = (s: Service) => (s.cycle === 'free' ? s.expiresOn ?? '' : s.renewsOn)

export const missingPrice = (services: Service[]) =>
  payable(services).filter((s) => s.cycle !== 'free' && s.price === null).length

export function money(n: number, c: Currency): string {
  const digits = c === 'XOF' || Number.isInteger(n) ? 0 : 2
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)
}

export function formatTotals(t: Totals, factor = 1): string {
  const parts = CURRENCIES.filter((c) => t[c]).map((c) => money(t[c]! * factor, c))
  return parts.length ? parts.join(' + ') : '0'
}

/** « 0 » voudrait dire gratuit : tant qu'aucun prix n'est saisi, on le dit. */
export function monthlyLabel(services: Service[]): string {
  const t = monthlyTotals(services)
  if (!Object.keys(t).length && missingPrice(services)) return 'Prix à renseigner'
  return `${formatTotals(t)} par mois`
}

export const formatDate = (d: string) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d))

export function dueLabel(days: number): string {
  if (days < -1) return `en retard de ${-days} jours`
  if (days === -1) return 'en retard d’un jour'
  if (days === 0) return 'aujourd’hui'
  if (days === 1) return 'demain'
  return `dans ${days} jours`
}

/** N'accepte que http(s), pour ne jamais ouvrir un lien javascript: venu d'un import. */
export function safeUrl(raw: string): string | null {
  const v = raw.trim()
  if (!v) return null
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(v) && !/^[^/]+:\d/.test(v) ? v : `https://${v}`)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null
  } catch { return null }
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const date = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) && !Number.isNaN(Date.parse(str(v))) ? str(v) : '')
const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])
const pick = <T extends string>(v: unknown, all: readonly T[], d: T) => (all.includes(v as T) ? (v as T) : d)

/** D'anciennes versions ajoutaient les outils de développement au schéma : rien n'y est déployé, on les retire. */
const wasTool = (s: any) => s.kind === 'Code' || (s.kind === 'IA' && ['claude', 'cursor', 'copilot'].includes(s.shared) && ['Claude', 'Cursor', 'Copilot'].includes(s.name) && s.price == null)

/** Relit des données enregistrées ou importées ; renvoie null si ce n'est pas notre format. */
export function parseProjects(text: string): Project[] | null {
  let data: any
  try { data = JSON.parse(text) } catch { return null }
  if (!data || !Array.isArray(data.projects)) return null
  return list(data.projects).map((p) => {
    const services: Service[] = list(p.services).filter((s) => !wasTool(s)).map((s) => {
      const price = num(s.price)
      const day = num(s.anchorDay)
      return {
        id: str(s.id) || crypto.randomUUID(), name: str(s.name), kind: pick(s.kind, KINDS, 'Autre'),
        provider: str(s.provider), url: str(s.url), price: price !== null && price >= 0 ? price : null,
        currency: pick(s.currency, CURRENCIES, 'XOF'),
        cycle: pick(s.cycle, Object.keys(CYCLES) as Cycle[], 'monthly'),
        renewsOn: date(s.renewsOn),
        ref: str(s.ref) || undefined, plan: str(s.plan) || undefined, estimated: s.estimated === true || undefined, shared: str(s.shared) || undefined, expiresOn: date(s.expiresOn) || undefined,
        anchorDay: day !== null && day >= 1 && day <= 31 ? day : null,
        x: num(s.x) ?? 0, y: num(s.y) ?? 0,
      }
    })
    const ids = new Set(services.map((s) => s.id))
    return {
      id: str(p.id) || crypto.randomUUID(), name: str(p.name) || 'Sans nom', url: str(p.url), repo: str(p.repo) || undefined, services,
      links: list(p.links).filter((l) => ids.has(l.from) && ids.has(l.to))
        .map((l) => ({ id: str(l.id) || crypto.randomUUID(), from: l.from, to: l.to })),
    }
  })
}
