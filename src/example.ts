import { tidy } from './layout'
import type { Project, Service } from './model'

/** Un projet inventé, pour comprendre l'application avant de saisir quoi que ce soit. */
export function exampleProject(): Project {
  const s = (o: Partial<Service> & Pick<Service, 'id' | 'name' | 'kind' | 'provider'>): Service => ({ url: '', price: null, currency: 'USD', cycle: 'free', renewsOn: '', anchorDay: null, x: 0, y: 0, ...o })
  const services = [
    s({ id: 'site', name: 'Site public', kind: 'Site web', provider: 'Vercel' }),
    s({ id: 'api', name: 'API', kind: 'API', provider: 'Render', price: 7, cycle: 'monthly' }),
    s({ id: 'base', name: 'Base de données', kind: 'Base de données', provider: 'Neon' }),
    s({ id: 'mail', name: 'E-mails', kind: 'E-mail', provider: 'Resend' }),
    s({ id: 'domaine', name: 'exemple.com', kind: 'Domaine', provider: 'Namecheap', price: 15, cycle: 'yearly' }),
  ]
  const links = [['site', 'api'], ['api', 'base'], ['api', 'mail']].map(([from, to]) => ({ id: `${from}-${to}`, from, to }))
  const ids = new Map(services.map((x) => [x.id, crypto.randomUUID() as string]))
  return {
    id: crypto.randomUUID(), name: 'Exemple', url: '', services: tidy(services, links).map((x) => ({ ...x, id: ids.get(x.id)! })),
    links: links.map((l) => ({ id: crypto.randomUUID(), from: ids.get(l.from)!, to: ids.get(l.to)! })),
  }
}
