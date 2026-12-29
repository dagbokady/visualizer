/**
 * Prix publics en dollars par mois, hors consommation, relevés le 29 décembre 2026
 * sur render.com/pricing, vercel.com/pricing et supabase.com/pricing.
 */
const RENDER_WEB: Record<string, number> = {
  '0.5c-512mb': 7, '1c-2g': 25, '2c-4g': 85, '2c-8g': 135, '2c-16g': 200, '4c-8g': 175, '4c-16g': 225, '4c-32g': 350, '8c-16g': 300, '8c-32g': 450, '8c-64g': 1000, '12c-24g': 450, '12c-48g': 800, '12c-96g': 1500,
  // Anciens noms des mêmes machines.
  starter: 7, standard: 25, pro: 85, pro_plus: 175, pro_max: 225, pro_ultra: 450,
}
const RENDER_DB: Record<string, number> = {
  '0.1c-256mb': 6, '0.5c-1g': 19, '1c-2g': 40, '1c-4g': 55, '2c-4g': 75, '2c-8g': 100, '2c-16g': 160, '4c-16g': 200, '4c-32g': 350, '8c-32g': 400, '8c-64g': 750,
  basic_256mb: 6, basic_1gb: 19, basic_4gb: 75,
}
const RENDER_CACHE: Record<string, number> = { '256mb': 10, '1g': 20, '3g': 60, '5g': 100, '10g': 200, '20g': 350, '40g': 600, '50g': 750 }

export const renderPrice = (table: 'web' | 'db' | 'cache', plan = ''): number | undefined => ({ web: RENDER_WEB, db: RENDER_DB, cache: RENDER_CACHE })[table][plan]
export const VERCEL_PRO = 20
export const SUPABASE_PLANS: Record<string, number> = { pro: 25, team: 599 }
/** Les offres payantes de Supabase offrent 10 $ de calcul ; une base « Micro » coûte 10 $. */
export const SUPABASE_CREDIT = 10
export const SUPABASE_MICRO = 10
