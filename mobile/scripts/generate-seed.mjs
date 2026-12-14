/**
 * Generates src/db/seed.ts from the website's js/data.js.
 *
 * The website is the source of truth for the price list, auto-craft groups,
 * armor sets, craft grids and default agent stocks. Transcribing that by hand
 * guarantees drift, so we evaluate data.js in a sandbox and emit typed
 * literals. Re-run with: node scripts/generate-seed.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const siteData = resolve(here, '../../koop-site-main/js/data.js')
const outFile = resolve(here, '../src/db/seed.ts')

const source = readFileSync(siteData, 'utf8')

// The site file declares top-level `const`s; wrap so they land on the context.
const sandbox = {}
vm.createContext(sandbox)
vm.runInContext(`${source}\n;globalThis.__out = {CONFIG, TIERS, CATS, CATALOG, ALIASES, AUTO_GROUPS, ARMOR_SETS, CRAFT_ITEMS, CRAFTS, DEFAULT_PLAYERS}`, sandbox, {
  filename: siteData,
})

const d = sandbox.__out
if (!d || !Array.isArray(d.CATALOG)) throw new Error('data.js did not expose CATALOG')

const q = (v) => JSON.stringify(v)
const sorted = (obj) => Object.fromEntries(Object.keys(obj).sort().map((k) => [k, obj[k]]))

const lines = []
const push = (s = '') => lines.push(s)

push('/* eslint-disable */')
push('// GENERATED FILE — do not edit by hand.')
push('// Source: koop-site-main/js/data.js (the website is the source of truth).')
push('// Regenerate: node scripts/generate-seed.mjs')
push('')
push("import type { SeedData, SiteResource } from './site-types'")
push('')

push('/** Website CONFIG, minus DOM-only fields. */')
push('export const SITE_CONFIG = {')
push(`  siteTitle: ${q(d.CONFIG.siteTitle)},`)
push(`  storageKey: ${q(d.CONFIG.storageKey)},`)
push(`  legacyKeys: ${q(d.CONFIG.legacyKeys)},`)
push(`  dataVersion: ${q(d.CONFIG.dataVersion)},`)
push(`  iconDir: ${q(d.CONFIG.iconDir)},`)
push(`  sealPath: ${q(d.CONFIG.sealPath)},`)
push(`  currency: ${q(d.CONFIG.currency)}`)
push('} as const')
push('')

push('/** Rarity sections, in price-list order. */')
push('export const TIERS = [')
for (const t of d.TIERS) {
  push(`  { id: ${q(t.id)}, name: ${q(t.name)}, order: ${t.order}, color: ${q(t.color)}, hint: ${q(t.hint)} },`)
}
push('] as const')
push('')

push('/** Functional resource types. */')
push('export const CATS = ' + q(sorted(d.CATS)) + ' as const')
push('')

push('/** Flat price list exactly as the site ships it. */')
push('export const CATALOG: SiteResource[] = [')
for (const r of d.CATALOG) {
  const parts = [
    `id: ${q(r.id)}`,
    `name: ${q(r.name)}`,
    `price: ${r.price}`,
    `tier: ${q(r.tier)}`,
    `cat: ${q(r.cat)}`,
  ]
  if (r.priceLabel !== null && r.priceLabel !== undefined) parts.push(`priceLabel: ${q(r.priceLabel)}`)
  if (r.note !== null && r.note !== undefined) parts.push(`note: ${q(r.note)}`)
  if (r.out) parts.push('out: true')
  push(`  { ${parts.join(', ')} },`)
}
push(']')
push('')

push('/** Legacy id -> current id, for backups and foreign localStorage. */')
push('export const ALIASES: Record<string, string> = ' + q(sorted(d.ALIASES)) + ' as const')
push('')

push('/** Auto-craft systems; item ids reference the catalog. */')
push('export const AUTO_GROUPS = [')
for (const g of d.AUTO_GROUPS) {
  push(`  { id: ${q(g.id)}, title: ${q(g.title)}, hint: ${q(g.hint)}, items: ${q(g.items)} },`)
}
push('] as const')
push('')

push('/** Tier-5 armor sets; price already includes the 15% assembly fee. */')
push('export const ARMOR_SETS = [')
for (const s of d.ARMOR_SETS) {
  const res = s.resources.map(([id, qty]) => `[${q(id)}, ${qty}]`).join(', ')
  push('  {')
  push(`    id: ${q(s.id)}, title: ${q(s.title)}, price: ${s.price}, accent: ${q(s.accent)},`)
  push(`    resources: [${res}]`)
  push('  },')
}
push('] as const')
push('')

push('/** Non-catalog craft results (badcars / minecraft namespaces). */')
push('export const CRAFT_ITEMS: Record<string, string> = ' + q(sorted(d.CRAFT_ITEMS)) + ' as const')
push('')

push('/** Craft grids: three rows of three, " " = empty slot. */')
push('export const CRAFTS = [')
for (const c of d.CRAFTS) {
  push('  {')
  push(`    id: ${q(c.id)}, item: ${q(c.item)}, count: ${c.count},`)
  push(`    pattern: ${q(c.pattern)},`)
  push(`    key: ${q(sorted(c.key))}`)
  push('  },')
}
push('] as const')
push('')

push('/** Default agent warehouses shipped with the site. */')
push('export const DEFAULT_AGENTS = [')
for (const p of d.DEFAULT_PLAYERS) {
  const items = p.items.map((it) => `{ id: ${q(it.id)}, qty: ${it.qty} }`).join(', ')
  push('  {')
  push(`    name: ${q(p.player)},`)
  push(`    role: ${q(p.role)},`)
  push(`    items: [${items}]`)
  push('  },')
}
push('] as const')
push('')

push('export const SEED: SeedData = {')
push('  site: SITE_CONFIG,')
push('  tiers: TIERS,')
push('  cats: CATS,')
push('  catalog: CATALOG,')
push('  aliases: ALIASES,')
push('  autoGroups: AUTO_GROUPS,')
push('  armorSets: ARMOR_SETS,')
push('  craftItems: CRAFT_ITEMS,')
push('  crafts: CRAFTS,')
push('  agents: DEFAULT_AGENTS')
push('}')
push('')

mkdirSync(dirname(outFile), { recursive: true })
writeFileSync(outFile, lines.join('\n'), 'utf8')

const catalogCount = d.CATALOG.length
const stockCount = d.DEFAULT_PLAYERS.reduce((s, p) => s + p.items.length, 0)
console.log(`seed.ts written: ${catalogCount} resources, ${d.DEFAULT_PLAYERS.length} agents, ${stockCount} stock rows, ${d.CRAFTS.length} crafts`)
