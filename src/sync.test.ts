import { afterEach, expect, it, vi } from 'vitest'
import { dueDate, parseProjects, type Project, type Service } from './model'
import { readRender, readVercel } from './providers'
import { applyAll, baseDomain, findProject, type Resource } from './sync'

const S = (o: Partial<Service>): Service => ({ id: o.name ?? 'x', name: '', kind: 'API', provider: '', url: '', price: null, currency: 'USD', cycle: 'monthly', renewsOn: '', anchorDay: null, x: 0, y: 0, ...o })
const R = (o: Partial<Resource>): Resource => ({ ref: 'r:1', provider: 'Render', name: 'x', kind: 'API', repo: '', rootDir: '', site: '', billing: '', plan: '', free: null, expiresOn: '', ...o })
const epicerie = (): Project => ({ id: 'c', name: 'epicerie-demo', url: '', links: [], services: [S({ name: 'backend', provider: 'Render', cycle: 'free' }), S({ name: 'frontend', kind: 'Site web', provider: 'Vercel' }), S({ name: 'Base de données', kind: 'Base de données', provider: 'Render' })] })
const run = (ps: Project[], rs: Resource[]) => applyAll(ps, rs.map((resource) => ({ resource, target: findProject(ps, resource) })))
afterEach(() => vi.unstubAllGlobals())

it('complète les blocs existants au lieu de les doubler', () => {
  const api = R({ ref: 'render:a', name: 'epicerie-demo-api', repo: 'moi/epicerie-demo', rootDir: 'backend', free: true, plan: 'free' })
  const db = R({ ref: 'render:d', name: 'base', kind: 'Base de données', free: true, plan: 'free', expiresOn: '2027-01-10' })
  const once = run([epicerie()], [api, db]), twice = run(once, [api, { ...db, expiresOn: '', free: false, plan: 'basic_256mb' }])
  expect(once).toHaveLength(1)
  expect(once[0].services).toHaveLength(3)
  expect(once[0].repo).toBe('moi/epicerie-demo')
  expect(dueDate(once[0].services[2])).toBe('2027-01-10')
  expect(twice[0].services).toHaveLength(3)
  expect(twice[0].services[2]).toMatchObject({ cycle: 'monthly', plan: 'basic_256mb', expiresOn: undefined })
})
it('ne remplace jamais un prix saisi', () => {
  const p = epicerie(); p.services[1].price = 20
  expect(run([p], [R({ ref: 'vercel:1', provider: 'Vercel', kind: 'Site web', name: 'epicerie-demo', free: true })])[0].services[1]).toMatchObject({ price: 20, cycle: 'monthly', ref: 'vercel:1' })
})
it('regroupe les parties d’un même dépôt dans un seul nouveau projet', () => {
  const out = run([], [R({ ref: '1', repo: 'moi/quiz', name: 'quiz-api' }), R({ ref: '2', repo: 'moi/quiz', name: 'quiz-web', kind: 'Site web', provider: 'Vercel' })])
  expect(out.map((p) => [p.name, p.services.length])).toEqual([['quiz', 2]])
})
it('ne devine pas entre deux projets qui attendent une base', () => {
  expect(findProject([epicerie(), { ...epicerie(), id: 'z', name: 'autre' }], R({ kind: 'Base de données', name: 'pg' }))).toEqual({ create: 'pg' })
})
it('garde la date saisie à la main pour un domaine, puis suit le registre', () => {
  const p: Project = { id: 'p', name: 'p', url: '', links: [], services: [S({ name: 'www.boutique.ci', kind: 'Domaine', renewsOn: '2027-05-01' })] }
  const d = R({ ref: 'domain:boutique.ci', name: 'boutique.ci', kind: 'Domaine', provider: 'X', expiresOn: '2027-06-01' })
  const once = run([p], [d])
  expect(once[0].services.map((s) => s.renewsOn)).toEqual(['2027-05-01'])
  expect(run(once, [d])[0].services[0].renewsOn).toBe('2027-06-01')
})
it('réduit une adresse à son domaine', () => {
  expect(['www.a.com', 'x.a.co.uk', 'a.vercel.app', '127.0.0.1', 'localhost', 'app.a.ci'].map(baseDomain)).toEqual(['a.com', 'a.co.uk', '', '', '', 'a.ci'])
})
it('les liens avec l’hébergeur survivent à l’enregistrement', () => {
  const p = run([epicerie()], [R({ ref: 'render:a', repo: 'moi/epicerie-demo', rootDir: 'backend', plan: 'free', free: true })])
  expect(parseProjects(JSON.stringify({ projects: p }))![0]).toMatchObject({ repo: 'moi/epicerie-demo', services: [{ ref: 'render:a', plan: 'free' }, {}, {}] })
})
it('lit Render', async () => {
  vi.stubGlobal('fetch', async (u: string) => Response.json(
    u.includes('/services') ? [{ cursor: 'c', service: { id: 'srv-1', name: 'api', type: 'web_service', repo: 'https://github.com/Moi/App.git', rootDir: 'backend', suspended: 'not_suspended', dashboardUrl: 'https://dashboard.render.com/web/srv-1', serviceDetails: { plan: 'free' } } }]
      : u.includes('/postgres') ? [{ cursor: 'c', postgres: { id: 'dpg-1', name: 'db', plan: 'free', suspended: 'not_suspended', expiresAt: '2027-01-20T10:00:00Z' } }] : []))
  const r = await readRender('k')
  expect(r[0]).toMatchObject({ ref: 'render:srv-1', kind: 'API', repo: 'moi/app', rootDir: 'backend', free: true })
  expect(r[1]).toMatchObject({ kind: 'Base de données', expiresOn: '2027-01-20' })
})
it('lit Vercel', async () => {
  vi.stubGlobal('fetch', async (u: string) => Response.json(
    u.includes('/teams') ? { teams: [{ id: 't', slug: 'moi', billing: { plan: 'hobby' } }] }
      : u.includes('/domains') ? { domains: [{ name: 'a.com', boughtAt: 1, expiresAt: Date.UTC(2027, 4, 2), renew: true }, { name: 'b.com', expiresAt: null }] }
        : { projects: [{ id: 'p', name: 'site', link: { org: 'Moi', repo: 'site' }, targets: { production: { alias: ['site.vercel.app', 'www.b.com', 'b.com'] } } }], pagination: { next: null } }))
  const r = await readVercel('k')
  expect(r.resources).toHaveLength(2)
  expect(r.resources[0]).toMatchObject({ repo: 'moi/site', site: 'https://b.com', free: true, billing: 'https://vercel.com/moi/site' })
  expect(r.resources[1]).toMatchObject({ kind: 'Domaine', expiresOn: '2027-05-02' })
  expect(r.hosts).toContain('b.com')
})
