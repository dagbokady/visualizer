import { useEffect, useRef, useState } from 'react'
import { detect, type Detection } from './detect'
import { GitHubError, listRepos, scanRepo, type Repo } from './github'
import { forgetKey, loadKey, saveKey } from './keys'
import type { Project } from './model'
import ServiceIcon from './ServiceIcon'
import { projectFor, toProject } from './toProject'

const NEW_KEY = 'https://github.com/settings/personal-access-tokens/new?name=Visualizer&description=Lecture+seule&contents=read&deployments=read&expires_in=90'

export default function GitHubDialog({ projects, onClose, onCreate }: { projects: Project[]; onClose(): void; onCreate(p: Project): void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const alive = useRef(true)
  const [draft, setDraft] = useState('')
  const [user, setUser] = useState('')
  const [remember, setRemember] = useState(false)
  const [token, setToken] = useState(() => loadKey('github'))
  const [repos, setRepos] = useState<Repo[] | null>(null)
  const [more, setMore] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ name: string; repo: string; detection: Detection; warnings: string[] } | null>(null)
  const [keep, setKeep] = useState<Set<string>>(new Set())

  const fail = (e: unknown) => {
    if (!alive.current) return
    if (e instanceof GitHubError && e.status === 401) { forgetKey('github'); setToken(''); setRepos(null) }
    setError(e instanceof GitHubError ? e.message : 'L’analyse a échoué : réponse inattendue de GitHub.')
  }
  const connect = async (key: string, save?: boolean, account = '') => {
    setBusy('Connexion à GitHub…'); setError('')
    try {
      const r = await listRepos(key, account)
      if (!alive.current) return
      if (save) saveKey('github', key, remember)
      setToken(key); setDraft(''); setRepos(r.repos); setMore(r.more)
    } catch (e) { fail(e) } finally { if (alive.current) setBusy('') }
  }
  useEffect(() => {
    alive.current = true
    if (!dialog.current?.open) dialog.current?.showModal()
    if (token) void connect(token)
    return () => { alive.current = false }
  }, [])

  const scan = async (fullName: string) => {
    setBusy(`Analyse de ${fullName}…`); setError('')
    try {
      const { snapshot, warnings } = await scanRepo(token, fullName)
      if (!alive.current) return
      const detection = detect(snapshot)
      setKeep(new Set(detection.findings.map((f) => f.key)))
      setResult({ name: snapshot.name, repo: fullName.toLowerCase(), detection, warnings })
    } catch (e) { fail(e) } finally { if (alive.current) setBusy('') }
  }
  const disconnect = () => { forgetKey('github'); setToken(''); setRepos(null); setError('') }
  const existing = result ? projectFor(projects, result.name, result.repo) : undefined
  const choose = (key: string, provider: string) => setResult((r) => r && { ...r, detection: { ...r.detection, findings: r.detection.findings.map((f) => (f.key === key ? { ...f, provider } : f)) } })
  const toggle = (key: string) => setKeep((old) => { const next = new Set(old); if (!next.delete(key)) next.add(key); return next })
  const q = query.trim().toLowerCase()
  const shown = (repos ?? []).filter((r) => r.fullName.toLowerCase().includes(q))
  const typed = /^[\w.-]+\/[\w.-]+$/.test(query.trim()) && !shown.some((r) => r.fullName.toLowerCase() === q) ? query.trim() : ''

  return (
    <dialog ref={dialog} className="github" aria-labelledby="gh-title" onClose={onClose}>
      <div className="row"><h2 id="gh-title">{result ? result.name : 'Importer depuis GitHub'}</h2><button onClick={() => dialog.current?.close()}>Fermer</button></div>
      {error && <p className="late" role="alert">{error}</p>}
      {busy ? <p role="status">{busy}</p> : result ? (
        <>
          <p className="hint">{result.detection.findings.length ? 'Décoche ce qui est faux. Tu pourras tout corriger ensuite, et ajouter les prix.' : 'Aucun service reconnu dans ce dépôt. Tu peux créer le projet et le remplir à la main.'}</p>
          {result.warnings.map((w) => <p className="soon" key={w}>{w}</p>)}
          <ul className="findings">
            {result.detection.findings.map((f) => (
              <li key={f.key}><label>
                <input type="checkbox" checked={keep.has(f.key)} onChange={() => toggle(f.key)} />
                <ServiceIcon provider={f.provider} kind={f.kind} size={24} />
                <span><b>{f.name}</b><span>{f.kind}, {f.provider || 'hébergeur à préciser'}{f.free && ', offre gratuite'}</span>
                  <small>{f.solid ? 'Trace de déploiement ou de configuration' : 'Indice dans le dépôt, à vérifier'} : {f.evidence.slice(0, 3).join(' ; ')}{f.evidence.length > 3 && ` et ${f.evidence.length - 3} autres`}</small></span>
              </label>
              {f.choices && <label className="choice">Lequel sert vraiment ?<select value={f.provider} onChange={(e) => choose(f.key, e.target.value)}><option value="">Je ne sais pas</option>{f.choices.map((c) => <option key={c}>{c}</option>)}</select></label>}</li>
            ))}
          </ul>
          <div className="row"><button onClick={() => setResult(null)}>Choisir un autre dépôt</button>
            <button className="primary" onClick={() => onCreate(toProject(result.name, result.detection, keep, result.repo, existing))}>{existing ? `Compléter « ${existing.name} »` : 'Créer le schéma'}</button></div>
        </>
      ) : repos ? (
        <>
          <input aria-label="Chercher un dépôt" placeholder="Chercher, ou écrire proprietaire/depot" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="repos">
            {shown.map((r) => <li key={r.fullName}><button onClick={() => void scan(r.fullName)}><span>{r.fullName}</span>{r.private && <small>privé</small>}</button></li>)}
            {typed && <li><button onClick={() => void scan(typed)}>Analyser {typed}</button></li>}
          </ul>
          {!shown.length && !typed && <p className="hint">{token ? 'Aucun dépôt trouvé. Vérifie que ta clé a accès à celui que tu cherches.' : 'Aucun dépôt public trouvé.'}</p>}
          {more && <p className="hint">Seuls les 1 000 dépôts les plus récents sont listés.</p>}
          <button onClick={disconnect}>{token ? 'Oublier la clé GitHub' : 'Changer de compte'}</button>
        </>
      ) : (
        <>
        <form onSubmit={(e) => { e.preventDefault(); if (user.trim()) void connect('', false, user.trim()) }}>
          <h3>Dépôts publics, sans clé</h3>
          <div className="add"><input aria-label="Nom d’utilisateur GitHub" placeholder="Nom d’utilisateur GitHub" autoComplete="off" value={user} onChange={(e) => setUser(e.target.value)} /><button className="primary" disabled={!user.trim()}>Voir les dépôts</button></div>
        </form>
        <h3>Dépôts privés, avec une clé</h3>
        <form onSubmit={(e) => { e.preventDefault(); if (draft.trim()) void connect(draft.trim(), true) }}>
          <ol>
            <li><a href={NEW_KEY} target="_blank" rel="noreferrer">Crée une clé sur GitHub</a>. Les droits « Contents » et « Deployments » sont déjà réglés en lecture seule.</li>
            <li>Sous « Repository access », choisis les dépôts à analyser.</li>
            <li>Copie la clé et colle-la ici.</li>
          </ol>
          <label>Clé GitHub<input type="password" autoComplete="off" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Garder la clé sur cet appareil</label>
          <p className="hint">Sinon elle est oubliée quand tu fermes l’onglet. Elle n’est envoyée qu’à GitHub et n’apparaît ni dans le schéma ni dans les exports.</p>
          <button className="primary" disabled={!draft.trim()}>Se connecter</button>
        </form>
        </>
      )}
    </dialog>
  )
}
