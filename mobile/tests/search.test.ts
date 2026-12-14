import test from 'node:test'
import assert from 'node:assert/strict'
import { norm, filterResources, sortResources, rankSearch, filterAgentBlocks, emptyFilter } from '../src/core/search.ts'
import { seed } from '../src/db/site.ts'
import { CATS } from '../src/db/seed.ts'
import type { Resource } from '../src/model.ts'

const catLabel = (cat: string): string => CATS[cat as keyof typeof CATS] ?? '—'
const all = seed.resources

test('norm lowercases, folds ё and collapses spaces', () => {
  assert.equal(norm('  Винтовочный   Ствол '), 'винтовочный ствол')
  assert.equal(norm('Щёлочь'), 'щелочь')
})

test('search finds by name, id and category label', () => {
  const byName = filterResources(all, { ...emptyFilter, query: 'ствол' }, catLabel)
  assert.ok(byName.length > 0)
  assert.ok(byName.every((r) => /ствол/i.test(r.name) || /ствол/i.test(r.id)))

  const byId = filterResources(all, { ...emptyFilter, query: 'stvol_vintovka' }, catLabel)
  assert.equal(byId[0]?.id, 'stvol_vintovka')

  const byCat = filterResources(all, { ...emptyFilter, query: 'боеприпасы' }, catLabel)
  assert.ok(byCat.length > 0)
  assert.ok(byCat.every((r) => r.cat === 'ammo'))
})

test('search tolerates "heard it" spellings', () => {
  // No spaces: agents type fast in gloves.
  const squashed = filterResources(all, { ...emptyFilter, query: 'винтовочныйствол' }, catLabel)
  assert.ok(squashed.some((r) => r.id === 'stvol_vintovka'), 'squashed query should match')

  // Subsequence: characters in order, gaps allowed.
  const sub = filterResources(all, { ...emptyFilter, query: 'ствл' }, catLabel)
  assert.ok(sub.some((r) => /ствол/i.test(r.name)), 'subsequence should match')

  // ё folding.
  const yo = filterResources(all, { ...emptyFilter, query: 'слежавшийся' }, catLabel)
  assert.ok(yo.length > 0)
})

test('a nonsense query matches nothing', () => {
  assert.equal(filterResources(all, { ...emptyFilter, query: 'zzzqqqxxx' }, catLabel).length, 0)
})

test('hidden resources never appear in the catalog', () => {
  const hidden: Resource[] = all.map((r) => (r.id === 'iron' ? { ...r, hidden: true } : r))
  const res = filterResources(hidden, { ...emptyFilter, query: 'железо' }, catLabel)
  assert.ok(!res.some((r) => r.id === 'iron'))
})

test('filters combine: category + tier + risk', () => {
  const res = filterResources(
    all,
    { ...emptyFilter, cat: 'armor', tiers: ['rare'] },
    catLabel
  )
  assert.ok(res.length > 0)
  assert.ok(res.every((r) => r.cat === 'armor' && r.tier === 'rare'))
})

test('relics-only chip works on its own', () => {
  const relicCatalog: Resource[] = all.map((r) =>
    r.id === 'plastina_stal' ? { ...r, risk: 'relic' as const } : r
  )
  const res = filterResources(relicCatalog, { ...emptyFilter, relicsOnly: true }, catLabel)
  assert.equal(res.length, 1)
  assert.equal(res[0].id, 'plastina_stal')
})

test('sorting: price asc/desc, name, and risk puts relics first', () => {
  const asc = sortResources(all, 'priceAsc')
  for (let i = 1; i < asc.length; i++) assert.ok(asc[i - 1].price <= asc[i].price)

  const desc = sortResources(all, 'priceDesc')
  for (let i = 1; i < desc.length; i++) assert.ok(desc[i - 1].price >= desc[i].price)

  const byName = sortResources(all, 'name')
  assert.equal(byName[0].name.localeCompare(byName[1].name, 'ru') <= 0, true)

  const withRelic: Resource[] = all.map((r) =>
    r.id === 'moneta_sssr' ? { ...r, risk: 'relic' as const } : r
  )
  const byRisk = sortResources(withRelic, 'risk')
  assert.equal(byRisk[0].id, 'moneta_sssr')
})

test('default sort follows price-list order', () => {
  const list = sortResources(all, 'list')
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].order <= list[i].order)
})

test('rankSearch prefers exact, then prefix, then substring', () => {
  const r = rankSearch(all, 'железо')
  assert.equal(r[0].id, 'iron')
})

test('agent block filter matches by agent name or by a resource in their stock', () => {
  const agents = seed.agents
  const byName = filterAgentBlocks(agents, 'oscar', (id) => id)
  assert.equal(byName.length, 1)
  assert.equal(byName[0].name, 'OscarByOsa')

  const byResource = filterAgentBlocks(agents, 'радиатор', (id) =>
    all.find((r) => r.id === id)?.name ?? id
  )
  assert.ok(byResource.some((a) => a.name === 'OscarByOsa'))
  // Agents with an empty warehouse are not matched by a resource query.
  assert.ok(!byResource.some((a) => a.name === 'Clanzlo'))
})
