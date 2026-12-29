import { useEffect, useMemo, useRef, useState } from 'react'
import { exampleProject } from './example'
import IsoScene, { type IsoItem } from './IsoScene'
import { CYCLES, money, monthlyLabel, monthlyTotals, formatTotals, type Kind, type Service } from './model'
import Privacy from './Privacy'
import ServiceIcon from './ServiceIcon'
import { SOURCE_CODE } from './site'
import ThemeButton from './theme'
import './landing.css'

const price = (s: Service) => (s.cycle === 'free' || s.price === null ? 'Gratuit' : `${money(s.price, s.currency)} ${CYCLES[s.cycle]}`)

const TAGLINE = 'Tu sais ce qui tourne, où ça tourne, et combien ça te coûte chaque mois.'

const DUE: { name: string; provider: string; kind: Kind; amount: string; when: string }[] = [
  { name: 'atelier-kora.com', provider: 'Namecheap', kind: 'Domaine', amount: '15 $', when: 'dans 9 jours' },
  { name: 'API de réservation', provider: 'Render', kind: 'API', amount: '7 $', when: 'dans 17 jours' },
  { name: 'Base de test', provider: 'Render', kind: 'Base de données', amount: 'Fin de l’offre gratuite', when: 'dans 26 jours' },
]
const FOUND: { file: string; provider: string; kind: Kind; what: string }[] = [
  { file: 'vercel.json', provider: 'Vercel', kind: 'Site web', what: 'Site public' },
  { file: 'render.yaml', provider: 'Render', kind: 'API', what: 'API' },
  { file: 'requirements.txt', provider: 'Sentry', kind: 'Autre', what: 'Suivi des erreurs' },
]
const ONLINE = ['GitHub', 'Vercel']
const LOCAL = ['Render', 'Supabase', 'Neon', 'Cloudflare', 'Namecheap', 'Contabo']

const STEPS = [
  ['Ajoute un projet', 'Donne un dépôt GitHub à lire, colle une clé Vercel, ou écris tes services à la main.'],
  ['Vérifie le résultat', 'Visualizer propose les blocs et les liens trouvés. Tu gardes ce qui est juste.'],
  ['Complète les prix', 'Les prix publics connus sont déjà remplis. Tu ajoutes ceux qui manquent, une seule fois.'],
]
const QUESTIONS = [
  ['C’est vraiment gratuit ?', 'Oui. Il n’y a ni compte à créer, ni carte à donner. Le code est ouvert sous licence AGPL.'],
  ['Où vont mes données ?', 'Elles restent dans ton navigateur. Tu peux les exporter dans un fichier pour les sauvegarder ou changer d’appareil.'],
  ['Et mes clés ?', 'Une clé part uniquement vers le service concerné. Elle n’apparaît jamais dans un export. Par défaut, elle s’efface à la fermeture de l’onglet.'],
  ['Visualizer peut-il modifier mes hébergeurs ?', 'Non, il ne fait que lire. Donne quand même toujours une clé avec les droits les plus limités possible.'],
  ['Pourquoi une version à lancer chez soi ?', 'Render, Supabase, Neon, Cloudflare, Namecheap et Contabo refusent d’être lus depuis un site web. La version locale contourne ce blocage sans que tes clés passent par un serveur à nous.'],
  ['Mon hébergeur n’est pas dans la liste. Je fais comment ?', 'Tu l’ajoutes à la main, avec son nom, son prix et sa date. AWS, Oracle Cloud, Azure ou OVHcloud s’affichent comme les autres.'],
  ['Un rappel est envoyé avant une échéance ?', 'Pas encore. Les échéances des 30 prochains jours s’affichent à l’ouverture de l’application.'],
]

/** Le vrai schéma de l'application, avec le projet d'exemple. */
function Demo() {
  const [selected, setSelected] = useState<string | null>(null)
  const project = useMemo(exampleProject, [])
  const items = useMemo<IsoItem[]>(() => project.services.map((s) => ({ id: s.id, title: s.name, subtitle: s.kind === s.name ? '' : s.kind, meta: price(s), provider: s.provider, kind: s.kind })), [project])
  return (
    <figure className="vt-demo">
      <div className="vt-stage"><IsoScene items={items} links={project.links} selected={selected} onSelect={setSelected} embedded /></div>
      <figcaption>Un vrai schéma, avec un projet d’exemple à {monthlyLabel(project.services)}. Clique sur un bloc pour suivre ses liens.</figcaption>
    </figure>
  )
}

/** Chaque mot prend sa couleur quand il passe la ligne de lecture. */
function Tagline() {
  const box = useRef<HTMLParagraphElement>(null)
  const words = TAGLINE.split(' ')
  const [lit, setLit] = useState(0)
  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      if (!box.current) return
      const r = box.current.getBoundingClientRect(), start = innerHeight * 0.85, end = innerHeight * 0.4
      setLit(Math.round(Math.min(1, Math.max(0, (start - r.top) / (start - end))) * words.length))
    }
    const soon = () => { frame ||= requestAnimationFrame(read) }
    read()
    addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon)
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', soon); removeEventListener('resize', soon) }
  }, [words.length])
  return <p className="vt-tagline" ref={box}>{words.map((w, i) => <span key={i} className={i < lit ? 'on' : ''}>{w} </span>)}</p>
}

