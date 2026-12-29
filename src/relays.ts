const Q = '(\\?[\\w=&%.+-]*)?$', ID = '[\\w-]+'
/** Chaque relais ne connaît que quelques adresses de lecture. Tout le reste est refusé. */
export const RELAYS: Record<string, { base: string; paths: RegExp }> = {
  render: { base: 'https://api.render.com/v1', paths: new RegExp(`^/(services|postgres|key-value)${Q}`) },
  supabase: { base: 'https://api.supabase.com/v1', paths: new RegExp(`^/(projects|organizations/${ID}|projects/${ID}/billing/addons)${Q}`) },
  neon: { base: 'https://console.neon.tech/api/v2', paths: new RegExp(`^/(projects|users/me/organizations)${Q}`) },
  cloudflare: { base: 'https://api.cloudflare.com/client/v4', paths: new RegExp(`^/accounts(/${ID}/(r2/buckets|pages/projects|registrar/registrations))?${Q}`) },
  ci: { base: 'https://rdap.nic.ci', paths: /^\/domain\/[a-z0-9.-]+\.ci$/ },
}
