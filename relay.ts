import type { Connect, Plugin } from 'vite'
import { RELAYS } from './src/relays.ts'

/**
 * Ces services refusent les appels venus d'un navigateur. Ce relais tourne sur la machine de l'utilisateur
 * et ne sait que lire. La clé passe en mémoire, sans être écrite ni affichée.
 */
const handler = (name: string): Connect.NextHandleFunction => async (req, res) => {
  const { base, paths } = RELAYS[name]
  const end = (status: number, body: string) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(body) }
  const site = req.headers['sec-fetch-site']
  if (req.method !== 'GET' || (site && site !== 'same-origin') || !paths.test(req.url ?? '')) return end(403, '{"message":"refusé"}')
  try {
    const key = req.headers.authorization
    const r = await fetch(base + req.url, { headers: { Accept: 'application/json', ...(key ? { Authorization: key } : {}) }, redirect: 'error', signal: AbortSignal.timeout(15_000) })
    end(r.status, await r.text())
  } catch { end(502, '{"message":"service injoignable"}') }
}
type Access = Record<string, string>
const form = (o: Access) => ({ method: 'POST', body: new URLSearchParams(o), redirect: 'error' as const, signal: AbortSignal.timeout(20_000) })
/** Ces deux services ne prennent pas une simple clé. Seules ces lectures existent. */
const SPECIAL: Record<string, (path: string, q: URLSearchParams, a: Access) => Promise<[number, string]> | null> = {
  namecheap: (path, q, a) => {
    const base = { ApiUser: a.user, UserName: a.user, ApiKey: a.key, ClientIp: a.ip }
    const ask = async (more: Access): Promise<[number, string]> => { const r = await fetch('https://api.namecheap.com/xml.response', form({ ...base, ...more })); return [r.status, JSON.stringify({ xml: await r.text() })] }
    if (path === '/domaines') return ask({ Command: 'namecheap.domains.getList', PageSize: '100', Page: String(Number(q.get('page')) || 1) })
    if (path === '/prix') return ask({ Command: 'namecheap.users.getPricing', ProductType: 'DOMAIN', ProductCategory: 'DOMAINS', ActionName: 'RENEW', ProductName: (q.get('tld') ?? '').toUpperCase() })
    return null
  },
  contabo: (path, q, a) => {
    const what = { '/serveurs': 'compute/instances', '/domaines': 'domains' }[path]
    if (!what) return null
    return (async (): Promise<[number, string]> => {
      const t = await fetch('https://auth.contabo.com/auth/realms/contabo/protocol/openid-connect/token', form({ grant_type: 'password', client_id: a.id, client_secret: a.secret, username: a.user, password: a.password }))
      if (!t.ok) return [t.status < 500 ? 401 : 502, '{"message":"accès refusé"}']
      const r = await fetch(`https://api.contabo.com/v1/${what}?size=100&page=${Number(q.get('page')) || 1}`, { headers: { Authorization: `Bearer ${(await t.json()).access_token}`, 'x-request-id': crypto.randomUUID() }, redirect: 'error', signal: AbortSignal.timeout(20_000) })
      return [r.status, await r.text()]
    })()
  },
}
const special = (name: string): Connect.NextHandleFunction => async (req, res) => {
  const end = (status: number, body: string) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(body) }
  const site = req.headers['sec-fetch-site']
  if (req.method !== 'GET' || (site && site !== 'same-origin')) return end(403, '{"message":"refusé"}')
  try {
    const url = new URL(req.url ?? '/', 'http://relais'), access = JSON.parse(decodeURIComponent((req.headers.authorization ?? '').replace(/^Bearer /, '')))
    const work = SPECIAL[name](url.pathname, url.searchParams, access)
    if (!work) return end(403, '{"message":"refusé"}')
    end(...(await work))
  } catch (e) { end(e instanceof SyntaxError ? 401 : 502, '{"message":"service injoignable"}') }
}
const install = (use: (path: string, fn: Connect.NextHandleFunction) => unknown) => { for (const n of Object.keys(RELAYS)) use(`/relais/${n}`, handler(n)); for (const n of Object.keys(SPECIAL)) use(`/relais/${n}`, special(n)) }

export const relays = (): Plugin => ({
  name: 'relais',
  configureServer(s) { install((p, f) => s.middlewares.use(p, f)) },
  configurePreviewServer(s) { install((p, f) => s.middlewares.use(p, f)) },
})
