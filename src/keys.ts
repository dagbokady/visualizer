export type KeyName = 'github' | 'render' | 'vercel' | 'supabase' | 'neon' | 'cloudflare' | 'namecheap' | 'contabo'
// Les clés vivent à part des projets : elles n'apparaissent jamais dans un export.
const id = (n: KeyName) => `visualizer:${n}`
export const loadKey = (n: KeyName) => sessionStorage.getItem(id(n)) ?? localStorage.getItem(id(n)) ?? ''
export function forgetKey(n: KeyName) { sessionStorage.removeItem(id(n)); localStorage.removeItem(id(n)) }
export function saveKey(n: KeyName, key: string, remember: boolean) {
  forgetKey(n)
  ;(remember ? localStorage : sessionStorage).setItem(id(n), key)
}

// Plusieurs comptes chez le même hébergeur : une clé par ligne. Chaque clé garde son choix « sur cet appareil » ou non.
const lines = (s: Storage, n: KeyName) => (s.getItem(id(n)) ?? '').split('\n').filter(Boolean)
export const loadKeys = (n: KeyName) => [...new Set([...lines(localStorage, n), ...lines(sessionStorage, n)])]
export function dropKey(n: KeyName, key: string) {
  for (const s of [localStorage, sessionStorage]) {
    const left = lines(s, n).filter((k) => k !== key)
    if (left.length) s.setItem(id(n), left.join('\n')); else s.removeItem(id(n))
  }
}
export function addKey(n: KeyName, key: string, remember: boolean) {
  dropKey(n, key)
  const s = remember ? localStorage : sessionStorage
  s.setItem(id(n), [...lines(s, n), key].join('\n'))
}

/** Vrai si au moins une clé est gardée sur l'appareil. */
export const isKept = (names: KeyName[]) => names.some((n) => localStorage.getItem(id(n)))
/** Le choix vaut pour toutes les clés : on les déplace d'un stockage à l'autre. */
export function keepKeys(names: KeyName[], on: boolean) {
  for (const n of names) {
    const all = loadKeys(n)
    forgetKey(n)
    if (all.length) (on ? localStorage : sessionStorage).setItem(id(n), all.join('\n'))
  }
}
