import { Background, Controls, Handle, MarkerType, Position, ReactFlow, useNodesState, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, Plus, Trash2, WandSparkles } from 'lucide-react'
import AutoFrame from './AutoFrame'
import { flowThrough, touched } from './flow'
import Header, { Menu } from './Header'
import { splitBases, tidy, type Base } from './layout'
import EdgeDots from './EdgeDots'
import IsoScene, { type IsoItem } from './IsoScene'
import { CURRENCIES, CYCLES, KINDS, daysUntil, dueDate, dueLabel, formatDate, isoDay, money, monthlyLabel, nextRenewal, safeUrl, type Cycle, type Currency, type Kind, type Project, type Service } from './model'
import ServiceIcon from './ServiceIcon'
import Shape2D from './Shape'
import ViewToggle, { useViewMode } from './ViewToggle'

const PROVIDERS = ['Vercel', 'Netlify', 'Render', 'Railway', 'Fly.io', 'Cloudflare', 'Neon', 'Supabase', 'Firebase', 'MongoDB Atlas', 'AWS', 'Google Cloud', 'Azure', 'Oracle Cloud', 'DigitalOcean', 'Scaleway', 'Alibaba Cloud', 'Akamai (Linode)', 'Vultr', 'Hetzner', 'OVHcloud', 'Hostinger', 'Namecheap', 'Contabo', 'Anthropic', 'OpenAI', 'Resend', 'Brevo', 'Mailjet', 'Stripe']

type ServiceNode = Node<{ service: Service; today: string }, 'service'>

export const priceLabel = (s: Service) => (s.cycle === 'free' ? 'Gratuit' : s.price === null ? 'Prix à renseigner' : `${s.estimated ? 'Environ ' : ''}${money(s.price, s.currency)} ${CYCLES[s.cycle]}${s.shared ? ', partagé' : ''}`)
export const dueIn = (s: Service, today: string) => (dueDate(s) ? daysUntil(dueDate(s), today) : null)

function ServiceCard({ data: { service: s, today }, selected }: NodeProps<ServiceNode>) {
  const days = dueIn(s, today)
  return (
    <div className={`node${selected ? ' selected' : ''}`}>
      <Handle id="l" type="target" position={Position.Left} />
      <Handle id="t" className="quiet" type="target" position={Position.Top} />
      <div className="node-head"><Shape2D provider={s.provider} kind={s.kind} /><div><b>{s.name || 'Sans nom'}</b><span>{s.provider || 'Hébergeur à préciser'}</span><small>{s.kind}</small></div></div>
      <footer>
        <span>{priceLabel(s)}</span>
        {days !== null && <span className={days < 0 ? 'late' : days <= 7 ? 'soon' : ''}>{days <= 30 ? `${s.cycle === 'free' ? 'Fin de l’offre' : 'Renouvellement'} ${dueLabel(days)}` : `${s.cycle === 'free' ? 'Jusqu’au' : 'Le'} ${formatDate(dueDate(s))}`}</span>}
      </footer>
      <Handle id="r" type="source" position={Position.Right} />
      <Handle id="b" className="quiet" type="source" position={Position.Bottom} />
    </div>
  )
}
export type ZoneNode = Node<{ provider: string }, 'zone'>
export const ZoneCard = ({ data }: NodeProps<ZoneNode>) => <div className="zone"><ServiceIcon provider={data.provider} kind="Autre" size={18} />{data.provider}</div>
export type BaseNode = Node<{ provider: string; domains: { id: string; title: string; detail: string }[]; selected: string | null; onPick(id: string): void }, 'base'>
/** Le grand cadre d'un vendeur de domaines : toute l'architecture repose dessus. */
export const BaseCard = ({ data }: NodeProps<BaseNode>) => (
  <div className="zone base"><ServiceIcon provider={data.provider} kind="Domaine" size={20} />{data.provider || 'Domaine'}
    {data.domains.map((d) => <button key={d.id} className="nodrag nopan" aria-pressed={d.id === data.selected} onClick={() => data.onPick(d.id)}><b>{d.title}</b> {d.detail}</button>)}
  </div>
)
/** Chaque cadre entoure le précédent. */
export const baseNode = (b: Base, i: number, box: { x0: number; y0: number; x1: number; y1: number }, data: Omit<BaseNode['data'], 'provider'>): BaseNode => {
  // L'en-tête doit tenir dans le cadre, même autour d'un seul bloc.
  const sizes = data.domains.map((d) => (d.title.length + d.detail.length) * 7 + 40), pad = 32 + i * 32
  const width = Math.max(box.x1 - box.x0 + pad * 2, Math.max(...sizes) + 40), rows = Math.ceil((b.provider.length * 9 + 70 + sizes.reduce((t, w) => t + w, 0)) / (width - 40))
  const head = (22 + rows * 40) * (i + 1)
  return { id: `base:${b.key}`, type: 'base', position: { x: (box.x0 + box.x1 - width) / 2, y: box.y0 - pad - head + 32 }, width, height: box.y1 - box.y0 + pad * 2 + head - 32, zIndex: -4 - i, draggable: false, selectable: false, focusable: false, data: { provider: b.provider, ...data } }
}
const nodeTypes = { service: ServiceCard, zone: ZoneCard, base: BaseCard }

