import type { Kind } from './model'
import { SUPABASE_CREDIT, SUPABASE_MICRO, SUPABASE_PLANS, VERCEL_PRO, renderPrice } from './prices'
import { baseDomain, hostOf, type Resource } from './sync'

export class ProviderError extends Error { constructor(message: string, readonly status = 0) { super(message) } }
const RELAYED = ['Render', 'Supabase', 'Neon', 'Cloudflare', 'Namecheap', 'Contabo']

async function get(name: string, url: string, key: string): Promise<any> {
  let res: Response
  try { res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store', signal: AbortSignal.timeout(20_000) }) } catch { throw new ProviderError(`${name} ne répond pas.`) }
  const relayed = RELAYED.includes(name), json = !!res.headers.get('content-type')?.includes('json')
  if (relayed && !json && (res.ok || res.status === 404)) throw new ProviderError(`Le relais vers ${name} est absent : lance l’application sur ton ordinateur avec « npm run dev ».`)
  if (res.status === 401 || res.status === 403 || (res.status === 400 && name === 'Cloudflare')) throw new ProviderError(`${name} refuse cette clé : elle est fausse, expirée ou sans accès.`, res.status)
  if (res.status === 429) throw new ProviderError(`${name} reçoit trop de demandes. Réessaie dans quelques minutes.`)
  if (!res.ok || !json) {
    throw new ProviderError(`${name} a répondu par une erreur (${res.status}).`, res.status)
  }
  return res.json()
}
const day = (v: unknown) => { const d = new Date(v as string | number); return v && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '' }
const repoOf = (url: unknown) => (typeof url === 'string' ? url.match(/github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i)?.[1].toLowerCase() ?? '' : '')

const times = (price: number | undefined, n: unknown) => (price === undefined ? undefined : price * (typeof n === 'number' && n > 1 ? n : 1))

const RENDER_KINDS: Record<string, Kind> = { static_site: 'Site web', web_service: 'API', private_service: 'API' }

async function renderList(path: string, field: string, key: string): Promise<any[]> {
  const out: any[] = []
  let cursor = ''
  for (let i = 0; i < 20; i++) {
    const page: any[] = await get('Render', `/relais/render/${path}?limit=100${path === 'services' ? '&includePreviews=false' : ''}${cursor && `&cursor=${encodeURIComponent(cursor)}`}`, key)
    out.push(...page.map((x) => x[field]).filter(Boolean))
    cursor = page.at(-1)?.cursor ?? ''
    if (page.length < 100 || !cursor) break
  }
  return out
}

export async function readRender(key: string): Promise<Resource[]> {
  const [services, dbs, caches] = await Promise.all([renderList('services', 'service', key), renderList('postgres', 'postgres', key), renderList('key-value', 'keyValue', key)])
  // Render ne dit pas quel dépôt utilise une base, mais elle partage l'environnement de ses services.
  const first = (n: unknown) => String(n ?? '').toLowerCase().split(/[-_]/)[0]
  const repoNear = (x: any): string => {
    const near = services.filter((s) => x.environmentId && s.environmentId === x.environmentId && repoOf(s.repo))
    const only = (list: any[]) => { const r = [...new Set(list.map((s) => repoOf(s.repo)))]; return r.length === 1 ? r[0] : '' }
    return only(near) || only(near.filter((s) => first(s.name) === first(x.name)))
  }
  const common = (x: any, plan: string | undefined, stopped: boolean) => ({
    ref: `render:${x.id}`, provider: 'Render', name: x.name as string, billing: x.dashboardUrl ?? '',
    plan: [plan, stopped && 'suspendu'].filter(Boolean).join(', '), free: plan ? plan === 'free' : null,
  })
  return [
    ...services.map((s): Resource => ({
      ...common(s, s.serviceDetails?.plan, s.suspended === 'suspended'), ...(s.type === 'static_site' && !s.serviceDetails?.plan ? { free: true } : {}), price: times(renderPrice('web', s.serviceDetails?.plan), s.serviceDetails?.numInstances), kind: RENDER_KINDS[s.type] ?? 'Autre',
      repo: repoOf(s.repo), rootDir: s.rootDir ?? '', site: s.type === 'static_site' ? s.serviceDetails?.url ?? '' : '', expiresOn: '',
    })),
    ...dbs.map((d): Resource => ({ ...common(d, d.plan, d.suspended === 'suspended'), price: renderPrice('db', d.plan), kind: 'Base de données', repo: repoNear(d), rootDir: '', site: '', expiresOn: day(d.expiresAt) })),
    ...caches.map((c): Resource => ({ ...common(c, c.plan, c.status === 'suspended'), price: renderPrice('cache', c.plan), kind: 'Base de données', repo: repoNear(c), rootDir: '', site: '', expiresOn: '' })),
  ]
}

export async function readVercel(key: string): Promise<{ resources: Resource[]; hosts: string[] }> {
  const api = 'https://api.vercel.com'
  const teams: any[] = (await get('Vercel', `${api}/v2/teams?limit=100`, key)).teams ?? []
  const scopes: any[] = teams.length ? teams : [null]
  const resources: Resource[] = [], hosts: string[] = []
  for (const team of scopes) {
    const scope = team ? `&teamId=${encodeURIComponent(team.id)}` : ''
    const plan: string | undefined = team?.billing?.plan
    let next: string | number | undefined
    for (let i = 0; i < 20; i++) {
      const page = await get('Vercel', `${api}/v10/projects?limit=100${scope}${next ? `&from=${encodeURIComponent(next)}` : ''}`, key)
      for (const p of (Array.isArray(page) ? page : page.projects) as any[]) {
        const alias: string[] = p.targets?.production?.alias ?? []
        const own = alias.filter((a) => baseDomain(a))
        hosts.push(...own)
        const site = own.sort((a, b) => a.length - b.length)[0] ?? [...alias].sort((a, b) => a.length - b.length)[0]
        resources.push({
          ref: `vercel:${p.id}`, provider: 'Vercel', name: p.name, kind: 'Site web',
          repo: p.link?.org && p.link?.repo ? `${p.link.org}/${p.link.repo}`.toLowerCase() : '', rootDir: p.rootDirectory ?? '',
          site: site ? `https://${site}` : '', billing: team?.slug ? `https://vercel.com/${team.slug}/${p.name}` : '', plan: plan ?? '', free: plan ? plan === 'hobby' : null, expiresOn: '',
          ...(plan === 'pro' ? { price: VERCEL_PRO, shared: `vercel:${team.id}` } : {}),
        })
      }
      next = Array.isArray(page) ? undefined : page.pagination?.next
      if (!next) break
    }
    const domains: any[] = (await get('Vercel', `${api}/v5/domains?limit=100${scope}`, key)).domains ?? []
    hosts.push(...domains.map((d) => d.name))
    // Sans date d'achat, le domaine est géré ailleurs : c'est le registre public qui donnera sa date.
    const bought = domains.filter((d) => d.boughtAt && d.expiresAt)
    const renewals = await Promise.all(bought.map((d) => get('Vercel', `${api}/v1/registrar/domains/${encodeURIComponent(d.name)}/price?years=1${scope}`, key).then((p) => Number(p.renewalPrice) || undefined, () => undefined)))
    resources.push(...bought.map((d, i): Resource => ({
      ref: `domain:${d.name}`, provider: 'Vercel', name: d.name, kind: 'Domaine', repo: '', rootDir: '', site: '', billing: '', plan: d.renew ? 'renouvellement automatique' : '', free: null, expiresOn: day(d.expiresAt), price: renewals[i], yearly: true,
    })))
  }
  return { resources: [...new Map(resources.map((r) => [r.ref, r])).values()], hosts }
}

export async function readSupabase(key: string): Promise<Resource[]> {
  const projects: any[] = (await get('Supabase', '/relais/supabase/projects', key)).filter((p: any) => p.status !== 'REMOVED')
  const slugs = [...new Set(projects.map((p) => p.organization_slug as string))]
  const orgs = new Map(await Promise.all(slugs.map(async (slug): Promise<[string, { plan: string; price?: number }]> => {
    const plan: string = (await get('Supabase', `/relais/supabase/organizations/${encodeURIComponent(slug)}`, key)).plan ?? ''
    const base = SUPABASE_PLANS[plan]
    if (base === undefined) return [slug, { plan }]
    // Le forfait couvre l'organisation ; chaque base active y ajoute sa machine et ses options.
    const extras = await Promise.all(projects.filter((p) => p.organization_slug === slug && p.status !== 'INACTIVE').map(async (p) => {
      const addons: any[] = (await get('Supabase', `/relais/supabase/projects/${encodeURIComponent(p.ref)}/billing/addons`, key)).selected_addons ?? []
      const sum = addons.reduce((t, a) => t + (Number(a.variant?.price?.amount) || 0) * (a.variant?.price?.interval === 'hourly' ? 730 : 1), 0)
      return addons.some((a) => a.type === 'compute_instance') ? sum : sum + SUPABASE_MICRO
    }))
    return [slug, { plan, price: Math.round(base + Math.max(0, extras.reduce((a, b) => a + b, 0) - SUPABASE_CREDIT)) }]
  })))
  return projects.map((p): Resource => {
    const org = orgs.get(p.organization_slug)!
    return {
      ref: `supabase:${p.ref}`, provider: 'Supabase', name: p.name, kind: 'Base de données', repo: '', rootDir: '', site: '', billing: `https://supabase.com/dashboard/org/${p.organization_slug}/billing`,
      plan: [org.plan, p.status === 'INACTIVE' && 'en pause'].filter(Boolean).join(', '), free: org.plan ? org.plan === 'free' : null, expiresOn: '',
      ...(org.price !== undefined ? { price: org.price, shared: `supabase:${p.organization_slug}` } : {}),
    }
  })
}

export async function readNeon(key: string): Promise<Resource[]> {
  const orgs: any[] = (await get('Neon', '/relais/neon/users/me/organizations', key)).organizations ?? []
  const lists = await Promise.all((orgs.length ? orgs : [null]).map(async (org) => {
    const plan: string = org?.plan ?? ''
    const out: Resource[] = []
    let cursor = ''
    for (let i = 0; i < 20; i++) {
      const page = await get('Neon', `/relais/neon/projects?limit=100${org ? `&org_id=${encodeURIComponent(org.id)}` : ''}${cursor && `&cursor=${encodeURIComponent(cursor)}`}`, key)
      const list: any[] = page.projects ?? []
      // Les offres payantes de Neon se règlent à l'usage : aucun prix fixe à annoncer.
      out.push(...list.map((p): Resource => ({ ref: `neon:${p.id}`, provider: 'Neon', name: p.name, kind: 'Base de données', repo: '', rootDir: '', site: '', billing: org ? `https://console.neon.tech/app/${org.id}/billing` : '', plan, free: plan ? /^free/.test(plan) : null, expiresOn: '' })))
      cursor = page.pagination?.cursor ?? ''
      if (list.length < 100 || !cursor) break
    }
    return out
  }))
  return lists.flat()
}

export async function readCloudflare(key: string): Promise<{ resources: Resource[]; issues: string[]; hosts: string[] }> {
  const accounts: any[] = (await get('Cloudflare', '/relais/cloudflare/accounts?per_page=50', key)).result ?? []
  const issues = new Set<string>(), hosts: string[] = []
  if (!accounts.length) issues.add('Cloudflare ne montre aucun compte avec cette clé : ajoute le droit « Account Settings » en lecture.')
  const soft = async (path: string, what: string) => {
    try { return (await get('Cloudflare', `/relais/cloudflare/accounts/${path}`, key)).result ?? [] } catch (e) {
      if (!(e instanceof ProviderError) || ![400, 403, 404].includes(e.status)) throw e
      issues.add(`Cloudflare : ${what} illisibles avec cette clé, ou service non activé.`)
      return []
    }
  }
  const blank = { provider: 'Cloudflare', repo: '', rootDir: '', site: '', billing: '', plan: '', free: null, expiresOn: '' }
  const lists = await Promise.all(accounts.map(async (a) => {
    const [r2, pages, domains] = await Promise.all([soft(`${a.id}/r2/buckets?per_page=1000`, 'fichiers R2'), soft(`${a.id}/pages/projects`, 'sites Pages'), soft(`${a.id}/registrar/registrations?per_page=50`, 'domaines')])
    hosts.push(...(pages as any[]).flatMap((p) => p.domains ?? []))
    return [
      ...((r2.buckets ?? []) as any[]).map((b): Resource => ({ ...blank, ref: `r2:${a.id}:${b.name}`, name: b.name, kind: 'Stockage', plan: 'R2, à l’usage', billing: `https://dash.cloudflare.com/${a.id}/billing` })),
      ...(pages as any[]).map((p): Resource => {
        const c = p.source?.config, site = (p.domains ?? []).find((d: string) => baseDomain(d)) ?? p.subdomain
        return { ...blank, ref: `pages:${a.id}:${p.name}`, name: p.name, kind: 'Site web', repo: c?.owner && c?.repo_name ? `${c.owner}/${c.repo_name}`.toLowerCase() : '', site: site ? `https://${site}` : '', billing: `https://dash.cloudflare.com/${a.id}/billing` }
      }),
      ...(domains as any[]).map((d): Resource => ({ ...blank, ref: `domain:${d.domain_name}`, name: d.domain_name, kind: 'Domaine', plan: d.auto_renew ? 'renouvellement automatique' : '', expiresOn: day(d.expires_at) })),
    ]
  }))
  return { resources: lists.flat(), issues: [...issues], hosts }
}

const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/([\w]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]))
const tags = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<${name}\\s[^>]*>`, 'g'))].map((m) => attrs(m[0]))

/** Namecheap répond en XML, enveloppé par le relais. L'accès est un objet JSON : compte, clé et adresse IP autorisée. */
export async function readNamecheap(access: string): Promise<Resource[]> {
  const ask = async (path: string): Promise<string> => {
    const { xml } = await get('Namecheap', `/relais/namecheap/${path}`, encodeURIComponent(access))
    const refused = String(xml).match(/<Error\s[^>]*>([^<]*)/)
    if (refused) throw new ProviderError(/ip/i.test(refused[1]) ? 'Namecheap refuse cette adresse IP : ajoute ton adresse actuelle dans la liste autorisée de leur page API.' : `Namecheap refuse l’accès : ${refused[1]}`)
    return xml
  }
  const domains: Record<string, string>[] = []
  for (let page = 1; page <= 20; page++) {
    const list = tags(await ask(`domaines?page=${page}`), 'Domain')
    domains.push(...list)
    if (list.length < 100) break
  }
  const ending = (name: string) => name.slice(name.indexOf('.') + 1).toLowerCase()
  const prices = new Map(await Promise.all([...new Set(domains.map((d) => ending(d.Name)))].map(async (tld) => {
    // Le prix est un plus : s'il manque, les domaines restent utiles.
    const year = await ask(`prix?tld=${encodeURIComponent(tld)}`).then((x) => tags(x, 'Price').find((p) => p.Duration === '1' && p.DurationType === 'YEAR'), () => undefined)
    return [tld, year] as const
  })))
  return domains.map((d): Resource => {
    const [, m, j, y] = d.Expires?.match(/^(\d+)\/(\d+)\/(\d{4})/) ?? [], p = prices.get(ending(d.Name)), currency = (['USD', 'EUR'] as const).find((c) => c === p?.Currency)
    const price = currency ? (Number(p!.YourPrice) || 0) + (Number(p!.YourAdditonalCost) || 0) : 0
    return {
      ref: `domain:${d.Name.toLowerCase()}`, provider: 'Namecheap', name: d.Name.toLowerCase(), kind: 'Domaine', repo: '', rootDir: '', site: '', billing: 'https://ap.www.namecheap.com/domains/list/',
      plan: d.AutoRenew === 'true' ? 'renouvellement automatique' : '', free: null, expiresOn: y ? `${y}-${m.padStart(2, '0')}-${j.padStart(2, '0')}` : '', ...(price ? { price, currency, yearly: true } : {}),
    }
  })
}

/** Contabo ne donne pas les prix : seulement les serveurs et les domaines. */
export async function readContabo(access: string): Promise<Resource[]> {
  const all = async (what: string) => {
    const out: any[] = []
    for (let page = 1; page <= 20; page++) {
      const r = await get('Contabo', `/relais/contabo/${what}?page=${page}`, encodeURIComponent(access))
      out.push(...(r.data ?? []))
      if (page >= (([r._pagination].flat()[0]?.totalPages as number) ?? 1)) break
    }
    return out
  }
  const [servers, domains] = await Promise.all([all('serveurs'), all('domaines')])
  const common = { provider: 'Contabo', repo: '', rootDir: '', site: '', billing: 'https://my.contabo.com/account/billing', free: null }
  return [
    ...servers.map((s): Resource => ({ ...common, ref: `contabo:${s.instanceId}`, name: s.displayName || s.name, kind: 'Serveur', plan: [s.productName, s.cancelDate && 'résilié'].filter(Boolean).join(', '), expiresOn: '' })),
    ...domains.filter((d) => d.domain).map((d): Resource => ({ ...common, ref: `domain:${d.domain}`, name: d.domain, kind: 'Domaine', plan: '', expiresOn: day(d.renewalDate) })),
  ]
}

/** Registre public : aucune clé. Renvoie null si l'extension n'est pas couverte ou si le domaine n'existe pas. */
export async function readDomain(domain: string): Promise<Resource | null> {
  try {
    // Le registre ivoirien n'est pas dans l'annuaire mondial : on l'interroge directement.
    const res = await fetch(`${domain.endsWith('.ci') ? '/relais/ci' : 'https://rdap.org'}/domain/${encodeURIComponent(domain)}`, { signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return null
    const d = await res.json()
    const expiresOn = day(d.events?.find((e: any) => e.eventAction === 'expiration')?.eventDate)
    const card: any[] = d.entities?.find((e: any) => e.roles?.includes('registrar'))?.vcardArray?.[1] ?? []
    const seller = String(card.find((v) => v[0] === 'fn')?.[3] ?? '').replace(/,?\s+(inc|llc|ltd|sas|gmbh|limited)\.?$/i, '')
    if (!expiresOn && !seller) return null
    return { ref: `domain:${domain}`, provider: seller, name: domain, kind: 'Domaine', repo: '', rootDir: '', site: '', billing: '', plan: '', free: null, expiresOn }
  } catch { return null }
}
export const cleanDomains = (raw: string[]) => [...new Set(raw.map((h) => baseDomain(hostOf(h))).filter(Boolean))]
