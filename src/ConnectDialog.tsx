import { Check, LoaderCircle, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { addKey, dropKey, forgetKey, isKept, keepKeys, loadKey, loadKeys, saveKey } from './keys'
import { formatDate, money, type Project } from './model'
import { ProviderError, cleanDomains, readCloudflare, readContabo, readDomain, readNamecheap, readNeon, readRender, readSupabase, readVercel } from './providers'
import ServiceIcon from './ServiceIcon'
import { ON_SITE, SOURCE_CODE } from './site'
import { applyAll, domainsIn, findProject, findService, foldTwins, type Resource, type Target } from './sync'

type SourceId = 'vercel' | 'render' | 'supabase' | 'neon' | 'cloudflare' | 'namecheap' | 'contabo'
interface Found { resources: Resource[]; hosts?: string[]; issues?: string[] }
const ALL_SOURCES: { id: SourceId; name: string; url: string; gives: string; steps: string[]; /** Quand un seul mot de passe ne suffit pas. */ fields?: { id: string; label: string; open?: boolean }[]; /** Accepte une clé par compte. */ many?: boolean; read(key: string): Promise<Found> }[] = [
  { id: 'vercel', name: 'Vercel', url: 'https://vercel.com/account/tokens', gives: 'projets, offre, adresses, domaines et prix de leur renouvellement', read: readVercel,
    steps: ['Appuie sur « Create Token » et donne un nom.', 'Choisis ton compte dans « Scope » et une date de fin.'] },
  { id: 'render', name: 'Render', url: 'https://dashboard.render.com/u/settings?add-api-key', gives: 'services, bases, prix des machines et fin des bases gratuites', read: async (k) => ({ resources: await readRender(k) }),
    many: true,
    steps: ['Connecte-toi au compte Render voulu, appuie sur « Create API Key » et donne un nom.'] },
  { id: 'supabase', name: 'Supabase', url: 'https://supabase.com/dashboard/account/tokens', gives: 'bases, offre et prix de l’organisation', read: async (k) => ({ resources: await readSupabase(k) }),
    steps: ['Crée un jeton d’accès au compte (« access token »).', 'Ne prends pas la clé « anon » ni « service_role » d’un projet : elles ne marchent pas ici.'] },
  { id: 'neon', name: 'Neon', url: 'https://console.neon.tech/app/settings/api-keys', gives: 'bases et offre ; une offre payante se règle à l’usage, sans prix fixe', read: async (k) => ({ resources: await readNeon(k) }),
    steps: ['Appuie sur « Create new API key » et donne un nom.'] },
  { id: 'cloudflare', name: 'Cloudflare', url: 'https://dash.cloudflare.com/profile/api-tokens', gives: 'fichiers R2, sites Pages et domaines achetés chez eux', read: readCloudflare,
    steps: ['Choisis « Create Custom Token ».', 'Ajoute ces droits, tous en lecture : Account Settings, Workers R2 Storage, Cloudflare Pages et Registrar Domains.'] },
  { id: 'namecheap', name: 'Namecheap', url: 'https://ap.www.namecheap.com/settings/tools/apiaccess/', gives: 'domaines, dates d’expiration et prix du renouvellement', read: async (k) => ({ resources: await readNamecheap(k) }),
    steps: ['Active « API Access ». Namecheap le réserve aux comptes qui ont assez de domaines, de solde ou d’achats.', 'Ajoute ton adresse IP dans la liste autorisée (« Whitelisted IPs »).'],
    fields: [{ id: 'user', label: 'Nom d’utilisateur Namecheap', open: true }, { id: 'key', label: 'Clé API' }, { id: 'ip', label: 'Adresse IP autorisée', open: true }] },
  { id: 'contabo', name: 'Contabo', url: 'https://my.contabo.com/api/details', gives: 'serveurs et domaines ; Contabo ne donne pas les prix', read: async (k) => ({ resources: await readContabo(k) }),
    steps: ['Sur cette page, choisis un mot de passe réservé à l’API.', 'Recopie les quatre informations affichées.'],
    fields: [{ id: 'id', label: 'Client ID', open: true }, { id: 'secret', label: 'Client Secret' }, { id: 'user', label: 'Utilisateur API', open: true }, { id: 'password', label: 'Mot de passe API' }] },
]
/** Le site en ligne n'a pas de relais : seul Vercel accepte d'être lu directement depuis un navigateur. */
const SOURCES = ON_SITE ? ALL_SOURCES.filter((s) => s.id === 'vercel') : ALL_SOURCES
/** Plusieurs champs sont gardés ensemble, sous forme de JSON. */
const parts = (draft: string): Record<string, string> => { try { return JSON.parse(draft || '{}') } catch { return {} } }
const filled = (s: (typeof SOURCES)[number], draft: string) => (s.fields ? s.fields.every((f) => parts(draft)[f.id]?.trim()) : !!draft.trim())
const each = <T,>(fn: (id: SourceId) => T) => Object.fromEntries(SOURCES.map((s) => [s.id, fn(s.id)])) as Record<SourceId, T>

const stored = (id: SourceId) => (SOURCES.find((s) => s.id === id)!.many ? loadKeys(id).join('\n') : loadKey(id))
const split = (s: (typeof SOURCES)[number], saved: string) => (s.many ? saved.split('\n').filter(Boolean) : saved ? [saved] : [])

const reason = (s: (typeof SOURCES)[number], e: unknown) => (e instanceof ProviderError ? e.message : `Réponse inattendue de ${s.name}.`)

interface Row { resource: Resource; target: Target; keep: boolean }
const value = (t: Target) => ('id' in t ? `id:${t.id}` : `new:${t.create}`)

function Status({ busy, failed, count }: { busy: boolean; failed: boolean; count: number }) {
  if (busy) return <em className="status" role="status"><LoaderCircle className="spin" size={18} aria-hidden="true" />Vérification…</em>
  if (failed) return <em className="status late"><X size={18} aria-hidden="true" />Échec</em>
  if (count) return <em className="status ok"><Check size={18} aria-hidden="true" />{count > 1 ? `${count} comptes connectés` : 'Connecté'}</em>
  return <em>Ajouter une clé</em>
}

export default function ConnectDialog({ projects, onClose, onGithub, onApply }: { projects: Project[]; onClose(): void; onGithub(): void; onApply(next: Project[], count: number): void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const alive = useRef(true)
  const [saved, setSaved] = useState(() => each(stored))
  const [draft, setDraft] = useState(() => each(() => ''))
  const [remember, setRemember] = useState(() => isKept(SOURCES.map((s) => s.id)))
  const [checking, setChecking] = useState(() => each(() => false))
  const [failed, setFailed] = useState(() => each(() => ''))
  /** Ce qu'une clé vérifiée a déjà donné : inutile de tout relire ensuite. */
  const fetched = useRef(new Map<string, Found>())
  const turn = useRef(each(() => 0)), timer = useRef(each(() => 0)), keep = useRef(remember)
  const [domains, setDomains] = useState('')
  const [busy, setBusy] = useState(false)
  const [problems, setProblems] = useState<string[]>([])
  const [rows, setRows] = useState<Row[] | null>(null)

  useEffect(() => {
    alive.current = true
    if (!dialog.current?.open) dialog.current?.showModal()
    const timers = timer.current
    return () => { alive.current = false; Object.values(timers).forEach(clearTimeout) }
  }, [])

  const known = domainsIn(projects)
  /** Vérifie la clé chez l'hébergeur, puis l'enregistre seulement si elle marche. */
  const verify = async (s: (typeof SOURCES)[number], raw: string) => {
    const { id } = s, key = raw.trim(), mine = ++turn.current[id]
    setChecking((c) => ({ ...c, [id]: true })); setFailed((f) => ({ ...f, [id]: '' }))
    let why = ''
    try {
      const v = await s.read(key)
      if (mine !== turn.current[id]) return
      fetched.current.set(`${id}:${key}`, v)
      if (s.many) addKey(id, key, keep.current); else saveKey(id, key, keep.current)
      setSaved((all) => ({ ...all, [id]: stored(id) })); setDraft((d) => ({ ...d, [id]: '' }))
    } catch (e) { why = reason(s, e) }
    if (mine !== turn.current[id]) return
    setFailed((f) => ({ ...f, [id]: why })); setChecking((c) => ({ ...c, [id]: false }))
  }
  /** Dès que la clé est collée, ou que tous les champs sont remplis, la vérification part toute seule. */
  const type = (s: (typeof SOURCES)[number], next: string) => {
    clearTimeout(timer.current[s.id]); turn.current[s.id]++
    setDraft((d) => ({ ...d, [s.id]: next })); setFailed((f) => ({ ...f, [s.id]: '' })); setChecking((c) => ({ ...c, [s.id]: false }))
    if (filled(s, next) && (s.fields || next.trim().length >= 8)) timer.current[s.id] = window.setTimeout(() => void verify(s, next), s.fields ? 1500 : 600)
  }
  const toggleKeep = (on: boolean) => { keep.current = on; setRemember(on); keepKeys(SOURCES.map((s) => s.id), on) }
  const ready = !SOURCES.some((s) => checking[s.id]) && (SOURCES.some((s) => saved[s.id]) || known.length > 0 || cleanDomains(domains.split(/[\s,;]+/)).length > 0)

  const collect = async () => {
    setBusy(true); setProblems([])
    const issues: string[] = [], hosts = [...known, ...domains.split(/[\s,;]+/)], found: Resource[] = []
    const read = async (s: (typeof SOURCES)[number]) => {
      const keys = split(s, saved[s.id])
      await Promise.all(keys.map(async (key, i) => {
        try {
          const v = fetched.current.get(`${s.id}:${key}`) ?? await s.read(key)
          found.push(...v.resources); hosts.push(...(v.hosts ?? [])); issues.push(...(v.issues ?? []))
        } catch (e) { const why = `${keys.length > 1 ? `Compte ${i + 1} : ` : ''}${reason(s, e)}`; issues.push(why); if (alive.current) setFailed((f) => ({ ...f, [s.id]: why })) }
      }))
    }
    await Promise.all(SOURCES.map(read))
    // Deux clés du même compte donnent les mêmes éléments.
    found.splice(0, found.length, ...new Map(found.map((r) => [r.ref, r])).values())
    const have = new Set(found.map((r) => r.ref))
    const names = cleanDomains(hosts).filter((d) => !have.has(`domain:${d}`))
    if (names.length > 30) issues.push(`Seuls 30 domaines sur ${names.length} ont été cherchés.`)
    const looked = await Promise.all(names.slice(0, 30).map(async (d) => [d, await readDomain(d)] as const))
    for (const [d, r] of looked) if (r) found.push(r); else issues.push(ON_SITE && d.endsWith('.ci') ? `${d} : les domaines .ci se lisent seulement avec la version à lancer sur ton ordinateur.` : `Aucune information publique trouvée pour ${d}.`)
    if (!alive.current) return
    // Les sites d'abord : un domaine peut alors rejoindre le projet que son site vient de créer.
    const sites = foldTwins(found, projects).filter((r) => r.kind !== 'Domaine'), chosen: Row[] = sites.map((resource) => ({ resource, target: findProject(projects, resource), keep: true }))
    for (const resource of found.filter((r) => r.kind === 'Domaine')) {
      let target = findProject(projects, resource)
      if ('create' in target) target = chosen.find((c) => c.resource.site && cleanDomains([c.resource.site])[0] === resource.name)?.target ?? target
      chosen.push({ resource, target, keep: true })
    }
    setRows(chosen); setProblems(issues); setBusy(false)
  }
  const edit = (ref: string, change: Partial<Row>) => setRows((all) => all!.map((r) => (r.resource.ref === ref ? { ...r, ...change } : r)))
  const forget = (id: SourceId) => { forgetKey(id); setFailed((f) => ({ ...f, [id]: '' })); setSaved((s) => ({ ...s, [id]: '' })) }
  const forgetOne = (id: SourceId, key: string) => { dropKey(id, key); setFailed((f) => ({ ...f, [id]: '' })); setSaved((s) => ({ ...s, [id]: stored(id) })) }
  const kept = (rows ?? []).filter((r) => r.keep)
  const fresh = [...new Set((rows ?? []).flatMap((r) => ('create' in r.target ? [r.target.create] : [])))]

  return (
    <dialog ref={dialog} className="github wide" aria-labelledby="cx-title" onClose={onClose}>
      <div className="row"><h2 id="cx-title">{rows ? 'Ce qui a été trouvé' : 'Connecter mes hébergeurs'}</h2><button onClick={() => dialog.current?.close()}>Fermer</button></div>
      {problems.map((p) => <p className="late" role="alert" key={p}>{p}</p>)}
      {busy ? <p role="status">Lecture en cours…</p> : rows ? (
        <>
          {rows.length > 0 ? <p className="hint">Vérifie le projet de chaque ligne. Tes prix saisis ne sont jamais remplacés.</p> : <p>Rien à ajouter.</p>}
          <ul className="findings">
            {rows.map(({ resource: r, target, keep }) => {
              const project = 'id' in target ? projects.find((p) => p.id === target.id) : undefined
              const existing = project && findService(project, r)
              return (
                <li key={r.ref} className="found">
                  <label>
                    <input type="checkbox" checked={keep} onChange={() => edit(r.ref, { keep: !keep })} />
                    <ServiceIcon provider={r.provider} kind={r.kind} size={24} />
                    <span><b>{r.name}</b><span>{r.kind}, {r.provider || 'vendeur inconnu'}{r.plan && `, offre ${r.plan}`}{r.price !== undefined && r.free !== true && `, environ ${money(r.price, r.currency ?? 'USD')} ${r.yearly ? 'par an' : 'par mois'}${r.shared ? ' pour tout le compte' : ''}`}</span>
                      {r.expiresOn && <span>{r.kind === 'Domaine' ? 'Expire' : 'Gratuit jusqu’au'} {r.kind === 'Domaine' && 'le '}{formatDate(r.expiresOn)}</span>}
                      <small>{existing ? `Complète « ${existing.name || existing.kind} »` : 'Nouveau bloc'}</small></span>
                  </label>
                  <select aria-label={`Projet de ${r.name}`} value={value(target)} onChange={(e) => { const v = e.target.value; edit(r.ref, { target: v.startsWith('id:') ? { id: v.slice(3) } : { create: v.slice(4) } }) }}>
                    {projects.map((p) => <option key={p.id} value={`id:${p.id}`}>{p.name}</option>)}
                    {[...new Set([...fresh, r.name])].map((n) => <option key={n} value={`new:${n}`}>Nouveau : {n}</option>)}
                  </select>
                </li>
              )
            })}
          </ul>
          <div className="row"><button onClick={() => { setRows(null); setProblems([]) }}>Retour</button>
            <button className="primary" disabled={!kept.length} onClick={() => onApply(applyAll(projects, kept), kept.length)}>Mettre à jour mes projets</button></div>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (ready) void collect() }}>
          <label className="check keep"><input type="checkbox" checked={remember} onChange={(e) => toggleKeep(e.target.checked)} /><span><b>Garder les clés sur cet appareil</b><small>Sinon, elles s’effacent à la fermeture de l’onglet. À éviter sur un ordinateur partagé.</small></span></label>
          <div className="source">
            <ServiceIcon provider="GitHub" kind="Autre" size={24} />
            <div><div className="row"><b>GitHub</b><button type="button" onClick={onGithub}>Choisir un dépôt</button></div><small>Donne : le schéma et les liens. Un dépôt privé demande une clé en lecture seule.</small></div>
          </div>
          {SOURCES.map((s) => (
            <details className="source-box" key={s.id}>
              <summary><ServiceIcon provider={s.name} kind="Autre" size={24} /><span><b>{s.name}</b><small>{s.gives[0].toUpperCase() + s.gives.slice(1)}</small></span><Status busy={checking[s.id]} failed={!!failed[s.id]} count={split(s, saved[s.id]).length} /></summary>
              {s.many && split(s, saved[s.id]).map((k, i) => <div className="row" key={k}><span>Compte {i + 1}</span><button type="button" onClick={() => forgetOne(s.id, k)} aria-label={`Oublier la clé ${s.name} du compte ${i + 1}`}>Oublier la clé</button></div>)}
              {s.many && saved[s.id] && <b>Ajouter un autre compte</b>}
              {!s.many && saved[s.id] && <div className="row"><span>Clé enregistrée</span><button type="button" onClick={() => forget(s.id)}>Oublier la clé</button></div>}
              {!s.many && saved[s.id] && <b>Mettre une autre clé</b>}
              <ol><li><a href={s.url} target="_blank" rel="noreferrer">Ouvre la page des clés de {s.name}</a>.</li>{s.steps.map((x) => <li key={x}>{x}</li>)}<li>{s.fields ? 'Remplis les champs ici' : 'Copie la clé et colle-la ici'} : elle est vérifiée et enregistrée toute seule.</li></ol>
              {s.fields ? s.fields.map((f) => <label key={f.id}>{f.label}<input type={f.open ? 'text' : 'password'} autoComplete="off" spellCheck={false} aria-invalid={!!failed[s.id]} value={parts(draft[s.id])[f.id] ?? ''} onChange={(e) => type(s, JSON.stringify({ ...parts(draft[s.id]), [f.id]: e.target.value }))} /></label>)
                : <label>Clé {s.name}<input type="password" autoComplete="off" spellCheck={false} aria-invalid={!!failed[s.id]} value={draft[s.id]} onChange={(e) => type(s, e.target.value)} /></label>}
              {failed[s.id] && <div className="row"><p className="late" role="alert">{failed[s.id]}{draft[s.id] && saved[s.id] && ' La clé déjà enregistrée est gardée.'}</p>{filled(s, draft[s.id]) && <button type="button" onClick={() => void verify(s, draft[s.id])}>Réessayer</button>}</div>}
            </details>
          ))}
          {ON_SITE && <p className="hint">Render, Supabase, Neon, Cloudflare, Namecheap et Contabo refusent d’être lus depuis un site web. Ajoute-les à la main, ou utilise <a href={SOURCE_CODE} target="_blank" rel="noreferrer">la version à lancer sur ton ordinateur</a>.</p>}
          <div className="source">
            <ServiceIcon provider="" kind="Domaine" size={24} />
            <div><label>Domaines achetés ailleurs, sans clé<input value={domains} placeholder="exemple.com, exemple.ci" onChange={(e) => setDomains(e.target.value)} /></label>
              <small>Donne : vendeur et date d’expiration, lus dans les registres publics. Le prix payé n’y figure pas : tu le saisis une fois.{known.length > 0 && ` Déjà pris en compte : ${known.join(', ')}.`}</small></div>
          </div>
          <p className="hint">Colle tes clés ici seulement, jamais dans une discussion. Elles restent dans ce navigateur et partent uniquement vers leur hébergeur. Beaucoup donnent un accès large à ton compte, mais Visualizer ne fait que lire. Supprime-les chez l’hébergeur quand tu n’en as plus besoin.</p>
          <button className="primary" disabled={!ready}>Récupérer les informations</button>
        </form>
      )}
    </dialog>
  )
}