export default function Landing() {
  const root = useRef<HTMLDivElement>(null)
  const example = useMemo(exampleProject, [])
  const totals = monthlyTotals(example.services)

  useEffect(() => {
    // La page arrive après le chargement du script : le navigateur n'a pas pu suivre l'ancre lui-même.
    if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView()
    const watch = new IntersectionObserver((seen) => { for (const e of seen) if (e.isIntersecting) { e.target.classList.add('in'); watch.unobserve(e.target) } }, { rootMargin: '0px 0px -10% 0px' })
    root.current!.querySelectorAll('.vt-reveal').forEach((el) => watch.observe(el))
    return () => watch.disconnect()
  }, [])

  return (
    <div className="vt" ref={root} id="accueil">
      <a className="vt-skip" href="#contenu">Aller au contenu</a>
      <header className="vt-bar">
        <a className="vt-brand" href="#accueil"><img src="/icon.svg" alt="" width="24" height="24" />Visualizer</a>
        <nav aria-label="Sections"><a href="#apports">Ce que ça montre</a><a href="#services">Services</a><a href="#questions">Questions</a></nav>
        <ThemeButton />
        <a className="vt-cta small" href="#/">Créer mon schéma</a>
      </header>

      <main id="contenu">
        <section className="vt-hero">
          <h1>Tous tes projets en ligne, <br />sur un seul schéma</h1>
          <p>Visualizer montre où chaque partie est hébergée, ce qu’elle coûte et quand elle se renouvelle.</p>
          <a className="vt-cta" href="#/">Créer mon schéma</a>
          <small>Gratuit, sans compte, code ouvert</small>
          <Demo />
        </section>

        <section className="vt-problem vt-reveal">
          <h2>Un projet, cinq tableaux de bord</h2>
          <p>Le site est chez l’un, l’API chez l’autre, la base ailleurs, et le domaine a été acheté il y a deux ans. Rien ne montre l’ensemble. On s’en rend compte le jour où un nom de domaine expire, ou quand une base oubliée continue d’être facturée.</p>
        </section>

        <div id="apports">
          <section className="vt-row vt-reveal">
            <div><h2>Le vrai total du mois</h2><p>Les prix annuels sont ramenés au mois et un abonnement partagé entre plusieurs projets n’est compté qu’une fois. Les devises restent séparées, sans taux de change inventé.</p></div>
            <div className="vt-panel vt-total"><span>À payer par mois</span><strong>{formatTotals(totals)}</strong><span>Soit {formatTotals(totals, 12)} par an</span>
              <ul>{example.services.filter((s) => s.price).map((s) => <li key={s.id}><ServiceIcon provider={s.provider} kind={s.kind} size={24} /><b>{s.name}</b><span>{price(s)}</span></li>)}</ul></div>
          </section>
          <section className="vt-row flip vt-reveal">
            <div><h2>Les échéances avant la facture</h2><p>Renouvellements, noms de domaine et fins d’offres gratuites des 30 prochains jours sont réunis en haut de l’accueil, du plus proche au plus lointain.</p></div>
            <div className="vt-panel"><ul>{DUE.map((d) => <li key={d.name}><ServiceIcon provider={d.provider} kind={d.kind} size={24} /><b>{d.name}</b><span>{d.amount}<br />{d.when}</span></li>)}</ul></div>
          </section>
          <section className="vt-row vt-reveal">
            <div><h2>Un schéma lu dans ton dépôt</h2><p>Visualizer repère les hébergeurs et les services dans les fichiers de configuration sur GitHub, puis trace les liens. Il ne demande jamais tes vrais fichiers de secrets.</p></div>
            <div className="vt-panel"><ul>{FOUND.map((f) => <li key={f.file}><ServiceIcon provider={f.provider} kind={f.kind} size={24} /><b>{f.what}</b><span>{f.provider}<br />vu dans {f.file}</span></li>)}</ul></div>
          </section>
        </div>

        <section className="vt-moment"><Tagline /></section>

        <section className="vt-steps vt-reveal">
          <h2>Ton premier schéma en trois étapes</h2>
          <ol>{STEPS.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
        </section>

        <section id="services" className="vt-services vt-reveal">
          <h2>Ce qui se lit tout seul</h2>
          <div className="vt-panel">
            <div><h3>Depuis ce site</h3><ul>{ONLINE.map((n) => <li key={n}><ServiceIcon provider={n} kind="Autre" size={24} />{n}</li>)}<li><ServiceIcon provider="" kind="Domaine" size={24} />Dates des domaines</li></ul></div>
            <div><h3>Avec la version locale, en plus</h3><ul>{LOCAL.map((n) => <li key={n}><ServiceIcon provider={n} kind="Autre" size={24} />{n}</li>)}</ul>
              <p>Elle se lance sur ton ordinateur avec Node.js. <a href={`${SOURCE_CODE}#installation`} target="_blank" rel="noreferrer">Voir l’installation</a></p></div>
          </div>
          <p>Tout le reste s’ajoute à la main, en quelques champs.</p>
        </section>

        <section id="questions" className="vt-faq vt-reveal">
          <h2>Questions fréquentes</h2>
          <div>{QUESTIONS.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>

        <section className="vt-end vt-reveal">
          <h2>Mets ton premier projet à plat</h2>
          <p>Sans compte ni carte. Tu peux tout effacer quand tu veux.</p>
          <a className="vt-cta" href="#/">Créer mon schéma</a>
        </section>
      </main>

      <footer className="vt-foot">
        <section id="confidentialite"><h2>Confidentialité</h2><Privacy /></section>
        <nav aria-label="Pied de page"><a href={SOURCE_CODE} target="_blank" rel="noreferrer">Code source</a><a href={`${SOURCE_CODE}/blob/main/LICENSE`} target="_blank" rel="noreferrer">Licence AGPL</a><a href={`${SOURCE_CODE}/issues`} target="_blank" rel="noreferrer">Signaler un problème</a></nav>
        <small>Les logos et les noms des services appartiennent à leurs propriétaires.</small>
      </footer>
    </div>
  )
}
