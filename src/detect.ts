import type { Kind } from './model'

export interface Deployment { environment: string; creator: string; url: string }
export interface RepoSnapshot {
  name: string
  homepage: string
  paths: string[]
  files: Record<string, string>
  deployments: Deployment[]
}
export interface Finding {
  key: string
  name: string
  kind: Kind
  provider: string
  /** true : trace de déploiement ou configuration d'hébergeur. false : simple indice dans le code. */
  solid: boolean
  /** Offre gratuite écrite dans la configuration de l'hébergeur. */
  free?: boolean
  /** Plusieurs fournisseurs possibles : le dépôt ne dit pas lequel sert vraiment. */
  choices?: string[]
  evidence: string[]
}
export interface Detection { url: string; findings: Finding[]; links: { from: string; to: string }[] }

const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1)
const IGNORED = /(^|\/)(node_modules|vendor|dist|build|\.next|examples?|fixtures|__tests__|tests?|templates?|docs)\//

const HOST_FILES: [RegExp, string][] = [
  [/^vercel\.json$/, 'Vercel'], [/^netlify\.toml$/, 'Netlify'], [/^render\.ya?ml$/, 'Render'], [/^fly\.toml$/, 'Fly.io'],
  [/^railway\.(json|toml)$/, 'Railway'], [/^wrangler\.(toml|jsonc?)$/, 'Cloudflare'], [/^firebase\.json$/, 'Firebase'], [/^amplify\.ya?ml$/, 'AWS Amplify'],
  [/^(appspec\.ya?ml|apprunner\.yaml|samconfig\.toml|cdk\.json|Dockerrun\.aws\.json)$/, 'AWS'], [/^\.gcloudignore$/, 'Google Cloud'], [/^staticwebapp\.config\.json$/, 'Azure'],
]
const HOST_URLS: [RegExp, string][] = [
  [/\.vercel\.app$/, 'Vercel'], [/\.netlify\.app$/, 'Netlify'], [/\.onrender\.com$/, 'Render'], [/\.railway\.app$/, 'Railway'], [/\.fly\.dev$/, 'Fly.io'],
  [/\.(pages|workers)\.dev$/, 'Cloudflare'], [/\.(web\.app|firebaseapp\.com)$/, 'Firebase'], [/\.github\.io$/, 'GitHub Pages'], [/\.herokuapp\.com$/, 'Heroku'],
  [/\.(amazonaws\.com|amplifyapp\.com|awsapprunner\.com|elasticbeanstalk\.com|cloudfront\.net)$/, 'AWS'], [/\.(run\.app|appspot\.com|cloudfunctions\.net)$/, 'Google Cloud'],
  [/\.(azurewebsites\.net|azurestaticapps\.net|azurecontainerapps\.io|cloudapp\.azure\.com)$/, 'Azure'], [/\.(oraclecloud\.com|oraclecloudapps\.com|customer-oci\.com)$/, 'Oracle Cloud'], [/\.ondigitalocean\.app$/, 'DigitalOcean'],
]
/** Commandes qui déploient vraiment. Docker et Kubernetes sont des outils : seul le cloud qui les fait tourner compte. */
const CLOUD_STEPS: [RegExp, string][] = [
  [/aws-actions\/(amazon-ecs-deploy|aws-cloudformation-github-deploy|aws-lambda-deploy)|\baws (s3 (sync|cp)|ecs update-service|lambda update-function|elasticbeanstalk|cloudformation deploy|eks update-kubeconfig)|\b(sam|cdk) deploy\b/, 'AWS'],
  [/google-github-actions\/(deploy-|get-gke-credentials)|\bgcloud (beta )?(run|app|functions) deploy\b/, 'Google Cloud'],
  [/azure\/(webapps-deploy|static-web-apps-deploy|container-apps-deploy-action|functions-action|aks-set-context)|\baz (webapp|containerapp|functionapp) (up|update|deploy|deployment)\b/i, 'Azure'],
  [/oracle-actions\/(configure-kubectl-oke|run-oci-cli-command)|\boci (compute|ce|container-instances|fn|os) /, 'Oracle Cloud'],
  [/digitalocean\/app_action|\bdoctl (apps|kubernetes|compute)\b/, 'DigitalOcean'],
]
const TERRAFORM: Record<string, string> = { aws: 'AWS', google: 'Google Cloud', azurerm: 'Azure', oci: 'Oracle Cloud', digitalocean: 'DigitalOcean', hcloud: 'Hetzner', ovh: 'OVHcloud', scaleway: 'Scaleway', alicloud: 'Alibaba Cloud', linode: 'Akamai (Linode)', vultr: 'Vultr' }
const CREATORS: [RegExp, string][] = [
  [/^vercel/i, 'Vercel'], [/^netlify/i, 'Netlify'], [/^render/i, 'Render'], [/^railway/i, 'Railway'], [/^cloudflare/i, 'Cloudflare'],
]
const SITE_DEPS = /^(next|nuxt|astro|vite|gatsby|react-scripts|@angular\/core|@sveltejs\/kit|@remix-run\/react)$/
const API_DEPS = /^(express|fastify|@nestjs\/core|hono|koa|@hapi\/hapi|django|flask|fastapi|laravel\/framework|symfony\/framework-bundle)$/
const MOBILE_DEPS = /^(expo|react-native|flutter)$/