/** Cases de la vue 2D : seulement si aucun autre bloc ne se trouve dans le rectangle. */
function zonesOf(services: Service[]): ZoneNode[] {
  const groups = new Map<string, Service[]>()
  for (const s of services) { const k = s.provider.trim().toLowerCase(); if (k) groups.set(k, [...(groups.get(k) ?? []), s]) }
  return [...groups].flatMap(([k, g]) => {
    if (g.length < 2) return []
    const x0 = Math.min(...g.map((s) => s.x)) - 16, x1 = Math.max(...g.map((s) => s.x)) + 246, y0 = Math.min(...g.map((s) => s.y)) - 40, y1 = Math.max(...g.map((s) => s.y)) + 156
    if (services.some((s) => !g.includes(s) && s.x + 230 > x0 && s.x < x1 && s.y + 130 > y0 && s.y < y1)) return []
    return [{ id: `zone:${k}`, type: 'zone' as const, position: { x: x0, y: y0 }, width: x1 - x0, height: y1 - y0, zIndex: -3, draggable: false, selectable: false, focusable: false, data: { provider: g[0].provider } }]
  })
}

interface Props {
  project: Project
  onBack(): void
  onDelete(): void
  onChange(fn: (p: Project) => Project): void
  onRemove(label: string, fn: (p: Project) => Project): void
}

