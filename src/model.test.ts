import { describe, expect, it } from 'vitest'
import { daysUntil, missingPrice, monthlyLabel, monthlyTotals, nextRenewal, parseProjects, safeUrl, type Service } from './model'

const s = (o: Partial<Service>): Service => ({ id: 'a', name: '', kind: 'API', provider: '', url: '', price: null, currency: 'USD', cycle: 'monthly', renewsOn: '', anchorDay: null, x: 0, y: 0, ...o })

describe('échéances', () => {
  it('garde le 31 après un mois court', () => {
    expect(nextRenewal('2027-01-31', 'monthly', 31)).toBe('2027-02-28')
    expect(nextRenewal('2027-02-28', 'monthly', 31)).toBe('2027-03-31')
  })
  it('passe l’année et gère le 29 février', () => {
    expect(nextRenewal('2026-12-29', 'monthly', 29)).toBe('2027-01-29')
    expect(nextRenewal('2028-02-29', 'yearly', 29)).toBe('2029-02-28')
  })
  it('compte les jours', () => {
    expect(daysUntil('2027-01-01', '2026-12-29')).toBe(3)
    expect(daysUntil('2026-12-28', '2026-12-29')).toBe(-1)
  })
})
describe('totaux', () => {
  it('sépare les devises, ramène l’annuel au mois et ignore le gratuit', () => {
    expect(monthlyTotals([s({ price: 20 }), s({ price: 12, cycle: 'yearly' }), s({ price: 5000, currency: 'XOF' }), s({ price: 9, cycle: 'free' })])).toEqual({ USD: 21, XOF: 5000 })
  })
  it('un prix de zéro n’est pas un prix manquant', () => {
    expect(missingPrice([s({}), s({ price: 0 }), s({ cycle: 'free' })])).toBe(1)
    expect(monthlyLabel([s({})])).toBe('Prix à renseigner')
    expect(monthlyLabel([s({ cycle: 'free' })])).toBe('0 par mois')
  })
})
describe('entrées', () => {
  it('refuse les liens dangereux', () => {
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl('vercel.com/x')).toBe('https://vercel.com/x')
    expect(safeUrl('localhost:3000')).toBe('https://localhost:3000/')
  })
  it('valide un import', () => {
    expect(parseProjects('nope')).toBeNull()
    expect(parseProjects('{"a":1}')).toBeNull()
    const [p] = parseProjects(JSON.stringify({ projects: [{ name: 'X', services: [{ id: '1', price: -4, currency: 'ZZZ', renewsOn: 'hier' }], links: [{ from: '1', to: 'absent' }] }] }))!
    expect(p.services[0]).toMatchObject({ price: null, currency: 'XOF', renewsOn: '' })
    expect(p.links).toEqual([])
  })
})
