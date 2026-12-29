import { GitBranch, Plug } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { exampleProject } from './example'
import IsoScene, { type IsoItem } from './IsoScene'
import { CYCLES, money, type Project } from './model'

/** Première ouverture : trois façons de commencer, et le résultat attendu à côté. */
export default function Start({ onGithub, onConnect, onCreate, onExample }: { onGithub(): void; onConnect(): void; onCreate(name: string): void; onExample(p: Project): void }) {
  const [name, setName] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const example = useMemo(exampleProject, [])
  const items = useMemo<IsoItem[]>(() => example.services.map((s) => ({ id: s.id, title: s.name, subtitle: s.kind === s.name ? '' : s.kind, meta: s.price === null ? 'Gratuit' : `${money(s.price, s.currency)} ${CYCLES[s.cycle]}`, provider: s.provider, kind: s.kind })), [example])
  const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim()) onCreate(name.trim()) }
  return (
    <div className="start">
      <div className="start-ways">
        <h2>Crée ton premier schéma</h2>
        <p className="hint">Choisis un point de départ. Tu pourras tout corriger ensuite.</p>
        <button className="way" onClick={onGithub}><GitBranch size={22} aria-hidden="true" /><span><b>Lire un dépôt GitHub</b><small>Visualizer trouve les services et les relie. Aucune clé pour un dépôt public.</small></span></button>
        <button className="way" onClick={onConnect}><Plug size={22} aria-hidden="true" /><span><b>Connecter un hébergeur</b><small>Une clé en lecture suffit pour retrouver tes projets.</small></span></button>
        <form className="way" onSubmit={submit}>
          <label htmlFor="first-name"><b>Partir de zéro</b></label>
          <div><input id="first-name" placeholder="Nom du projet" value={name} onChange={(e) => setName(e.target.value)} /><button className="primary" disabled={!name.trim()}>Créer</button></div>
        </form>
      </div>
      <div className="start-preview">
        <div className="start-stage"><IsoScene items={items} links={example.links} selected={selected} onSelect={setSelected} embedded /></div>
        <div className="start-foot"><span>Voilà ce que tu obtiens</span><button onClick={() => onExample(example)}>Voir un exemple</button></div>
      </div>
    </div>
  )
}
