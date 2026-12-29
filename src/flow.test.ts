import { expect, it } from 'vitest'
import { flowThrough, touched } from './flow'

const L = (from: string, to: string) => ({ id: `${from}>${to}`, from, to })
const links = [L('site', 'api'), L('api', 'db'), L('api', 'mail'), L('autre', 'x')]

it('amène le flux au bloc puis le fait repartir', () => {
  expect(Object.fromEntries(flowThrough('api', links))).toEqual({ 'site>api': 0, 'api>db': 1, 'api>mail': 1 })
  expect(Object.fromEntries(flowThrough('db', links))).toEqual({ 'site>api': 0, 'api>db': 1 })
  expect([...touched('db', links, flowThrough('db', links))].sort()).toEqual(['api', 'db', 'site'])
})
it('s’arrête sur une boucle ou un bloc isolé', () => {
  expect(flowThrough('a', [L('a', 'b'), L('b', 'a')]).size).toBe(2)
  expect(flowThrough('seul', links).size).toBe(0)
})
