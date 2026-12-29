import { describe, expect, it } from 'vitest'
import { detect, filesToRead, type RepoSnapshot } from './detect'

const repo = (o: Partial<RepoSnapshot>): RepoSnapshot => {
  const files = o.files ?? {}
  return { name: 'boutique', homepage: '', deployments: [], ...o, files, paths: o.paths ?? Object.keys(files) }
}
const pkg = (...deps: string[]) => JSON.stringify({ dependencies: Object.fromEntries(deps.map((d) => [d, '1'])) })
const get = (r: ReturnType<typeof detect>, key: string) => r.findings.find((f) => f.key === key)

describe('fichiers lus', () => {
  it('ne lit jamais un vrai .env', () => {
    expect(filesToRead(['.env', '.env.local', '.env.production', 'api/.env', '.env.example', 'api/.env.local.example', 'package.json', 'node_modules/x/package.json']))
      .toEqual(['.env.example', 'package.json', 'api/.env.local.example'])
  })
})
describe('détection', () => {
  it('sépare site et API, avec leurs hébergeurs et leurs services', () => {
    const r = detect(repo({
      files: { 'frontend/package.json': pkg('next'), 'backend/package.json': pkg('express', '@neondatabase/serverless', 'pg', 'stripe'), 'backend/render.yaml': 'services: []' },
      deployments: [{ environment: 'Production', creator: 'vercel[bot]', url: 'https://boutique.vercel.app' }],
    }))
    expect(get(r, 'part:frontend')).toMatchObject({ kind: 'Site web', provider: 'Vercel', solid: true })
    expect(get(r, 'part:backend')).toMatchObject({ kind: 'API', provider: 'Render', solid: true })
    expect(get(r, 'neon')).toMatchObject({ provider: 'Neon', solid: false })
    expect(get(r, 'sql')).toBeUndefined()
    expect(r.links).toEqual(expect.arrayContaining([{ from: 'part:frontend', to: 'part:backend' }, { from: 'part:backend', to: 'stripe' }]))
  })
  it('suit rootDir et l’offre gratuite de render.yaml', () => {
    const yaml = '# note\nservices:\n  - type: web\n    name: x-api\n    plan: free # essai\n    rootDir: backend\n    envVars:\n      - key: A\n        value: b\n  - type: web\n    name: x-admin\n    runtime: static\n    rootDir: ./admin/\n'
    const r = detect(repo({
      files: { 'render.yaml': yaml, 'backend/requirements.txt': 'fastapi\n', 'frontend/package.json': pkg('next') },
      paths: ['render.yaml', 'frontend/vercel.json'], deployments: [{ environment: 'main - x-api', creator: 'moi', url: 'https://x-api.onrender.com' }],
    }))
    expect(r.findings.map((f) => [f.key, f.kind, f.provider, !!f.free])).toEqual([
      ['part:backend', 'API', 'Render', true], ['part:frontend', 'Site web', 'Vercel', false], ['part:admin', 'Site web', 'Render', false],
    ])
    expect(get(r, 'part:backend')?.evidence).toContain('Déploiement GitHub « main - x-api »')
  })
  it('ne prétend pas savoir où est une base SQL', () => {
    expect(get(detect(repo({ files: { 'package.json': pkg('next', 'pg') } })), 'sql')?.provider).toBe('')
  })
  it('ignore les prévisualisations', () => {
    expect(get(detect(repo({ files: { 'package.json': pkg('next') }, deployments: [{ environment: 'Preview', creator: 'vercel[bot]', url: '' }] })), 'part:')?.provider).toBe('')
  })
  it('rattache une configuration racine à l’unique application', () => {
    const r = detect(repo({ paths: ['vercel.json', 'web/package.json'], files: { 'web/package.json': pkg('astro') } }))
    expect(r.findings).toHaveLength(1)
    expect(r.findings[0]).toMatchObject({ key: 'part:web', provider: 'Vercel' })
  })
  it('garde deux projets Vercel séparés', () => {
    const d = (n: string) => ({ environment: `Production – ${n}`, creator: 'vercel[bot]', url: `https://${n}.vercel.app` })
    const r = detect(repo({ files: { 'apps/web/package.json': pkg('next'), 'apps/admin/package.json': pkg('next') }, deployments: [d('x-web'), d('x-admin')] }))
    expect(r.findings.map((f) => [f.key, f.provider])).toEqual([['part:apps/web', 'Vercel'], ['part:apps/admin', 'Vercel']])
  })
  it('trouve un domaine personnalisé, pas celui de l’hébergeur', () => {
    expect(get(detect(repo({ homepage: 'https://boutique.ci' })), 'domain')?.name).toBe('boutique.ci')
    expect(get(detect(repo({ homepage: 'https://x.netlify.app' })), 'domain')).toBeUndefined()
  })
  it('reprend un fournisseur cité une seule fois, sans choisir entre deux', () => {
    const env = (t: string) => get(detect(repo({ files: { '.env.example': t } })), 'smtp')?.provider
    expect(env('# envoi par Mailjet\nSMTP_HOST=\n')).toBe('Mailjet')
    expect(env('# Mailjet ou Brevo\nSMTP_HOST=\n')).toBe('')
  })
  it('ne garde pas les valeurs des variables', () => {
    const r = detect(repo({ files: { '.env.example': 'STRIPE_SECRET_KEY=sk_secret_value\n' } }))
    expect(get(r, 'stripe')).toBeDefined()
    expect(JSON.stringify(r)).not.toContain('sk_secret_value')
  })
  it('supporte un package.json cassé et du Python', () => {
    expect(detect(repo({ files: { 'package.json': '{' } })).findings).toEqual([])
    expect(get(detect(repo({ files: { 'requirements.txt': 'fastapi==0.1\npsycopg2-binary>=2\n' } })), 'part:')?.kind).toBe('API')
  })
  it('trouve les clouds, jamais Docker ni Kubernetes', () => {
    const wf = (t: string) => detect(repo({ files: { 'package.json': pkg('express'), '.github/workflows/deploy.yml': t }, paths: ['Dockerfile', 'docker-compose.yml', 'k8s/deployment.yaml', 'package.json'] }))
    const host = (t: string) => get(wf(t), 'part:')?.provider
    expect(host('run: docker push x && kubectl apply -f k8s && helm upgrade x')).toBe('')
    expect(wf('run: kubectl apply -f k8s').findings).toHaveLength(1)
    expect(host('run: aws ecs update-service --cluster x')).toBe('AWS')
    expect(host('uses: google-github-actions/deploy-cloudrun@v2')).toBe('Google Cloud')
    expect(host('uses: azure/webapps-deploy@v3')).toBe('Azure')
    expect(host('uses: oracle-actions/configure-kubectl-oke@v1')).toBe('Oracle Cloud')
    expect(host('# aws ecs update-service')).toBe('')
    const tf = detect(repo({ files: { 'web/package.json': pkg('next'), 'infra/main.tf': 'provider "oci" {}\nprovider "kubernetes" {}\nprovider "docker" {}' }, paths: ['web/vercel.json', 'web/package.json'] }))
    expect(tf.findings.map((f) => [f.kind, f.provider])).toEqual([['Site web', 'Vercel'], ['Serveur', 'Oracle Cloud']])
    expect(get(detect(repo({ homepage: 'https://x.eu-west-1.elasticbeanstalk.com' })), 'domain')).toBeUndefined()
  })
})
