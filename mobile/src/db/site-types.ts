/**
 * Types that mirror the website's data shapes EXACTLY.
 *
 * These are deliberately separate from the mobile domain model
 * (`src/model.ts`): the site speaks "tier/cat/priceLabel/out", the app speaks
 * "tier/category/risk/origin". Keeping both vocabularies apart is what makes
 * lossless import/export possible instead of a fuzzy approximation.
 */

/** One row of the site price list (js/data.js `CATALOG`). */
export interface SiteResource {
  id: string
  name: string
  price: number
  tier: string
  cat: string
  /** Present only when the price list shows a range, e.g. "3–4". */
  priceLabel?: string | null
  /** Price comment (wholesale discount, clarification). */
  note?: string | null
  /** True when the position is not in the price list but inherited from old data. */
  out?: boolean
}

export interface SiteTier {
  id: string
  name: string
  order: number
  color: string
  hint: string
}

export interface SiteAutoGroup {
  id: string
  title: string
  hint: string
  items: readonly string[]
}

export interface SiteArmorSet {
  id: string
  title: string
  price: number
  accent: string
  resources: readonly (readonly [string, number])[]
}

export interface SiteCraft {
  id: string
  item: string
  count: number
  pattern: readonly string[]
  key: Record<string, string>
}

export interface SiteAgentSeed {
  name: string
  role: string
  items: readonly { id: string; qty: number }[]
}

/** Everything the website ships as defaults. */
export interface SeedData {
  site: {
    siteTitle: string
    storageKey: string
    legacyKeys: readonly string[]
    dataVersion: number
    iconDir: string
    sealPath: string
    currency: string
  }
  tiers: readonly SiteTier[]
  cats: Record<string, string>
  catalog: SiteResource[]
  aliases: Record<string, string>
  autoGroups: readonly SiteAutoGroup[]
  armorSets: readonly SiteArmorSet[]
  craftItems: Record<string, string>
  crafts: readonly SiteCraft[]
  agents: readonly SiteAgentSeed[]
}

/** `{ id, qty }` row used by the site's stock arrays. */
export interface SiteStockRow {
  id: string
  qty: number
}

/** One agent warehouse in the site's `players` array. */
export interface SitePlayer {
  player: string
  role: string
  items: SiteStockRow[]
  /** Mobile-only, preserved so a restore does not forget who was trusted. */
  reputation?: number
  trustLevel?: 'trusted' | 'neutral' | 'watched'
}

/**
 * Editable overlay the site keeps per resource id.
 *
 * The index signature is deliberate: the app writes its own fields (risk,
 * origin, supplier…) into the same overlay so a backup carries them without
 * the site needing to know about them.
 */
export interface SiteEdit {
  name?: string
  price?: number
  priceLabel?: string | null
  cat?: string
  tier?: string
  note?: string | null
  [mobileField: string]: unknown
}

/**
 * A manually added resource as the site stores it in `custom`.
 *
 * The app extends these entries with its own optional fields (risk, origin,
 * supplier…) so a backup keeps them; the site ignores what it does not know.
 */
export interface SiteCustomResourceEntry extends SiteResource {
  origin?: string
  risk?: string
  supplier?: string
  verified?: boolean
  tags?: string[]
  description?: string
  unit?: string
  hidden?: boolean
}

/**
 * The website's localStorage payload (`koop_site_v7`) and its JSON backup.
 * `dataVersion` is stamped on save and on export.
 */
export interface SiteBackup {
  dataVersion: number
  edits: Record<string, SiteEdit>
  custom: SiteCustomResourceEntry[]
  removed: string[]
  faction: SiteStockRow[]
  players: SitePlayer[]
  autoNeed: Record<string, number>
}

/** Old pre-v7 backup that stored a flat `resources` array. */
export interface LegacySiteBackup {
  resources?: unknown[]
  faction?: unknown
  players?: unknown
}
