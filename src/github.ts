import { filesToRead, type Deployment, type RepoSnapshot } from './detect'

const API = 'https://api.github.com'
const MAX_FILES = 40
const MAX_REPO_PAGES = 10

export class GitHubError extends Error {
  constructor(message: string, readonly status = 0) { super(message) }
}

async function call(token: string, path: string, raw = false, retry = true): Promise<Response> {
  let res: Response
  try {
    res = await fetch(API + path, {
      headers: {
        Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })
  } catch { throw new GitHubError('GitHub ne répond pas. Vérifie ta connexion internet, puis réessaie.') }
  if (res.ok) return res
  if (res.status >= 500) {
    if (!retry) throw new GitHubError('GitHub a un problème en ce moment. Réessaie dans quelques minutes.', res.status)
    await new Promise((r) => setTimeout(r, 1000))
    return call(token, path, raw, false)
  }
  if (res.status === 401) throw new GitHubError('GitHub refuse cette clé : elle est fausse ou expirée.', 401)
  if (res.status === 429 || (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0')) throw new GitHubError(token ? 'Trop de demandes à GitHub. Réessaie dans une heure au plus.' : 'Limite de GitHub atteinte : 60 demandes par heure sans clé. Réessaie plus tard ou connecte une clé.', 429)
  if (res.status === 403) throw new GitHubError('Cette clé n’a pas les droits nécessaires.', 403)
  if (res.status === 404) throw new GitHubError(token ? 'Dépôt introuvable, ou clé sans accès à ce dépôt.' : 'Introuvable : vérifie le nom. Un dépôt privé demande une clé.', 404)
  throw new GitHubError(`GitHub a répondu par une erreur (${res.status}).`, res.status)
}

export interface Repo { fullName: string; private: boolean }

/** Avec une clé : tous les dépôts autorisés. Sans clé : les dépôts publics d'un compte. */
export async function listRepos(token: string, user = ''): Promise<{ repos: Repo[]; more: boolean }> {
  const repos: Repo[] = []
  for (let page = 1; page <= MAX_REPO_PAGES; page++) {
    const batch: any[] = await (await call(token, `${token ? '/user' : `/users/${encodeURIComponent(user)}`}/repos?per_page=100&sort=pushed&page=${page}`)).json()
    repos.push(...batch.map((r) => ({ fullName: r.full_name, private: r.private })))
    if (batch.length < 100) return { repos, more: false }
  }
  return { repos, more: true }
}

async function pool<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))))
  return out
}

export async function scanRepo(token: string, fullName: string): Promise<{ snapshot: RepoSnapshot; warnings: string[] }> {
  const base = `/repos/${fullName.split('/').map(encodeURIComponent).join('/')}`
  const warnings: string[] = []
  const repo = await (await call(token, base)).json()

  let tree: any
  try { tree = await (await call(token, `${base}/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`)).json() } catch (e) {
    if (e instanceof GitHubError && e.status === 409) throw new GitHubError('Ce dépôt est vide.', 409)
    throw e
  }
  if (tree.truncated) warnings.push('Dépôt très gros : GitHub n’a donné qu’une partie des fichiers.')
  const paths: string[] = tree.tree.filter((t: any) => t.type === 'blob').map((t: any) => t.path)

  const wanted = filesToRead(paths)
  if (wanted.length > MAX_FILES) warnings.push(`Seuls ${MAX_FILES} fichiers de configuration sur ${wanted.length} ont été lus.`)
  const texts = await pool(wanted.slice(0, MAX_FILES), 8, async (p) => {
    try {
      if (!token) {
        // Cette adresse publique ne compte pas dans la limite de 60 demandes par heure.
        const raw = await fetch(`https://raw.githubusercontent.com/${[...fullName.split('/'), repo.default_branch, ...p.split('/')].map(encodeURIComponent).join('/')}`, { signal: AbortSignal.timeout(15_000) })
        if (!raw.ok) throw new Error('illisible')
        return [p, await raw.text()] as const
      }
      const res = await call(token, `${base}/contents/${p.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(repo.default_branch)}`, true)
      return [p, await res.text()] as const
    } catch (e) {
      if (e instanceof GitHubError && (e.status === 401 || e.status === 429)) throw e
      warnings.push(`${p} n’a pas pu être lu.`)
      return null
    }
  })

  let deployments: Deployment[] = []
  try {
    const all: any[] = await (await call(token, `${base}/deployments?per_page=100`)).json()
    const latest = new Map<string, any[]>()
    for (const d of all) {
      if (/preview/i.test(d.environment)) continue
      latest.set(d.environment, [...(latest.get(d.environment) ?? []), d])
    }
    deployments = (await pool([...latest.values()].slice(0, 10), 5, async (list) => {
      // Le plus récent peut avoir échoué : on cherche un déploiement réussi parmi les trois derniers.
      for (const d of list.slice(0, 3)) {
        const statuses: any[] = await (await call(token, `${base}/deployments/${d.id}/statuses?per_page=10`)).json()
        const ok = statuses.find((s) => s.state === 'success')
        if (ok) return { environment: d.environment, creator: d.creator?.login ?? '', url: ok.environment_url ?? '' }
      }
      return null
    })).filter((d): d is Deployment => d !== null)
  } catch (e) {
    if (e instanceof GitHubError && (e.status === 401 || e.status === 429)) throw e
    warnings.push('Déploiements illisibles : ajoute le droit « Deployments » en lecture à ta clé pour un résultat plus sûr.')
  }

  return {
    warnings,
    snapshot: { name: repo.name, homepage: repo.homepage ?? '', paths, files: Object.fromEntries(texts.filter((t) => t !== null)), deployments },
  }
}
