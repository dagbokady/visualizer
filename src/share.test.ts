import { afterEach, expect, it, vi } from 'vitest'
import { detect } from './detect'
import { missingPrice, monthlyTotals, parseProjects, spreadShared, type Project, type Service } from './model'
import { readCloudflare, readContabo, readNamecheap, readNeon, readRender, readSupabase } from './providers'
import { RELAYS } from './relays'
import { applyResource, type Resource } from './sync'
import { projectFor, toProject } from './toProject'

const S = (o: Partial<Service>): Service => ({ id: 'a', name: '', kind: 'IA', provider: 'Claude', url: '', price: null, currency: 'USD', cycle: 'monthly', renewsOn: '', anchorDay: null, x: 0, y: 0, ...o })
const P = (id: string, ...services: Service[]): Project => ({ id, name: id, url: '', services, links: [] })
const stub = (routes: Record<string, unknown>) => vi.stubGlobal('fetch', async (u: string) => {
  const hit = Object.keys(routes).sort((a, b) => b.length - a.length).find((k) => u.includes(k))
  return hit ? Response.json(routes[hit]) : Response.json({}, { status: 403 })
})
afterEach(() => vi.unstubAllGlobals())

it('compte une seule fois un abonnement partagé', () => {
  const list = [S({ id: '1', shared: 'claude' }), S({ id: '2', shared: 'claude', price: 20 }), S({ id: '3', price: 5 })]
  expect(monthlyTotals(list)).toEqual({ USD: 25 })
  expect(missingPrice(list)).toBe(0)
})
it('recopie un prix partagé, sans qu’un nouveau bloc vide l’efface', () => {
  const before = [P('x', S({ id: '1', shared: 'claude' })), P('y', S({ id: '2', shared: 'claude' }))]
  const paid = spreadShared(before, [P('x', S({ id: '1', shared: 'claude', price: 20 })), before[1]])
  expect(paid[1].services[0].price).toBe(20)
  const joined = spreadShared(paid, [...paid, P('z', S({ id: '3', shared: 'claude' }))])
  expect(joined.map((p) => p.services[0].price)).toEqual([20, 20, 20])
  const cleared = spreadShared(joined, [P('x', S({ id: '1', shared: 'claude' })), joined[1], joined[2]])
  expect(cleared.map((p) => p.services[0].price)).toEqual([null, null, null])
})
it('rattache render.yaml au bon dossier', () => {
  const yaml = 'services:\n  - type: web\n    name: x-api\n    rootDir: backend\n    envVars:\n      - key: RESEND_API_KEY\n        sync: false\n      - key: BREVO_API_KEY\n        sync: false\n'
  const r = detect({ name: 'x', homepage: '', deployments: [], paths: ['render.yaml', 'backend/requirements.txt'], files: { 'render.yaml': yaml, 'backend/requirements.txt': 'fastapi\nboto3\n', 'backend/.env.example': 'CF_BUCKET_NAME=\n' } })
  expect(r.findings.map((f) => f.key).sort()).toEqual(['brevo', 'part:backend', 'r2'].sort().map((k) => (k === 'brevo' ? r.findings.find((f) => f.kind === 'E-mail')!.key : k)).sort())
  expect(r.findings.find((f) => f.kind === 'E-mail')).toMatchObject({ provider: '', choices: expect.arrayContaining(['Resend', 'Brevo']) })
  expect(r.links).toEqual(expect.arrayContaining([{ from: 'part:backend', to: 'r2' }]))
  expect(r.links.filter((l) => l.from === 'part:backend')).toHaveLength(2)
})
it('complète un projet déjà créé sans doubler ses blocs', () => {
  const d = detect({ name: 'x', homepage: '', deployments: [], paths: ['package.json', 'vercel.json'], files: { 'package.json': '{"dependencies":{"next":"1","stripe":"1"}}' } })
  const keep = new Set(d.findings.map((f) => f.key)), one = toProject('x', d, keep, 'moi/x')
  one.services[0].price = 7
  const two = toProject('x', d, keep, 'moi/x', projectFor([one], 'x', 'Moi/X'))
  expect([two.id, two.services.length, two.links.length, two.services[0].price]).toEqual([one.id, 2, 1, 7])
})
it('suit le prix public jusqu’à ce qu’un prix soit saisi', () => {
  const r: Resource = { ref: 'render:1', provider: 'Render', name: 'api', kind: 'API', repo: '', rootDir: '', site: '', billing: '', plan: 'starter', free: false, expiresOn: '', price: 7 }
  const one = applyResource(P('p', S({ name: 'api', kind: 'API', provider: 'Render' })), r)
  expect(one.services[0]).toMatchObject({ price: 7, estimated: true })
  expect(applyResource(one, { ...r, price: 25 }).services[0].price).toBe(25)
  expect(applyResource(one, { ...r, free: true, price: undefined }).services[0]).toMatchObject({ cycle: 'free', price: null })
  one.services[0] = { ...one.services[0], price: 9, estimated: undefined }
  expect(applyResource(one, { ...r, price: 25 }).services[0].price).toBe(9)
})
it('lit Supabase : un forfait par organisation, plus les machines', async () => {
  const p = (ref: string, slug: string) => ({ ref, name: ref, organization_slug: slug, status: 'ACTIVE_HEALTHY' })
  stub({ '/supabase/projects': [p('a', 'pro'), p('b', 'pro'), p('c', 'libre')], '/organizations/pro': { plan: 'pro' }, '/organizations/libre': { plan: 'free' }, '/billing/addons': { selected_addons: [{ type: 'compute_instance', variant: { price: { amount: 0.01344, interval: 'hourly' } } }] } })
  const r = await readSupabase('k')
  expect(r.map((x) => [x.free, x.price, x.shared])).toEqual([[false, 35, 'supabase:pro'], [false, 35, 'supabase:pro'], [true, undefined, undefined]])
})
it('lit Neon et Cloudflare, même avec des droits partiels', async () => {
  stub({ '/organizations': { organizations: [{ id: 'o', plan: 'free' }] }, '/neon/projects': { projects: [{ id: 'n', name: 'base' }] }, '/cloudflare/accounts?': { result: [{ id: 'c' }] }, '/r2/buckets': { result: { buckets: [{ name: 'fichiers' }] } }, '/registrar/': { result: [{ domain_name: 'a.com', expires_at: '2027-05-02T00:00:00Z', auto_renew: true }] } })
  expect(await readNeon('k')).toMatchObject([{ ref: 'neon:n', free: true }])
  const c = await readCloudflare('k')
  expect(c.resources.map((r) => [r.kind, r.name])).toEqual([['Stockage', 'fichiers'], ['Domaine', 'a.com']])
  expect(c.issues).toHaveLength(1)
})
it('donne le prix des machines Render, multiplié par leur nombre', async () => {
  stub({ '/services': [{ service: { id: 's', name: 'api', type: 'web_service', serviceDetails: { plan: 'starter', numInstances: 2 } } }], '/postgres': [], '/key-value': [] })
  expect((await readRender('k'))[0].price).toBe(14)
})
it('le relais ne laisse passer que des lectures connues', () => {
  const ok = (n: string, p: string) => RELAYS[n].paths.test(p)
  expect([ok('supabase', '/projects'), ok('supabase', '/projects/abc/billing/addons'), ok('cloudflare', '/accounts/a1/r2/buckets?per_page=9'), ok('neon', '/projects?limit=100&org_id=o'), ok('ci', '/domain/a.ci')]).toEqual([true, true, true, true, true])
  expect([ok('supabase', '/projects/abc/api-keys'), ok('supabase', '/projects/abc/secrets'), ok('neon', '/projects/x/connection_uri'), ok('cloudflare', '/accounts/a/../user/tokens'), ok('ci', '/domain/a.com'), ok('render', '/services/x/env-vars')]).toEqual([false, false, false, false, false, false])
})
it('retire les outils de développement des anciennes données, pas une API d’IA', () => {
  const old = { projects: [{ id: 'p', name: 'p', services: [{ id: '1', kind: 'Code', name: 'Code source', shared: 'github' }, { id: '2', kind: 'IA', name: 'Claude', provider: 'Claude', shared: 'claude', price: null }, { id: '3', kind: 'IA', name: 'API Claude', provider: 'Anthropic' }], links: [{ from: '2', to: '1' }] }] }
  expect(parseProjects(JSON.stringify(old))![0]).toMatchObject({ services: [{ id: '3' }], links: [] })
})
it('lit Namecheap : date américaine et prix du renouvellement', async () => {
  stub({ '/domaines': { xml: '<ApiResponse Status="OK"><Errors /><Domain ID="1" Name="Boutique.com" Expires="02/05/2027" AutoRenew="true" /></ApiResponse>' }, '/prix': { xml: '<Product Name="com"><Price Duration="1" DurationType="YEAR" YourPrice="14.98" YourAdditonalCost="0.20" Currency="USD" /></Product>' } })
  expect(await readNamecheap('{}')).toMatchObject([{ name: 'boutique.com', expiresOn: '2027-02-05', price: 15.18, yearly: true }])
  stub({ '/domaines': { xml: '<ApiResponse Status="ERROR"><Errors><Error Number="1011150">Invalid request IP: 1.2.3.4</Error></Errors></ApiResponse>' } })
  await expect(readNamecheap('{}')).rejects.toThrow('adresse IP')
})
it('lit Contabo, sans inventer de prix', async () => {
  stub({ '/serveurs': { data: [{ instanceId: 5, name: 'vmi5', displayName: 'boutique', productName: 'VPS S' }], _pagination: [{ totalPages: 1 }] }, '/contabo/domaines': { data: [{ domain: 'a.com', renewalDate: '2027-03-01' }] } })
  const r = await readContabo('{}')
  expect(r.map((x) => [x.kind, x.name, x.price, x.expiresOn])).toEqual([['Serveur', 'boutique', undefined, ''], ['Domaine', 'a.com', undefined, '2027-03-01']])
})
