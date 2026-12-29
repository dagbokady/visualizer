import { useEffect, useRef, useState } from 'react'
import { parseProjects, spreadShared, type Project } from './model'

const KEY = 'visualizer:v1'
export const serialize = (projects: Project[]) => JSON.stringify({ version: 1, projects }, null, 2)

function load(): Project[] {
  const raw = localStorage.getItem(KEY)
  if (!raw) return []
  const parsed = parseProjects(raw)
  // Données illisibles : on les met de côté au lieu de les écraser.
  if (!parsed) localStorage.setItem(`${KEY}:illisible`, raw)
  return parsed ?? []
}

export function useProjects() {
  const [projects, setProjects] = useState(load)
  const [undo, setUndo] = useState<{ label: string; before: Project[] } | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) { first.current = false; return }
    try { localStorage.setItem(KEY, serialize(projects)); setSaveFailed(false) } catch { setSaveFailed(true) }
  }, [projects])

  useEffect(() => {
    const sync = (e: StorageEvent) => {
      const next = e.key === KEY && e.newValue ? parseProjects(e.newValue) : null
      if (next) { setProjects(next); setUndo(null) }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  return {
    projects, saveFailed, undo,
    /** Une modification normale périme l'annulation : la rejouer effacerait la saisie faite depuis. */
    change(fn: (p: Project[]) => Project[]) { setUndo(null); setProjects((old) => spreadShared(old, fn(old))) },
    changeWithUndo(label: string, fn: (p: Project[]) => Project[]) { setUndo({ label, before: projects }); setProjects((old) => spreadShared(old, fn(old))) },
    runUndo() { if (undo) { setProjects(undo.before); setUndo(null) } },
    dismissUndo() { setUndo(null) },
  }
}
