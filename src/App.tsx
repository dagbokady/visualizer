import { useEffect, useRef, useState } from 'react'
import { daysUntil, dueDate, dueLabel, formatDate, formatTotals, isoDay, missingPrice, money, monthlyLabel, monthlyTotals, parseProjects, type Project } from './model'
import { Download, House, Network, Plug, Upload } from 'lucide-react'
import ConnectDialog from './ConnectDialog'
import GitHubDialog from './GitHubDialog'
import Header, { Menu } from './Header'
import Mini from './Mini'
import Overview from './Overview'
import Privacy from './Privacy'
import ProjectView from './ProjectView'
import ServiceIcon from './ServiceIcon'
import Start from './Start'
import { ON_SITE, SOURCE_CODE } from './site'
import { serialize, useProjects } from './store'

const currentId = () => decodeURIComponent(location.hash.replace(/^#\/?/, ''))
const open = (id: string) => { location.hash = id ? `/${encodeURIComponent(id)}` : '/' }
const showLanding = () => { location.hash = 'accueil' }

export default function App() {
  const store = useProjects()
  const [id, setId] = useState(currentId)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const go = () => setId(currentId())
    window.addEventListener('hashchange', go)
    return () => window.removeEventListener('hashchange', go)
  }, [])
  const project = store.projects.find((p) => p.id === id)
  const message = store.saveFailed ? 'Enregistrement impossible : exporte tes données avant de fermer.' : notice

  return (
    <>
      {project ? (
        <ProjectView
          key={project.id} project={project} onBack={() => open('')}
          onChange={(fn) => store.change((all) => all.map((p) => (p.id === project.id ? fn(p) : p)))}
          onRemove={(label, fn) => store.changeWithUndo(label, (all) => all.map((p) => (p.id === project.id ? fn(p) : p)))}
          onDelete={() => { store.changeWithUndo(`Projet « ${project.name} » supprimé`, (all) => all.filter((p) => p.id !== project.id)); open('') }}
        />
      ) : id === 'vue' ? <Overview projects={store.projects} onBack={() => open('')} onOpen={open} />
        : <Home store={store} setNotice={setNotice} />}
      {message && <div className="toast" role="alert">{message}{!store.saveFailed && <button onClick={() => setNotice('')}>Fermer</button>}</div>}
      {!message && store.undo && (
        <div className="toast" role="status">{store.undo.label}
          <button onClick={store.runUndo}>Annuler</button><button onClick={store.dismissUndo}>Fermer</button>
        </div>
      )}
    </>
  )
}

