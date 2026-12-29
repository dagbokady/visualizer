import { Ellipsis } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

/** La même barre sur toutes les pages : le logo ramène à l'accueil, puis le titre, puis les actions. */
export default function Header({ title, onHome, children }: { title: ReactNode; onHome?(): void; children?: ReactNode }) {
  return (
    <header className="top">
      {onHome ? <button className="brand" onClick={onHome} aria-label="Tous les projets" title="Tous les projets"><img src="/icon.svg" alt="" width="28" height="28" /></button>
        : <span className="brand"><img src="/icon.svg" alt="" width="28" height="28" /></span>}
      <div className="top-title">{title}</div>
      <div className="top-actions">{children}</div>
    </header>
  )
}

/** Actions moins fréquentes. Se ferme au clic dehors, avec Échap, ou après un choix. */
export function Menu({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (e: Event) => { if (box.current?.open && !box.current.contains(e.target as Node)) box.current.open = false }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && box.current?.open) { box.current.open = false; box.current.querySelector('summary')?.focus() } }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc) }
  }, [])
  return (
    <details className="menu" ref={box} onClick={(e) => { if ((e.target as Element).closest('.menu-list button')) box.current!.open = false }}>
      <summary aria-label="Plus d’actions" title="Plus d’actions"><Ellipsis size={18} aria-hidden="true" /></summary>
      <div className="menu-list">{children}</div>
    </details>
  )
}