export default function ProjectView({ project, onBack, onDelete, onChange, onRemove }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [nodes, setNodes, onNodesChange] = useNodesState<ServiceNode | ZoneNode | BaseNode>([])
  const [mode, setMode] = useViewMode()
  const canvas = useRef<HTMLDivElement>(null)
  const today = isoDay(new Date())
  const selected = project.services.find((s) => s.id === selectedId)
  const site = safeUrl(project.url)

  const { bases, rest } = useMemo(() => splitBases(project.services), [project.services])
  const live = useMemo(() => { const on = new Set(rest.map((s) => s.id)); return project.links.filter((l) => on.has(l.from) && on.has(l.to)) }, [project.links, rest])
  const inBase = bases.some((b) => b.ids.includes(selectedId ?? ''))
  const flow = useMemo(() => (selectedId && !inBase ? flowThrough(selectedId, live) : null), [selectedId, live, inBase])
  const lit = useMemo(() => (selectedId && flow ? touched(selectedId, live, flow) : null), [selectedId, live, flow])

  // On garde le nœud existant : il porte les dimensions mesurées par React Flow.
  useEffect(() => {
    const xs = rest.map((s) => s.x), ys = rest.map((s) => s.y)
    const box = { x0: Math.min(...xs) - 16, x1: Math.max(...xs) + 246, y0: Math.min(...ys) - 40, y1: Math.max(...ys) + 156 }
    const domains = (b: Base) => b.ids.map((id) => project.services.find((s) => s.id === id)!).map((s) => ({ id: s.id, title: s.name || 'Sans nom', detail: priceLabel(s) + (dueDate(s) ? `, ${s.cycle === 'free' ? 'jusqu’au' : 'le'} ${formatDate(dueDate(s))}` : '') }))
    setNodes((old) => [...bases.map((b, i) => baseNode(b, i, box, { domains: domains(b), selected: selectedId, onPick: setSelectedId })), ...zonesOf(rest).map((z) => ({ ...z, hidden: !!lit && !project.services.some((s) => lit.has(s.id) && `zone:${s.provider.trim().toLowerCase()}` === z.id) })), ...rest.map((service): ServiceNode => ({
      ...(old.find((n) => n.id === service.id) as ServiceNode | undefined),
      id: service.id, type: 'service' as const, position: { x: service.x, y: service.y },
      selected: service.id === selectedId, hidden: !!lit && !lit.has(service.id), data: { service, today },
    }))])
  }, [project.services, bases, rest, selectedId, lit, today, setNodes])

  const edges = useMemo<Edge[]>(() => {
    const spot = new Map(project.services.map((s) => [s.id, s]))
    // Deux blocs l'un sous l'autre : le lien descend tout droit au lieu de faire le tour.
    const below = (a?: Service, b?: Service) => !!a && !!b && Math.abs(a.x - b.x) < 120 && b.y > a.y + 100
    return live.map((l) => ({
      id: l.id, source: l.from, target: l.to, ...(below(spot.get(l.from), spot.get(l.to)) ? { sourceHandle: 'b', targetHandle: 't' } : { sourceHandle: 'r', targetHandle: 'l' }), markerEnd: { type: MarkerType.ArrowClosed },
      className: 'lit', hidden: !!flow && !flow.has(l.id),
    }))
  }, [live, project.services, flow])
  const items = useMemo<IsoItem[]>(() => project.services.map((s) => {
    const days = dueIn(s, today)
    return { id: s.id, title: s.name || 'Sans nom', subtitle: [s.kind === 'Autre' || s.kind === s.name ? '' : s.kind, s.provider.trim() ? '' : 'hébergeur à préciser'].filter(Boolean).join(', ').replace(/^h/, 'H'), meta: days !== null && days <= 30 ? `${priceLabel(s)}, ${dueLabel(days)}` : priceLabel(s), alert: days !== null && days < 0, provider: s.provider, kind: s.kind }
  }), [project.services, today])

  const patch = (id: string, change: Partial<Service>) =>
    onChange((p) => ({ ...p, services: p.services.map((s) => (s.id === id ? { ...s, ...change } : s)) }))

  const add = () => {
    const n = project.services.length
    const s: Service = { id: crypto.randomUUID(), name: '', kind: 'Site web', provider: '', url: '', price: null, currency: project.services.at(-1)?.currency ?? 'XOF', cycle: 'monthly', renewsOn: '', anchorDay: null, x: (n % 3) * 290, y: Math.floor(n / 3) * 190 }
    onChange((p) => ({ ...p, services: [...p.services, s] }))
    setSelectedId(s.id)
  }
  const remove = (s: Service) => {
    onRemove(`« ${s.name || s.kind} » supprimé`, (p) => ({ ...p, services: p.services.filter((x) => x.id !== s.id), links: p.links.filter((l) => l.from !== s.id && l.to !== s.id) }))
    setSelectedId(null)
  }
  const link = (from: string, to: string) => {
    if (from === to) return
    onChange((p) => p.links.some((l) => l.from === from && l.to === to) ? p : { ...p, links: [...p.links, { id: crypto.randomUUID(), from, to }] })
  }

  return (
    <main className="project">
      <Header onHome={onBack} title={<input className="title" aria-label="Nom du projet" value={project.name} onChange={(e) => onChange((p) => ({ ...p, name: e.target.value }))} />}>
        <span className="top-price">{monthlyLabel(project.services)}</span>
        {site && <a className="square" href={site} target="_blank" rel="noreferrer" aria-label="Ouvrir le site" title="Ouvrir le site"><ExternalLink size={18} aria-hidden="true" /></a>}
        <ViewToggle mode={mode} onChange={setMode} />
        <Menu>
          <label>Adresse du site<input placeholder="https://…" value={project.url} onChange={(e) => onChange((p) => ({ ...p, url: e.target.value }))} /></label>
          {mode === '2D' && project.services.length > 1 && <button onClick={() => onRemove('Blocs rangés', (p) => ({ ...p, services: tidy(p.services, p.links) }))}><WandSparkles size={18} aria-hidden="true" />Ranger les blocs</button>}
          <button className="danger" onClick={onDelete}><Trash2 size={18} aria-hidden="true" />Supprimer le projet</button>
        </Menu>
        <button className="primary" onClick={add} aria-label="Ajouter un service"><Plus size={18} aria-hidden="true" /><span>Ajouter un service</span></button>
      </Header>
      <div className="workspace">
        <div className="canvas" ref={canvas}>
          {mode === '3D' ? <IsoScene items={items} links={live} selected={selectedId} onSelect={setSelectedId} /> : <ReactFlow
            nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange}
            onNodeClick={(_, n) => { if (n.type === 'service') setSelectedId(n.id) }} onPaneClick={() => setSelectedId(null)}
            onNodeDragStop={(_, n) => patch(n.id, { x: n.position.x, y: n.position.y })}
            onConnect={(c) => link(c.source, c.target)}
            deleteKeyCode={null} minZoom={0.1}
            ariaLabelConfig={{ 'controls.zoomIn.ariaLabel': 'Zoomer', 'controls.zoomOut.ariaLabel': 'Dézoomer', 'controls.fitView.ariaLabel': 'Tout afficher' }}
          >
            <EdgeDots />
            <AutoFrame count={project.services.length} panelOpen={!!selected} canvas={canvas} />
            <Background /><Controls showInteractive={false} orientation="horizontal" fitViewOptions={{ maxZoom: 1, padding: 0.12 }} />
          </ReactFlow>}
          {!project.services.length && <p className="empty">Ajoute un service pour commencer le schéma : le site, l’API, la base de données, le domaine…</p>}
        </div>
        {selected && (
          <Editor
            key={selected.id} service={selected} project={project}
            onPatch={(c) => patch(selected.id, c)} onRemove={() => remove(selected)} onClose={() => setSelectedId(null)}
            onLink={(to) => link(selected.id, to)}
            onUnlink={(id) => onChange((p) => ({ ...p, links: p.links.filter((l) => l.id !== id) }))}
          />
        )}
      </div>
    </main>
  )
}

