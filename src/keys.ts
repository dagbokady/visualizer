export type KeyName = 'github' | 'render' | 'vercel' | 'supabase' | 'neon' | 'cloudflare' | 'namecheap' | 'contabo'
// Les clés vivent à part des projets : elles n'apparaissent jamais dans un export.
const id = (n: KeyName) => `visualizer:${n}`
export const loadKey = (n: KeyName) => sessionStorage.getItem(id(n)) ?? localStorage.getItem(id(n)) ?? ''
export function forgetKey(n: KeyName) { sessionStorage.removeItem(id(n)); localStorage.removeItem(id(n)) }
export function saveKey(n: KeyName, key: string, remember: boolean) {
  forgetKey(n)
  ;(remember ? localStorage : sessionStorage).setItem(id(n), key)
}
