import { Box, CreditCard, Database, Folder, Globe, HardDrive, HardDriveUpload, KeyRound, Link2, Mail, Server, Sparkles, type LucideIcon } from 'lucide-react'
import {
  siAuth0, siClaude, siCursor, siGithubcopilot, siGmail, siGooglegemini, siMistralai, siOpenrouter, siPosthog, siPusher, siBrevo, siClerk, siCloudflare, siContabo, siCloudinary, siDigitalocean, siFirebase, siFlydotio, siGandi, siGithub, siGodaddy, siGooglecloud,
  siHetzner, siHostinger, siMailgun, siMongodb, siMysql, siNamecheap, siNeon, siNetlify, siOvh, siPlanetscale, siPostgresql, siRailway, siRedis, siRender,
  siResend, siSentry, siStripe, siSupabase, siUpstash, siVercel, type SimpleIcon,
} from 'simple-icons'
import type { Kind } from './model'

const BRANDS: [RegExp, SimpleIcon][] = [
  [/vercel/, siVercel], [/netlify/, siNetlify], [/render/, siRender], [/railway/, siRailway], [/^fly/, siFlydotio], [/contabo/, siContabo], [/cloudflare/, siCloudflare],
  [/neon/, siNeon], [/supabase/, siSupabase], [/firebase/, siFirebase], [/mongo/, siMongodb], [/google cloud|^gcp$/, siGooglecloud], [/digital ?ocean/, siDigitalocean],
  [/hetzner/, siHetzner], [/ovh/, siOvh], [/hostinger/, siHostinger], [/namecheap/, siNamecheap], [/copilot/, siGithubcopilot], [/github/, siGithub], [/resend/, siResend], [/stripe/, siStripe],
  [/sentry/, siSentry], [/upstash/, siUpstash], [/redis/, siRedis], [/cloudinary/, siCloudinary], [/clerk/, siClerk], [/auth0/, siAuth0], [/anthropic|claude/, siClaude], [/cursor/, siCursor], [/gemini/, siGooglegemini], [/mistral/, siMistralai], [/openrouter/, siOpenrouter], [/posthog/, siPosthog], [/pusher/, siPusher], [/gmail/, siGmail],
  [/mailgun/, siMailgun], [/brevo/, siBrevo], [/planetscale/, siPlanetscale], [/postgres/, siPostgresql], [/mysql/, siMysql], [/godaddy/, siGodaddy], [/gandi/, siGandi],
]
const KIND_ICONS: Record<Kind | 'Projet', LucideIcon> = {
  'Site web': Globe, API: Server, 'Base de données': Database, Domaine: Link2, Stockage: HardDrive, 'E-mail': Mail,
  Authentification: KeyRound, Paiement: CreditCard, IA: Sparkles, Serveur: HardDriveUpload, Autre: Box, Projet: Folder,
}

/** Logo du service s'il est connu, sinon icône du type. S'utilise aussi à l'intérieur d'un SVG, avec x et y. */
export default function ServiceIcon({ provider, kind, size = 24, x, y }: { provider: string; kind: Kind | 'Projet'; size?: number; x?: number; y?: number }) {
  const brand = BRANDS.find(([re]) => re.test(provider.trim().toLowerCase()))?.[1]
  if (brand) return <svg className="icon" viewBox="0 0 24 24" width={size} height={size} x={x} y={y} fill={`#${brand.hex}`} aria-hidden="true"><path d={brand.path} /></svg>
  const Icon = KIND_ICONS[kind]
  return <Icon className="icon" size={size} x={x} y={y} strokeWidth={1.75} aria-hidden="true" />
}
