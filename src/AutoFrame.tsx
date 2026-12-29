import { getViewportForBounds, useNodesInitialized, useReactFlow } from '@xyflow/react'
import { useEffect, type RefObject } from 'react'

/** Recadre à l'ouverture, après un ajout, et quand le panneau change la place disponible. */
export default function AutoFrame({ count, panelOpen = false, canvas }: { count: number; panelOpen?: boolean; canvas: RefObject<HTMLDivElement | null> }) {
  const flow = useReactFlow()
  const ready = useNodesInitialized()
  useEffect(() => {
    const box = canvas.current
    if (!ready || !count || !box) return
    // Les dimensions mesurées sont internes à React Flow : on passe les identifiants, pas nos nœuds.
    const b = flow.getNodesBounds(flow.getNodes().map((n) => n.id))
    const margin = 40
    const bounds = { x: b.x - margin, y: b.y - margin, width: b.width + margin * 2, height: b.height + margin * 2 }
    void flow.setViewport(getViewportForBounds(bounds, box.clientWidth, box.clientHeight, 0.1, 1, 0))
  }, [ready, count, panelOpen, canvas, flow])
  return null
}
