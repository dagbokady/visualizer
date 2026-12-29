import { useState } from 'react'

export type ViewMode = '3D' | '2D'
const KEY = 'visualizer:mode'

export function useViewMode() {
  const [mode, set] = useState<ViewMode>(() => (localStorage.getItem(KEY) === '2D' ? '2D' : '3D'))
  return [mode, (m: ViewMode) => { localStorage.setItem(KEY, m); set(m) }] as const
}
export default function ViewToggle({ mode, onChange }: { mode: ViewMode; onChange(m: ViewMode): void }) {
  return (
    <div className="toggle" role="group" aria-label="Affichage du schéma">
      {(['3D', '2D'] as const).map((m) => <button key={m} aria-pressed={m === mode} onClick={() => onChange(m)}>{m}</button>)}
    </div>
  )
}
