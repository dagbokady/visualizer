import { Moon, Sun } from 'lucide-react'
import { useSyncExternalStore } from 'react'

const KEY = 'visualizer:theme'
const isDark = () => document.documentElement.dataset.theme === 'dark'
/** Prévient quand le thème change, par le bouton, l'appareil ou un autre onglet. */
export function onTheme(fn: () => void) {
  const watch = new MutationObserver(fn)
  watch.observe(document.documentElement, { attributeFilter: ['data-theme'] })
  return () => watch.disconnect()
}

/** Tant qu'on n'y touche pas, l'application suit le réglage de l'appareil. */
export default function ThemeButton() {
  const dark = useSyncExternalStore(onTheme, isDark)
  const label = dark ? 'Passer en mode clair' : 'Passer en mode sombre'
  const flip = () => { localStorage.setItem(KEY, dark ? 'light' : 'dark'); window.dispatchEvent(new Event(KEY)) }
  return <button className="square theme" onClick={flip} aria-label={label} title={label}>{dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}</button>
}