interface EditorProps {
  service: Service
  project: Project
  onPatch(c: Partial<Service>): void
  onRemove(): void
  onClose(): void
  onLink(to: string): void
  onUnlink(id: string): void
}

function Editor({ service: s, project, onPatch, onRemove, onClose, onLink, onUnlink }: EditorProps) {
  const [price, setPrice] = useState(s.price === null ? '' : String(s.price).replace('.', ','))
  // Relier le bloc à un abonnement partagé peut lui donner un prix.
  useEffect(() => { if (s.shared && s.price !== null) setPrice(String(s.price).replace('.', ',')) }, [s.shared])
  const parsed = Number(price.replace(/\s/g, '').replace(',', '.'))
  const badPrice = price.trim() !== '' && !(Number.isFinite(parsed) && parsed >= 0)
  const console_ = safeUrl(s.url)
  const label = (id: string) => { const x = project.services.find((v) => v.id === id); return x?.name || x?.provider || x?.kind || '' }
  const out = project.links.filter((l) => l.from === s.id)
  const targets = project.services.filter((x) => x.id !== s.id && !out.some((l) => l.to === x.id))

  return (
    <aside className="editor" aria-label="Détails du service">
      <div className="row"><h2 className="with-icon"><ServiceIcon provider={s.provider} kind={s.kind} size={24} />Service</h2><button onClick={onClose}>Fermer</button></div>
      <label>Nom<input autoFocus value={s.name} placeholder="Site public" onChange={(e) => onPatch({ name: e.target.value })} /></label>
      <label>Type<select value={s.kind} onChange={(e) => onPatch({ kind: e.target.value as Kind })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
      <label>Déployé sur<input list="providers" value={s.provider} placeholder="Vercel, Neon, OVHcloud…" onChange={(e) => onPatch({ provider: e.target.value, shared: undefined })} /></label>
      <datalist id="providers">{PROVIDERS.map((p) => <option key={p} value={p} />)}</datalist>
      <label>Facturation<select value={s.cycle} onChange={(e) => onPatch({ cycle: e.target.value as Cycle, estimated: undefined })}><option value="monthly">Tous les mois</option><option value="yearly">Tous les ans</option><option value="free">Gratuit</option></select></label>
      {s.plan && <p className="hint">Offre chez {s.provider} : {s.plan}</p>}
      {s.cycle === 'free' && <label>Fin de l’offre gratuite<input type="date" value={s.expiresOn ?? ''} onChange={(e) => onPatch({ expiresOn: e.target.value || undefined })} /></label>}
      {s.cycle !== 'free' && (
        <>
          <div className="pair">
            <label>Prix<input inputMode="decimal" value={price} aria-invalid={badPrice} onChange={(e) => {
              setPrice(e.target.value)
              const raw = e.target.value.replace(/\s/g, '').replace(',', '.')
              const n = Number(raw)
              onPatch({ price: raw !== '' && Number.isFinite(n) && n >= 0 ? n : null, estimated: undefined })
            }} /></label>
            <label>Devise<select value={s.currency} onChange={(e) => onPatch({ currency: e.target.value as Currency, estimated: undefined })}>{CURRENCIES.map((c) => <option key={c} value={c}>{c === 'XOF' ? 'FCFA' : c}</option>)}</select></label>
          </div>
          {s.estimated && <p className="hint">Prix public de l’offre, hors consommation et taxes. Écris le montant de ta facture s’il est différent.</p>}
          {badPrice && <p className="late">Écris un nombre, par exemple 12,50.</p>}
          <label>Prochain renouvellement<input type="date" value={s.renewsOn} onChange={(e) => onPatch({ renewsOn: e.target.value, anchorDay: e.target.value ? Number(e.target.value.slice(8)) : null })} /></label>
          {s.renewsOn && <button onClick={() => onPatch({ renewsOn: nextRenewal(s.renewsOn, s.cycle, s.anchorDay) })}>Marquer payé, passer à l’échéance suivante</button>}
        </>
      )}
      {s.provider.trim() && <label className="check"><input type="checkbox" checked={!!s.shared} onChange={(e) => onPatch({ shared: e.target.checked ? s.provider.trim().toLowerCase() : undefined })} />Un seul abonnement pour plusieurs projets</label>}
      <label>Lien vers la facturation<input value={s.url} placeholder="https://…" onChange={(e) => onPatch({ url: e.target.value })} /></label>
      {console_ ? <a href={console_} target="_blank" rel="noreferrer">Voir le prix chez {s.provider || 'l’hébergeur'}</a> : s.url.trim() && <p className="late">Ce lien n’est pas valide.</p>}
      <h3>Communique avec</h3>
      {out.map((l) => <div className="row" key={l.id}><span>{label(l.to)}</span><button onClick={() => onUnlink(l.id)} aria-label={`Retirer le lien vers ${label(l.to)}`}>Retirer</button></div>)}
      {targets.length > 0
        ? <select aria-label="Relier à un autre service" value="" onChange={(e) => onLink(e.target.value)}><option value="" disabled>Relier à…</option>{targets.map((t) => <option key={t.id} value={t.id}>{label(t.id)}</option>)}</select>
        : !out.length && <p className="hint">Ajoute un autre service pour les relier.</p>}
      <button className="danger" onClick={onRemove}>Supprimer ce service</button>
    </aside>
  )
}