interface Rule { key: string; name: string; kind: Kind; provider: string; dep?: RegExp; env?: RegExp }
const RULES: Rule[] = [
  { key: 'neon', name: 'Base de données', kind: 'Base de données', provider: 'Neon', dep: /^@neondatabase\//, env: /^NEON_/ },
  { key: 'supabase', name: 'Supabase', kind: 'Base de données', provider: 'Supabase', dep: /^(@supabase\/.+|supabase)$/, env: /SUPABASE_/ },
  { key: 'firebase', name: 'Firebase', kind: 'Base de données', provider: 'Firebase', dep: /^(firebase|firebase-admin|firebase_core)$/, env: /FIREBASE_/ },
  { key: 'mongo', name: 'Base MongoDB', kind: 'Base de données', provider: '', dep: /^(mongodb|mongoose|pymongo)$/, env: /^MONGO(DB)?_/ },
  { key: 'planetscale', name: 'Base de données', kind: 'Base de données', provider: 'PlanetScale', dep: /^@planetscale\// },
  { key: 'upstash', name: 'Cache Redis', kind: 'Base de données', provider: 'Upstash', dep: /^@upstash\//, env: /^UPSTASH_/ },
  { key: 'redis', name: 'Cache Redis', kind: 'Base de données', provider: '', dep: /^(redis|ioredis)$/, env: /^REDIS_/ },
  { key: 'cloudinary', name: 'Images', kind: 'Stockage', provider: 'Cloudinary', dep: /^(cloudinary|next-cloudinary)$/, env: /CLOUDINARY_/ },
  { key: 'blob', name: 'Fichiers', kind: 'Stockage', provider: 'Vercel', dep: /^@vercel\/blob$/, env: /^BLOB_READ_WRITE_TOKEN$/ },
  { key: 's3', name: 'Fichiers (compatible S3)', kind: 'Stockage', provider: '', dep: /^(@aws-sdk\/client-s3|boto3)$/, env: /^(S3|R2)_/ },
  { key: 'azure-blob', name: 'Fichiers', kind: 'Stockage', provider: 'Azure', dep: /^(@azure\/storage-blob|azure-storage-blob)$/, env: /^AZURE_STORAGE_/ },
  { key: 'gcs', name: 'Fichiers', kind: 'Stockage', provider: 'Google Cloud', dep: /^(@google-cloud\/storage|google-cloud-storage)$/, env: /^GCS_/ },
  { key: 'oci-storage', name: 'Fichiers', kind: 'Stockage', provider: 'Oracle Cloud', dep: /^oci-objectstorage$/, env: /^OCI_(BUCKET|NAMESPACE|STORAGE)/ },
  { key: 'dynamo', name: 'Base DynamoDB', kind: 'Base de données', provider: 'AWS', dep: /^@aws-sdk\/(client|lib)-dynamodb$/, env: /^DYNAMODB_/ },
  { key: 'ses', name: 'E-mails', kind: 'E-mail', provider: 'AWS', dep: /^@aws-sdk\/client-ses(v2)?$/, env: /^(AWS_)?SES_/ },
  { key: 'resend', name: 'E-mails', kind: 'E-mail', provider: 'Resend', dep: /^resend$/, env: /^RESEND_/ },
  { key: 'sendgrid', name: 'E-mails', kind: 'E-mail', provider: 'SendGrid', dep: /^(@sendgrid\/mail|sendgrid)$/, env: /^SENDGRID_/ },
  { key: 'smtp', name: 'E-mails (SMTP)', kind: 'E-mail', provider: '', dep: /^nodemailer$/, env: /^SMTP_/ },
  { key: 'clerk', name: 'Connexion', kind: 'Authentification', provider: 'Clerk', dep: /^@clerk\//, env: /CLERK_/ },
  { key: 'auth0', name: 'Connexion', kind: 'Authentification', provider: 'Auth0', dep: /^(@auth0\/.+|auth0)$/, env: /^AUTH0_/ },
  { key: 'stripe', name: 'Paiement', kind: 'Paiement', provider: 'Stripe', dep: /^(stripe|@stripe\/.+)$/, env: /STRIPE_/ },
  { key: 'paystack', name: 'Paiement', kind: 'Paiement', provider: 'Paystack', dep: /paystack/, env: /PAYSTACK_/ },
  { key: 'cinetpay', name: 'Paiement', kind: 'Paiement', provider: 'CinetPay', dep: /cinetpay/, env: /CINETPAY_/ },
  { key: 'twilio', name: 'SMS', kind: 'Autre', provider: 'Twilio', dep: /^twilio$/, env: /^TWILIO_/ },
  { key: 'r2', name: 'Fichiers', kind: 'Stockage', provider: 'Cloudflare', env: /^(R2_|CF_(BUCKET|ACCESS_KEY|SECRET_ACCESS)|CLOUDFLARE_R2_)/ },
  { key: 'brevo', name: 'E-mails', kind: 'E-mail', provider: 'Brevo', dep: /^(@getbrevo\/brevo|sib-api-v3-sdk)$/, env: /^(BREVO|SENDINBLUE)_/ },
  { key: 'mailjet', name: 'E-mails', kind: 'E-mail', provider: 'Mailjet', dep: /^(node-mailjet|mailjet-rest|mailjet_rest)$/, env: /^MAILJET_/ },
  { key: 'gemini', name: 'API Gemini', kind: 'IA', provider: 'Google Gemini', dep: /^(@google\/genai|@google\/generative-ai|google-genai|google-generativeai|@ai-sdk\/google)$/, env: /^(GEMINI_|GOOGLE_GENERATIVE_AI_)/ },
  { key: 'mistral', name: 'API Mistral', kind: 'IA', provider: 'Mistral AI', dep: /^(@mistralai\/mistralai|mistralai|@ai-sdk\/mistral)$/, env: /^MISTRAL_/ },
  { key: 'openrouter', name: 'API OpenRouter', kind: 'IA', provider: 'OpenRouter', dep: /^@openrouter\//, env: /^OPENROUTER_/ },
  { key: 'groq', name: 'API Groq', kind: 'IA', provider: 'Groq', dep: /^(groq-sdk|groq|@ai-sdk\/groq)$/, env: /^GROQ_/ },
  { key: 'posthog', name: 'Statistiques', kind: 'Autre', provider: 'PostHog', dep: /^posthog(-js|-node)?$/, env: /POSTHOG_/ },
  { key: 'pusher', name: 'Temps réel', kind: 'Autre', provider: 'Pusher', dep: /^pusher(-js)?$/, env: /PUSHER_/ },
  { key: 'openai', name: 'API OpenAI', kind: 'IA', provider: 'OpenAI', dep: /^(openai|@ai-sdk\/openai)$/, env: /^OPENAI_/ },
  { key: 'anthropic', name: 'API Claude', kind: 'IA', provider: 'Anthropic', dep: /^(@anthropic-ai\/sdk|anthropic|@ai-sdk\/anthropic)$/, env: /^ANTHROPIC_/ },
  { key: 'sentry', name: 'Suivi des erreurs', kind: 'Autre', provider: 'Sentry', dep: /^(@sentry\/.+|sentry-sdk)$/, env: /SENTRY_/ },
]
/** Render n'est pas dans la liste des bases : son nom est partout dans render.yaml et ne prouverait rien. */
const HINTS: Record<string, string[]> = { smtp: ['Mailjet', 'Brevo', 'Mailgun', 'SendGrid', 'Gmail', 'Postmark'], sql: ['Neon', 'Supabase', 'Railway', 'Aiven'] }
const GENERIC_DB = { dep: /^(pg|postgres|mysql2?|@prisma\/client|drizzle-orm|typeorm|sequelize|psycopg2?(-binary)?)$/, env: /^(DATABASE_URL|POSTGRES_|DB_HOST)/ }

export const isEnvExample = (p: string) => /^\.env[\w.-]*\.(example|sample|template|dist)$|^(\.env|env)[.-](example|sample|template)$/.test(baseOf(p))
const MANIFEST = /^(package\.json|requirements\.txt|pyproject\.toml|composer\.json|pubspec\.yaml|CNAME|render\.ya?ml|(main|providers?|versions)\.tf)$/

/** Fichiers dont le contenu est utile. Les vrais .env n'en font jamais partie. */
export function filesToRead(paths: string[]): string[] {
  return paths
    .filter((p) => !IGNORED.test(p) && p.split('/').length <= 5)
    .filter((p) => MANIFEST.test(baseOf(p)) || isEnvExample(p) || /^\.github\/workflows\/[^/]+\.ya?ml$/.test(p))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
}

function packages(path: string, text: string): { all: string[]; runtime: string[] } {
  const name = baseOf(path)
  if (name === 'package.json' || name === 'composer.json') {
    try {
      const j = JSON.parse(text)
      const runtime = Object.keys((name === 'composer.json' ? j?.require : j?.dependencies) ?? {})
      return { runtime, all: [...runtime, ...Object.keys(j?.devDependencies ?? {})] }
    } catch { return { all: [], runtime: [] } }
  }
  let names: string[] = []
  if (name === 'requirements.txt') names = text.split('\n').map((l) => l.trim().match(/^[A-Za-z][\w.-]*/)?.[0] ?? '')
  if (name === 'pyproject.toml') names = [...text.matchAll(/^\s*["']?([A-Za-z][\w.-]*)["']?\s*(?:[=<>~!\[,;"']|$)/gm)].map((m) => m[1])
  if (name === 'pubspec.yaml') names = [...text.matchAll(/^ {2}([a-z_][\w]*):/gm)].map((m) => m[1])
  names = names.filter(Boolean).map((n) => n.toLowerCase())
  return { all: names, runtime: names }
}

/** Seulement les noms : les valeurs sont ignorées, au cas où un vrai secret traînerait dans l'exemple. */
const envNames = (text: string) => [...text.matchAll(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=/gm)].map((m) => m[1])

const hostname = (url: string) => { try { const u = new URL(/^https?:/i.test(url) ? url : `https://${url}`); return u.hostname.toLowerCase() } catch { return '' } }
const match = (list: [RegExp, string][], v: string) => list.find(([re]) => re.test(v))?.[1] ?? ''

interface Part { dir: string; kind: Kind | null; provider: string; solid: boolean; free?: boolean; alias?: string; evidence: string[] }

/** render.yaml décrit chaque service et son dossier : on lit ces quelques champs, sans interpréter tout le YAML. */
function renderServices(text: string) {
  const block = text.match(/^services:[^\n]*\n((?:[ \t#-].*\n?|\r?\n)*)/m)?.[1] ?? ''
  const indent = block.match(/^( *)- /m)?.[1]
  if (indent === undefined) return []
  return block.split(new RegExp(`^${indent}- `, 'm')).slice(1).map((s) => {
    const field = (k: string) => s.match(new RegExp(`^(?:${indent}  )?${k}:[ \\t]*["']?([^"'#\\n]+)`, 'm'))?.[1].trim() ?? ''
    return { type: field('type'), name: field('name'), dir: field('rootDir').replace(/^\.?\/+|\/+$|^\.$/g, ''), free: field('plan') === 'free', env: [...s.matchAll(/^\s*- key:[ \t]*["']?([A-Z][A-Z0-9_]*)/gm)].map((m) => m[1]), isStatic: field('runtime') === 'static' || field('env') === 'static' }
  }).filter((s) => /^(web|pserv|static)$/.test(s.type))
}

export function detect(repo: RepoSnapshot): Detection {
  const paths = repo.paths.filter((p) => !IGNORED.test(p))
  const parts = new Map<string, Part>()
  const part = (dir: string) => {
    if (!parts.has(dir)) parts.set(dir, { dir, kind: null, provider: '', solid: false, evidence: [] })
    return parts.get(dir)!
  }

  for (const [path, text] of Object.entries(repo.files)) {
    const { all } = packages(path, text)
    const site = all.find((d) => SITE_DEPS.test(d)), api = all.find((d) => API_DEPS.test(d)), mobile = all.find((d) => MOBILE_DEPS.test(d))
    const found = mobile ?? site ?? api
    if (!found) continue
    const p = part(dirOf(path))
    p.kind ??= mobile ? 'Autre' : site ? 'Site web' : 'API'
    p.evidence.push(`${found} dans ${path}`)
  }
  for (const path of paths) {
    const provider = match(HOST_FILES, baseOf(path))
    if (!provider) continue
    const services = provider === 'Render' ? renderServices(repo.files[path] ?? '') : []
    for (const s of services) {
      const p = part([dirOf(path), s.dir].filter(Boolean).join('/'))
      if (p.provider) continue
      Object.assign(p, { provider, solid: true, free: s.free, alias: s.name, kind: p.kind ?? (s.isStatic || s.type === 'static' ? 'Site web' : 'API') })
      p.evidence.push(path)
    }
    if (services.length) continue
    const p = part(dirOf(path))
    if (!p.provider) { p.provider = provider; p.solid = true }
    p.evidence.push(path)
  }
  // Une configuration à la racine concerne la seule application qui n'a pas encore d'hébergeur.
  const root = parts.get('')
  const others = [...parts.values()].filter((p) => p.dir && !p.provider)
  if (root && !root.kind && others.length === 1) {
    Object.assign(others[0], { provider: root.provider, solid: root.solid })
    others[0].evidence.push(...root.evidence)
    parts.delete('')
  }

  // Déploiements : la trace la plus fiable.
  const urls: string[] = []
  const place = (provider: string, evidence: string, hint: string) => {
    const all = [...parts.values()]
    const free = all.filter((p) => !p.provider && p.kind !== 'Autre')
    const named = all.filter((p) => [p.alias, baseOf(p.dir)].some((n) => n && hint.toLowerCase().includes(n.toLowerCase())))
    const target = named.find((p) => !p.provider || p.provider === provider)
      ?? all.find((p) => p.provider === provider)
      ?? free.find((p) => p.kind === 'Site web') ?? free[0] ?? part(all.length ? `@${provider}` : '')
    target.provider = provider; target.solid = true
    if (!target.evidence.includes(evidence)) target.evidence.push(evidence)
  }
  for (const d of repo.deployments) {
    if (/preview|pull request|\bpr[- ]?\d/i.test(d.environment)) continue
    const provider = match(HOST_URLS, hostname(d.url)) || match(CREATORS, d.creator) || (d.environment === 'github-pages' ? 'GitHub Pages' : '')
    if (!provider) continue
    if (d.url) urls.push(d.url)
    place(provider, `Déploiement GitHub « ${d.environment} »`, d.environment)
  }
  for (const [path, text] of Object.entries(repo.files)) {
    if (path.startsWith('.github/workflows/') && /actions\/deploy-pages|peaceiris\/actions-gh-pages/.test(text)) place('GitHub Pages', path, '')
  }
  const cloud = (provider: string, path: string) => { place(provider, path, ''); const p = parts.get(`@${provider}`); if (p) p.kind = 'Serveur' }
  for (const [path, text] of Object.entries(repo.files)) {
    const code = text.replace(/^\s*#.*$/gm, '')
    if (path.startsWith('.github/workflows/')) for (const [re, provider] of CLOUD_STEPS) if (re.test(code)) cloud(provider, path)
    if (path.endsWith('.tf')) for (const [, name] of code.matchAll(/^\s*provider\s+"(\w+)"/gm)) if (Object.hasOwn(TERRAFORM, name)) cloud(TERRAFORM[name], path)
  }
  const homeHost = hostname(repo.homepage)
  const homeProvider = match(HOST_URLS, homeHost)
  if (homeProvider) place(homeProvider, `Adresse du dépôt : ${homeHost}`, '')

  const findings: Finding[] = [...parts.values()].map((p) => ({
    key: `part:${p.dir}`,
    name: p.dir && !p.dir.startsWith('@') ? baseOf(p.dir) : repo.name,
    kind: p.kind ?? 'Site web', provider: p.provider, solid: p.solid, free: p.free, evidence: [...new Set(p.evidence)],
  }))
  const links: Detection['links'] = []
  const link = (from: string, to: string) => { if (from !== to && !links.some((l) => l.from === from && l.to === to)) links.push({ from, to }) }
  const owner = (path: string) => {
    const dir = dirOf(path)
    const inside = [...parts.keys()].filter((d) => d === '' || dir === d || dir.startsWith(`${d}/`)).sort((a, b) => b.length - a.length)
    return inside.length ? `part:${inside[0]}` : parts.size === 1 ? `part:${[...parts.keys()][0]}` : null
  }
  const addService = (r: Rule, evidence: string, path: string, solid = false) => {
    let f = findings.find((x) => x.key === r.key)
    if (!f) findings.push((f = { key: r.key, name: r.name, kind: r.kind, provider: r.provider, solid, evidence: [] }))
    if (!f.evidence.includes(evidence)) f.evidence.push(evidence)
    const from = owner(path)
    if (from) link(from, r.key)
  }

  const generic: [string, string][] = []
  for (const [path, text] of Object.entries(repo.files)) {
    const env = isEnvExample(path)
    const read = (names: string[], isEnv: boolean, from: string) => {
      for (const n of names) {
        for (const r of RULES) if ((isEnv ? r.env : r.dep)?.test(n)) addService(r, `${n} dans ${path}`, from)
        if ((isEnv ? GENERIC_DB.env : GENERIC_DB.dep).test(n)) generic.push([`${n} dans ${path}`, from])
      }
    }
    read(env ? envNames(text) : packages(path, text).runtime, env, path)
    // render.yaml nomme les variables de chaque service : elles comptent pour le dossier de ce service.
    if (/^render\.ya?ml$/.test(baseOf(path))) for (const s of renderServices(text)) read(s.env, true, [dirOf(path), s.dir, 'render.yaml'].filter(Boolean).join('/'))
    if (/^render\.ya?ml$/.test(baseOf(path)) && /^databases:/m.test(text)) {
      addService({ key: 'render-db', name: 'Base de données', kind: 'Base de données', provider: 'Render' }, `databases dans ${path}`, path, true)
    }
  }
  // Un pilote SQL ne dit pas où est la base : on ne l'ajoute que si rien de plus précis n'est trouvé.
  if (!findings.some((f) => ['neon', 'supabase', 'planetscale', 'render-db'].includes(f.key))) {
    for (const [evidence, path] of generic) addService({ key: 'sql', name: 'Base de données', kind: 'Base de données', provider: '' }, evidence, path)
  }

  for (const [key, names] of Object.entries(HINTS)) {
    const f = findings.find((x) => x.key === key && !x.provider)
    if (!f) continue
    const cited = names.flatMap((n) => Object.entries(repo.files).filter(([p, t]) => (isEnvExample(p) || /render\.ya?ml$/.test(p)) && new RegExp(`\\b${n}\\b`, 'i').test(t)).map(([p]) => [n, p]))
    // Deux noms différents : impossible de savoir lequel est utilisé.
    if (new Set(cited.map(([n]) => n)).size === 1) { f.provider = cited[0][0]; f.evidence.unshift(`${cited[0][0]} cité dans ${cited[0][1]}`) }
  }

  const merge = (into: Finding, gone: Finding[]) => {
    for (const g of gone) {
      findings.splice(findings.indexOf(g), 1)
      into.evidence.push(...g.evidence.filter((e) => !into.evidence.includes(e)))
      const from = links.filter((l) => l.to === g.key).map((l) => l.from)
      for (let i = links.length - 1; i >= 0; i--) if (links[i].to === g.key) links.splice(i, 1)
      for (const f of from) link(f, into.key)
    }
  }
  // R2 se pilote avec la bibliothèque S3 : c'est le même stockage.
  const r2 = findings.find((f) => f.key === 'r2'), s3 = findings.find((f) => f.key === 's3')
  if (r2 && s3) merge(r2, [s3])
  // Plusieurs fournisseurs d'e-mail prévus, un seul bloc : à l'utilisateur de dire lequel sert.
  const mails = findings.filter((f) => f.kind === 'E-mail')
  if (mails.length > 1) {
    const names = [...new Set(mails.map((f) => f.provider || 'SMTP'))]
    merge(mails[0], mails.slice(1))
    Object.assign(mails[0], { name: 'E-mails', provider: names.length === 1 ? names[0] : '', ...(names.length > 1 ? { choices: names } : {}) })
  }

  const sites = findings.filter((f) => f.key.startsWith('part:') && f.kind === 'Site web')
  const apis = findings.filter((f) => f.key.startsWith('part:') && f.kind === 'API')
  if (sites.length === 1 && apis.length === 1) link(sites[0].key, apis[0].key)

  const cname = Object.entries(repo.files).find(([p]) => baseOf(p) === 'CNAME')
  const custom = [[homeHost, 'Adresse du dépôt'], [hostname(cname?.[1].trim() ?? ''), cname?.[0] ?? ''], ...urls.map((u) => [hostname(u), 'Adresse du déploiement'])]
    .find(([h]) => h.includes('.') && !match(HOST_URLS, h) && !/(^|\.)(github|vercel|netlify|render|railway|npmjs|cloudflare)\.com$/.test(h))
  if (custom) {
    findings.push({ key: 'domain', name: custom[0], kind: 'Domaine', provider: '', solid: false, evidence: [`${custom[1]} : ${custom[0]}`] })
    if (sites[0]) link('domain', sites[0].key)
  }
  const url = repo.homepage || (custom ? `https://${custom[0]}` : urls[0] ?? '')
  return { url, findings, links }
}
