import { Background, Controls, Handle, MarkerType, Position, ReactFlow, useNodesState, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { ArrowRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import AutoFrame from './AutoFrame'
import { flowThrough, touched } from './flow'
import EdgeDots from './EdgeDots'
import Header from './Header'
import IsoScene, { type IsoItem } from './IsoScene'
import { FLAT, layout } from './layout'
import { monthlyLabel, type Project, type Service } from './model'
import { ZoneCard, priceLabel, type ZoneNode } from './ProjectView'
import ServiceIcon from './ServiceIcon'
import ViewToggle, { useViewMode } from './ViewToggle'

interface Block { id: string; service: Service; project: Project }

/** Tous les services de tous les projets, avec leurs vrais liens. */
export const gather = (projects: Project[]): { blocks: Block[]; links: { id: string; from: string; to: string }[] } => ({
  blocks: projects.flatMap((project) => project.services.map((service) => ({ id: `${project.id}:${service.id}`, service, project }))),
  links: projects.flatMap((p) => p.links.map((l) => ({ id: `${p.id}:${l.id}`, from: `${p.id}:${l.from}`, to: `${p.id}:${l.to}` }))),
})
const title = (s: Service) => s.name || s.kind

type Card = Node<{ block: Block }, 'card'>
function OverviewCard({ data: { block: b }, selected }: NodeProps<Card>) {
  return (
    <div className={`node${selected ? ' selected' : ''}`}>
      <Handle id="l" type="target" position={Position.Left} isConnectable={false} />
      <Handle id="t" className="quiet" type="target" position={Position.Top} isConnectable={false} />
      <div className="node-head"><ServiceIcon provider={b.service.provider} kind={b.service.kind} size={28} /><div><b>{title(b.service)}</b><span>{b.project.name}</span></div></div>
      <footer><span>{priceLabel(b.service)}</span></footer>
      <Handle id="r" type="source" position={Position.Right} isConnectable={false} />
      <Handle id="b" className="quiet" type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  )
}
const nodeTypes = { card: OverviewCard, zone: ZoneCard }

export default function Overview({ projects, onBack, onOpen }: { projects: Project[]; onBack(): void; onOpen(id: string): void }) {
  const canvas = useRef<HTMLDivElement>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [mode, setMode] = useViewMode()
  const [nodes, setNodes, onNodesChange] = useNodesState<Card | ZoneNode>([])
  const { blocks, links } = useMemo(() => gather(projects), [projects])
  const chosen = blocks.find((b) => b.id === focus)

  const items = useMemo<IsoItem[]>(() => blocks.map((b) => ({
    id: b.id, title: title(b.service), subtitle: b.project.name, meta: priceLabel(b.service), provider: b.service.provider, kind: b.service.kind, lane: b.project.id,
  })), [blocks])
  const plan = useMemo(() => layout(items.map((i) => ({ id: i.id, group: i.provider, lane: i.lane })), links, { ...FLAT, cellY: 150, gapY: 70, solo: true }), [items, links])
  const flow = useMemo(() => (focus ? flowThrough(focus, links) : null), [focus, links])
  const lit = useMemo(() => (focus && flow ? touched(focus, links, flow) : null), [focus, links, flow])

  // On garde le nœud existant : React Flow y range ses mesures.
  useEffect(() => setNodes((old) => [
    ...plan.zones.map((z): ZoneNode => ({
      id: `zone:${z.key}`, type: 'zone', position: { x: z.x0, y: z.y0 - 32 }, width: z.x1 - z.x0, height: z.y1 - z.y0 + 32, zIndex: -1, draggable: false, selectable: false, focusable: false,
      hidden: !!lit && !z.ids.some((i) => lit.has(i)), data: { provider: blocks.find((b) => b.id === z.ids[0])!.service.provider },
    })),
    ...blocks.map((b): Card => {
      const at = plan.at.get(b.id)!
      return { ...(old.find((n) => n.id === b.id) as Card | undefined), id: b.id, type: 'card', selected: b.id === focus, hidden: !!lit && !lit.has(b.id), position: { x: at.x - 115, y: at.y - 58 }, data: { block: b } }
    }),
  ]), [plan, blocks, focus, lit, setNodes])
  const under = (from: string, to: string) => { const a = plan.at.get(from), b = plan.at.get(to); return !!a && !!b && a.x === b.x && b.y > a.y }
  const edges = useMemo<Edge[]>(() => links.map((l) => ({ id: l.id, source: l.from, target: l.to, ...(under(l.from, l.to) ? { sourceHandle: 'b', targetHandle: 't' } : { sourceHandle: 'r', targetHandle: 'l' }), className: 'lit', hidden: !!flow && !flow.has(l.id), markerEnd: { type: MarkerType.ArrowClosed } })), [links, flow, plan])

  return (
    <main className="project">
      <Header onHome={onBack} title={<h1>Vue d’ensemble</h1>}>
        <span className="top-price">{monthlyLabel(projects.flatMap((p) => p.services))}</span>
        <ViewToggle mode={mode} onChange={setMode} />
      </Header>
      <div className="workspace stacked"><div className="canvas" ref={canvas}>
        {mode === '3D' ? <IsoScene items={items} links={links} selected={focus} onSelect={setFocus} /> : <ReactFlow
          nodes={nodes} onNodesChange={onNodesChange} edges={edges} nodeTypes={nodeTypes} nodesDraggable={false} nodesConnectable={false} deleteKeyCode={null} minZoom={0.1}
          onNodeClick={(_, n) => { if (n.type === 'card') setFocus((f) => (f === n.id ? null : n.id)) }} onPaneClick={() => setFocus(null)}
          ariaLabelConfig={{ 'controls.zoomIn.ariaLabel': 'Zoomer', 'controls.zoomOut.ariaLabel': 'Dézoomer', 'controls.fitView.ariaLabel': 'Tout afficher' }}
        >
          <EdgeDots />
          <AutoFrame count={blocks.length} canvas={canvas} />
          <Background /><Controls showInteractive={false} orientation="horizontal" fitViewOptions={{ maxZoom: 1, padding: 0.12 }} />
        </ReactFlow>}
      </div>
        {chosen ? <div className="note chosen"><b>{title(chosen.service)}</b><button onClick={() => onOpen(chosen.project.id)}>Ouvrir {chosen.project.name}<ArrowRight size={16} aria-hidden="true" /></button><button onClick={() => setFocus(null)}>Tout afficher</button></div>
          : <p className="note">Chaque socle est un hébergeur. Clique sur un bloc pour suivre son projet.</p>}
      </div>
    </main>
  )
}
