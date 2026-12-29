// Chargé avant la page, pour qu'elle s'ouvre directement dans la bonne couleur.
(() => {
  const root = document.documentElement, system = matchMedia('(prefers-color-scheme: dark)')
  const apply = () => {
    let chosen = null
    try { chosen = localStorage.getItem('visualizer:theme') } catch { /* stockage bloqué : on suit l'appareil */ }
    const theme = chosen === 'dark' || chosen === 'light' ? chosen : system.matches ? 'dark' : 'light'
    root.dataset.theme = theme
    root.style.colorScheme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#181818' : '#ffffff')
  }
  apply()
  system.addEventListener('change', apply)
  addEventListener('storage', apply)
  addEventListener('visualizer:theme', apply)
})()
