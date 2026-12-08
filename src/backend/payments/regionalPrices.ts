/**
 * Regional price tiers (owner decision D-A, 2026-12-08: worldwide, purchases only, no ads, lower prices).
 *
 * The catalog prices (`store.json`, `offers.json`, `pass.json`) are the US price. Without ads, lower-income
 * markets are carried by lower prices, so every country has a tier and each tier a multiplier on the US price.
 * The tiers follow the World Bank's income groups (high / upper-middle / lower-middle / low income, as the
 * owner should re-check each July when the groups are revised); a country not listed is tier A (full price).
 *
 * Used by the web checkout (`server/payments/paddle.ts`: one country override per product and tier) and by
 * `npm run prices:regional`, which writes the table the owner enters in App Store Connect and the Play Console
 * (`docs/store/REGIONAL_PRICES.md`). The stores keep their own price points; the table gives the nearest one.
 */

export type PriceTier = 'A' | 'B' | 'C' | 'D';

/** What each tier pays, as a share of the US price. */
export const TIER_MULTIPLIER: Record<PriceTier, number> = { A: 1, B: 0.7, C: 0.5, D: 0.35 };

/** Upper-middle income (tier B). ISO 3166-1 alpha-2. */
const TIER_B = 'AL AM AR AZ BA BR BW BY CN CO CR CU DO DZ EC FJ GA GD GE GQ GT GY ID IQ JM JO KZ LB LC LY MD ME MH MK MU MV MX MY NA PE PY RS RU SR SV TH TM TR TV VC WS XK ZA'.split(' ');
/** Lower-middle income (tier C). */
const TIER_C = 'AO BD BJ BO BT CI CM CG CV DJ EG FM GH HN HT IN IR KE KG KH KI LA LK LS MA MM MN MR NG NI NP PG PH PK PS SB SN ST SZ TJ TL TN TZ UA UZ VN VU ZM ZW'.split(' ');
/** Low income (tier D). */
const TIER_D = 'AF BF BI CD CF ER ET GM GN GW LR MG ML MW MZ NE RW SD SL SO SS SY TD TG UG YE'.split(' ');

const TIERS: ReadonlyMap<string, PriceTier> = new Map([...TIER_B.map((c) => [c, 'B'] as const), ...TIER_C.map((c) => [c, 'C'] as const), ...TIER_D.map((c) => [c, 'D'] as const)]);

/** The tier of a country (alpha-2, any case); A for anything unknown. */
export function tierOf(country: string | null | undefined): PriceTier {
  return (country && TIERS.get(country.trim().toUpperCase())) || 'A';
}

/** Every country listed in tiers B to D, by tier (tier A is everyone else). */
export function countriesByTier(): Record<Exclude<PriceTier, 'A'>, string[]> {
  return { B: [...TIER_B].sort(), C: [...TIER_C].sort(), D: [...TIER_D].sort() };
}

/**
 * A tier's US-dollar price for a catalog price: the multiplier applied, then the nearest price ending in 9
 * cents at or below it (1.49, 2.99, 0.69), never under `floorUsd` and never above the catalog price.
 * Tier A is the catalog price unchanged.
 */
export function tierPrice(usd: number, tier: PriceTier, floorUsd: number): number {
  if (tier === 'A') return usd;
  const raw = usd * TIER_MULTIPLIER[tier];
  const ending9 = Math.floor((raw + 0.01) * 10 + 1e-9) / 10 - 0.01;
  const price = Math.max(floorUsd, ending9 > 0 ? ending9 : floorUsd);
  return Math.min(usd, Math.round(price * 100) / 100);
}

/** The lowest web price the checkout charges: card fees make smaller charges cost more than they bring in. */
export const WEB_FLOOR_USD = 0.99;
/** The lowest store price the table proposes (the App Store's lowest price point is $0.29). */
export const STORE_FLOOR_USD = 0.29;