function Home({ store, setNotice }: { store: ReturnType<typeof useProjects>; setNotice: (s: string) => void }) {
  const { projects } = store
  const [name, setName] = useState('')
  const [github, setGithub] = useState(false)
  const [connect, setConnect] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const today = isoDay(new Date())
  const services = projects.flatMap((p) => p.services)
  const totals = monthlyTotals(services)
  const missing = missingPrice(services)
  const dated = projects
    .flatMap((p) => p.services.filter((s) => dueDate(s)).map((s) => ({ p, s, days: daysUntil(dueDate(s), today) })))
    .sort((a, b) => a.days - b.days)
  const due = dated.filter((d) => d.days <= 30)
  const next = dated[0]
  const incomplete = projects.find((p) => missingPrice(p.services) > 0)

  const add = (p: Project) => { store.change((all) => [...all, p]); open(p.id) }
  const create = (title: string) => { if (title.trim()) add({ id: crypto.randomUUID(), name: title.trim(), url: '', services: [], links: [] }) }
  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([serialize(projects)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `visualizer-${today}.json` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const importFile = async (f: File) => {
    const incoming = parseProjects(await f.text())
    if (!incoming) return setNotice('Ce fichier n’est pas un export de Visualizer.')
    setNotice('')
    store.changeWithUndo(`${incoming.length} projet(s) importé(s)`, (all) => {
      const ids = new Set(incoming.map((p) => p.id))
      return [...all.filter((p) => !ids.has(p.id)), ...incoming]
    })
  }

  return (
    <>
      <Header title={<h1>Visualizer</h1>} onHome={showLanding} homeLabel="Page de présentation">
        <button className="to-landing" onClick={showLanding} aria-label="Présentation"><House size={18} aria-hidden="true" /><span>Présentation</span></button>
        {projects.length > 0 && <button onClick={() => open('vue')} aria-label="Vue d’ensemble"><Network size={18} aria-hidden="true" /><span>Vue d’ensemble</span></button>}
        <button onClick={() => setConnect(true)} aria-label="Connexions"><Plug size={18} aria-hidden="true" /><span>Connexions</span></button>
        <Menu>
          <button onClick={() => file.current?.click()}><Upload size={18} aria-hidden="true" />Importer un fichier</button>
          <button onClick={exportFile} disabled={!projects.length}><Download size={18} aria-hidden="true" />Exporter mes projets</button>
        </Menu>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = '' }} />
      </Header>
    <main className="home">

      {!projects.length && <Start onGithub={() => setGithub(true)} onConnect={() => setConnect(true)} onCreate={create} onExample={add} />}

      {projects.length > 0 && (
        <section className="summary" aria-label="Résumé">
          <div className="total">
            <p>À payer par mois</p>
            <strong>{missing > 0 && !Object.keys(totals).length ? 'À renseigner' : formatTotals(totals)}</strong>
            <p>{Object.keys(totals).length > 0 ? `Soit ${formatTotals(totals, 12)} par an` : 'Tous projets confondus'}</p>
          </div>
          {next ? (
            <button onClick={() => open(next.p.id)}><span>Prochaine échéance</span><b>{next.s.name || next.s.provider || next.s.kind}</b><span className={next.days < 0 ? 'late' : ''}>{formatDate(dueDate(next.s))}, {dueLabel(next.days)}</span></button>
          ) : <div><span>Prochaine échéance</span><b>Aucune date</b><span>Ajoute une date de renouvellement à un service.</span></div>}
          {incomplete ? (
            <button onClick={() => open(incomplete.id)}><span>Prix à compléter</span><b>{missing} service{missing > 1 ? 's' : ''}</b><span>Non compté{missing > 1 ? 's' : ''} dans le total. Commencer par {incomplete.name}</span></button>
          ) : <div><span>Prix à compléter</span><b>Tout est rempli</b><span>Le total compte tous tes services.</span></div>}
        </section>
      )}

      {due.length > 0 && (
        <section>
          <h2>Échéances sous 30 jours</h2>
          <ul className="due">
            {due.map(({ p, s, days }) => (
              <li key={s.id}><button onClick={() => open(p.id)}>
                <ServiceIcon provider={s.provider} kind={s.kind} size={26} />
                <span><b>{s.name || s.provider || s.kind}</b><small>{p.name}{s.provider && ` · ${s.provider}`}</small></span>
                <span className={days < 0 ? 'late' : ''}><b>{s.cycle === 'free' ? 'Fin de l’offre gratuite' : s.price === null ? 'Prix à renseigner' : money(s.price, s.currency)}</b><small>{formatDate(dueDate(s))}, {dueLabel(days)}</small></span>
              </button></li>
            ))}
          </ul>
        </section>
      )}

      {projects.length > 0 && <section>
        <div className="projects-head">
          <h2>Projets <small>{projects.length}</small></h2>
          <form className="add" onSubmit={(e) => { e.preventDefault(); create(name) }}>
            <input aria-label="Nom du projet" placeholder="Nom du nouveau projet" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="primary" disabled={!name.trim()}>Ajouter</button>
            <button type="button" onClick={() => setGithub(true)}>Importer depuis GitHub</button>
          </form>
        </div>
        <ul className="projects">
          {projects.map((p) => {
            const providers = [...new Set(p.services.map((s) => s.provider).filter(Boolean))]
            return (
              <li key={p.id}><button onClick={() => open(p.id)}>
                <Mini project={p} />
                <b>{p.name}</b>
                <span>{providers.join(', ') || (p.services.length ? 'Services à préciser' : 'Aucun service')}</span>
                <em>{monthlyLabel(p.services)}</em>
              </button></li>
            )
          })}
        </ul>
      </section>}
      {connect && <ConnectDialog onGithub={() => { setConnect(false); setGithub(true) }} projects={projects} onClose={() => setConnect(false)} onApply={(next, n) => { store.changeWithUndo(`${n} élément${n > 1 ? 's' : ''} mis à jour`, () => next); setConnect(false) }} />}
      {github && <GitHubDialog projects={projects} onClose={() => setGithub(false)} onCreate={(p) => { if (projects.some((x) => x.id === p.id)) store.changeWithUndo(`« ${p.name} » complété`, (all) => all.map((x) => (x.id === p.id ? p : x))); else store.change((all) => [...all, p]); setGithub(false); open(p.id) }} />}
      {ON_SITE && (
        <footer className="about">
          <details><summary>Confidentialité</summary>
            <Privacy />
          </details>
          <a href={SOURCE_CODE} target="_blank" rel="noreferrer">Code source et version à lancer chez toi</a>
        </footer>
      )}
    </main>
    </>
  )
}
