import { expect, it } from 'vitest'
import { layout, splitBases, tidy } from './layout'

const size = { cellX: 200, cellY: 200, gapX: 100, gapY: 50, pad: 20 }
const L = (from: string, to: string) => ({ id: from + to, from, to })
const nodes = [{ id: 'front', group: 'Vercel' }, { id: 'back', group: 'Render' }, { id: 'db', group: 'render ' }, { id: 'mail', group: '' }, { id: 'x', group: '' }]

it('met dans une même zone les services du même hébergeur, et pas les inconnus', () => {
  const r = layout(nodes, [L('front', 'back'), L('back', 'db'), L('back', 'mail')], size)
  expect(r.zones.map((z) => [z.key, z.ids])).toEqual([['render', ['back', 'db']]])
  const z = r.zones[0]
  for (const id of ['back', 'db']) { const p = r.at.get(id)!; expect(p.x > z.x0 && p.x < z.x1 && p.y > z.y0 && p.y < z.y1).toBe(true) }
  expect(r.at.get('front')!.x).toBeLessThan(z.x0)
  expect(r.at.get('mail')!.x).toBeGreaterThan(z.x1)
})
it('ne superpose rien, même avec une boucle', () => {
  const s = Array.from({ length: 14 }, (_, i) => ({ id: `${i}`, provider: ['A', 'B', '', 'C'][i % 4], x: 0, y: 0 }))
  const links = [...s.slice(1).map((n, i) => L(`${i}`, n.id)), L('13', '0')]
  const t = tidy(s, links)
  for (const a of t) for (const b of t) if (a !== b) expect(Math.abs(a.x - b.x) >= 230 || Math.abs(a.y - b.y) >= 150).toBe(true)
})
it('supporte un schéma vide ou sans lien', () => {
  expect(layout([], [], size).at.size).toBe(0)
  expect(new Set([...layout(nodes, [], size).at.values()].map((p) => `${p.x},${p.y}`)).size).toBe(5)
})
it('garde ensemble les blocs d’un même projet dans la zone d’un hébergeur', () => {
  const r = layout([{ id: 'a1', group: 'Render', lane: 'a' }, { id: 'b1', group: 'Render', lane: 'b' }, { id: 'a2', group: 'Render', lane: 'a' }, { id: 'v', group: 'Vercel', lane: 'a' }], [L('v', 'a1'), L('a1', 'a2')], { ...size, solo: true })
  const at = (i: string) => r.at.get(i)!
  expect(at('a1').x).toBe(at('b1').x)
  expect(at('a1').y).toBeLessThan(at('a2').y)
  expect(at('a2').y).toBeLessThan(at('b1').y)
  expect(r.zones.map((z) => z.key)).toEqual(['vercel', 'render'])
})
it('range en carré les blocs sans lien et aligne les blocs reliés', () => {
  const many = [{ id: 'f', group: 'Vercel', lane: 'a' }, ...Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, group: 'Vercel', lane: `${i}` })), { id: 'b', group: 'Render', lane: 'a' }]
  const r = layout(many, [L('f', 'b')], { ...size, solo: true }), z = r.zones.find((z) => z.key === 'vercel')!
  expect((z.y1 - z.y0) / size.cellY).toBeLessThan(4)
  expect(r.at.get('f')!.y).toBe(r.at.get('b')!.y)
  for (let i = 0; i < 9; i++) expect(r.at.get(`s${i}`)!.x).toBeLessThan(r.at.get('f')!.x)
  expect(new Set([...r.at.values()].map((p) => `${p.x},${p.y}`)).size).toBe(11)
})
it('fait d’un vendeur de domaines un cadre, sauf s’il héberge aussi un bloc', () => {
  const site = { id: 's', provider: 'Vercel', kind: 'Site web' }, nc = { id: 'd', provider: 'NameCheap', kind: 'Domaine' }, vd = { id: 'v', provider: 'vercel', kind: 'Domaine' }
  const r = splitBases([site, nc, vd])
  expect(r.bases).toEqual([{ key: 'namecheap', provider: 'NameCheap', ids: ['d'] }])
  expect(r.rest).toEqual([site, vd])
  expect(splitBases([nc])).toEqual({ bases: [], rest: [nc] })
})
