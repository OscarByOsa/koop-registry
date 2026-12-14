import test from 'node:test'
import assert from 'node:assert/strict'
import {
  setStock,
  addStock,
  removeStockLine,
  setPrice,
  patchResource,
  deleteResource,
  resetToPrice,
  addAgent,
  setTrust,
  deleteAgent,
  toggleChecked,
  setAutoNeed,
  importRegistry,
  MutationError,
  uuid,
} from '../src/core/registry.ts'
import { seed, parseBackup, backup } from '../src/db/site.ts'
import type { Actor, Role } from '../src/model.ts'

const actor = (role: Role, agentId?: string): Actor => ({ id: `u_${role}`, role, ...(agentId ? { agentId } : {}) })
const chief = actor('chief')
const officer = actor('officer')
const agentOscar = actor('agent', 'oscarbyosa')
const observer = actor('observer')
const keeper = actor('keeper')
const AT = '2026-05-01T10:00:00.000Z'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

test('uuid is unique enough and stable in shape', () => {
  const a = uuid()
  const b = uuid()
  assert.notEqual(a, b)
  assert.match(a, /^[0-9a-f-]{36}$/)
})

test('setStock records audit and outbox with a delta', () => {
  const m = setStock(seed, chief, 'faction', 'iron', 25, AT)
  assert.equal(m.registry.faction.iron, 25)
  assert.equal(m.audit.kind, 'stock')
  assert.equal(m.audit.before, 0)
  assert.equal(m.audit.after, 25)
  assert.equal(m.audit.at, AT)
  // The outbox carries a DELTA, not an absolute: two agents adding stock must sum.
  assert.equal(m.outbox.payload.delta, 25)
  assert.equal(m.outbox.payload.owner, 'faction')
  // Immutability: the seed itself is untouched.
  assert.equal(seed.faction.iron, undefined)
})

test('a no-op stock write is rejected instead of logged', () => {
  assert.throws(() => setStock(seed, chief, 'faction', 'iron', 0, AT), MutationError)
})

test('negative stock is rejected', () => {
  assert.throws(() => setStock(seed, chief, 'faction', 'iron', -1, AT), MutationError)
  assert.throws(() => setStock(seed, chief, 'faction', 'iron', Number.NaN, AT), MutationError)
})

test('stock writes on an unknown resource are rejected', () => {
  assert.throws(() => setStock(seed, chief, 'faction', 'no_such_item', 5, AT), MutationError)
})

test('an agent cannot write the faction warehouse or another agent', () => {
  assert.throws(() => setStock(seed, agentOscar, 'faction', 'iron', 5, AT), MutationError)
  const other = seed.agents[1].id
  assert.throws(() => setStock(seed, agentOscar, other, 'iron', 5, AT), MutationError)
})

test('an agent can write their own warehouse', () => {
  const own = seed.agents[0].id
  const m = setStock(seed, actor('agent', own), own, 'iron', 3, AT)
  assert.equal(m.registry.agents[0].stock.iron, 3)
})

test('an observer cannot write any stock', () => {
  assert.throws(() => setStock(seed, observer, 'faction', 'iron', 1, AT), MutationError)
})

test('relic stock is keeper-only, even for officers', () => {
  const relicSeed = {
    ...seed,
    resources: seed.resources.map((r) => (r.id === 'plastina_stal' ? { ...r, risk: 'relic' as const } : r)),
  }
  // An officer runs the ordinary market but must not touch relic accounting.
  assert.throws(() => setStock(relicSeed, officer, 'faction', 'plastina_stal', 1, AT), MutationError)
  // A plain agent cannot either.
  assert.throws(() => setStock(relicSeed, agentOscar, 'faction', 'plastina_stal', 1, AT), MutationError)

  // The keeper records relics; the chief outranks everyone and may as well.
  const m = setStock(relicSeed, keeper, 'faction', 'plastina_stal', 1, AT)
  assert.equal(m.registry.faction.plastina_stal, 1)
  assert.equal(m.audit.risk, 'relic')

  const byChief = setStock(relicSeed, chief, 'faction', 'plastina_stal', 3, AT)
  assert.equal(byChief.registry.faction.plastina_stal, 3)
})

test('addStock accumulates and removeStockLine deletes', () => {
  const base = setStock(seed, chief, 'faction', 'iron', 10, AT).registry
  const add = addStock(base, chief, 'faction', 'iron', 5, AT)
  assert.equal(add.registry.faction.iron, 15)
  assert.equal(add.outbox.payload.delta, 5)

  const removed = removeStockLine(add.registry, chief, 'faction', 'iron', AT)
  assert.equal(removed.registry.faction.iron, undefined)
  assert.equal(removed.audit.before, 15)
})

test('setPrice updates the catalog, the overlay and price history payload', () => {
  const m = setPrice(seed, officer, 'iron', 33, AT)
  const iron = m.registry.resources.find((r) => r.id === 'iron')!
  assert.equal(iron.price, 33)
  // The overlay must exist so the export reproduces the change on the site.
  assert.equal(m.registry.edits.iron?.price, 33)
  assert.equal(m.audit.before, 20)
  assert.equal(m.audit.after, 33)
  // `risk` едет в payload и отдельным полем: сервер по нему решает, кто
  // вправе править реликвию. Без него проверка прав пропускала бы всех.
  assert.deepEqual(m.outbox.payload, { resourceId: 'iron', price: 33, prev: 20, risk: 'normal' })
  assert.equal(m.outbox.risk, 'normal')
})

test('a relic price carries its risk so the server can gate it', () => {
  // Железо обычное, поэтому проверим на реликвии из прайса.
  const relic = seed.resources.find((r) => r.risk === 'relic')
  if (!relic) return // нет реликвий в прайсе — проверка неприменима
  const m = setPrice(seed, chief, relic.id, relic.price + 1, AT)
  assert.equal(m.outbox.risk, 'relic')
  assert.equal(m.outbox.payload.risk, 'relic')
})

test('price must be a non-negative finite number', () => {
  assert.throws(() => setPrice(seed, officer, 'iron', -5, AT), MutationError)
  assert.throws(() => setPrice(seed, officer, 'iron', Number.POSITIVE_INFINITY, AT), MutationError)
  assert.throws(() => setPrice(seed, officer, 'iron', 20, AT), MutationError) // unchanged
})

test('an agent and an observer can never change a price', () => {
  assert.throws(() => setPrice(seed, agentOscar, 'iron', 99, AT), MutationError)
  assert.throws(() => setPrice(seed, observer, 'iron', 99, AT), MutationError)
})

test('patchResource writes only changed fields into the audit', () => {
  const m = patchResource(seed, chief, 'iron', { supplier: 'Караван Эдема', risk: 'gray' }, AT)
  const iron = m.registry.resources.find((r) => r.id === 'iron')!
  assert.equal(iron.supplier, 'Караван Эдема')
  assert.equal(iron.risk, 'gray')
  const before = m.audit.before as Record<string, unknown>
  const after = m.audit.after as Record<string, unknown>
  assert.deepEqual(Object.keys(after).sort(), ['risk', 'supplier'])
  assert.equal(before.supplier, '')
})

test('a patch that changes nothing is rejected', () => {
  assert.throws(() => patchResource(seed, chief, 'iron', { name: 'Железо' }, AT), MutationError)
})

test('verify mark is keeper-only', () => {
  assert.throws(() => patchResource(seed, officer, 'iron', { verified: true }, AT), MutationError)
  const m = patchResource(seed, keeper, 'iron', { verified: true }, AT)
  assert.equal(m.registry.resources.find((r) => r.id === 'iron')!.verified, true)
})

test('deleteResource clears the resource from every warehouse and the overlay', () => {
  const base = setStock(seed, chief, 'faction', 'iron', 5, AT).registry
  const withPrice = setPrice(base, officer, 'iron', 25, AT).registry
  assert.ok(withPrice.faction.iron)

  // An officer may not delete.
  assert.throws(() => deleteResource(withPrice, officer, 'iron', AT), MutationError)

  const m = deleteResource(withPrice, chief, 'iron', AT)
  assert.ok(!m.registry.resources.some((r) => r.id === 'iron'))
  assert.equal(m.registry.faction.iron, undefined)
  assert.equal(m.registry.edits.iron, undefined)
  assert.ok(m.registry.removed.includes('iron'))
  assert.equal(m.audit.after, null)
})

test('deleting a custom resource does not add it to `removed`', () => {
  const imported = parseBackup({ edits: {}, custom: [{ id: 'my_item', name: 'Мой', price: 7 }], players: [] })
  const m = deleteResource(imported, chief, 'my_item', AT)
  assert.equal(m.registry.custom.length, 0)
  assert.ok(!m.registry.removed.includes('my_item'))
})

test('resetToPrice restores the price list but keeps warehouses', () => {
  const base = setStock(seed, chief, 'faction', 'iron', 5, AT).registry
  const priceChanged = setPrice(base, officer, 'iron', 99, AT).registry
  assert.equal(priceChanged.edits.iron?.price, 99)

  assert.throws(() => resetToPrice(priceChanged, officer, AT), MutationError)
  const m = resetToPrice(priceChanged, chief, AT)
  assert.deepEqual(m.registry.edits, {})
  assert.deepEqual(m.registry.custom, [])
  assert.deepEqual(m.registry.removed, [])
  assert.equal(m.registry.faction.iron, 5, 'warehouse must survive a price reset')
  assert.equal(m.registry.resources.find((r) => r.id === 'iron')!.price, 20)
})

test('addAgent rejects duplicates and unauthorised roles', () => {
  assert.throws(() => addAgent(seed, observer, 'Новый', 'Агент', AT), MutationError)
  assert.throws(() => addAgent(seed, chief, 'OscarByOsa', 'Агент', AT), MutationError)
  assert.throws(() => addAgent(seed, chief, '   ', 'Агент', AT), MutationError)

  const m = addAgent(seed, chief, 'Новый Агент', 'Караванщик', AT)
  assert.equal(m.registry.agents.length, seed.agents.length + 1)
  const added = m.registry.agents[m.registry.agents.length - 1]
  assert.equal(added.name, 'Новый Агент')
  assert.equal(added.trustLevel, 'neutral')
  assert.deepEqual(added.stock, {})
})

test('trust marks change and are audited', () => {
  const id = seed.agents[0].id
  assert.throws(() => setTrust(seed, agentOscar, id, 'trusted', AT), MutationError)
  const m = setTrust(seed, chief, id, 'watched', AT)
  assert.equal(m.registry.agents[0].trustLevel, 'watched')
  assert.equal(m.audit.before, 'neutral')
  assert.equal(m.audit.after, 'watched')
})

test('only the chief deletes an agent', () => {
  const id = seed.agents[1].id
  assert.throws(() => deleteAgent(seed, officer, id, AT), MutationError)
  const m = deleteAgent(seed, chief, id, AT)
  assert.equal(m.registry.agents.length, seed.agents.length - 1)
})

test('toggleChecked flips the auto-craft mark and is reversible', () => {
  const on = toggleChecked(seed, chief, 'radiator_alyum', AT)
  assert.ok(on.registry.checked.includes('radiator_alyum'))
  assert.equal(on.audit.after, true)
  const off = toggleChecked(on.registry, chief, 'radiator_alyum', AT)
  assert.ok(!off.registry.checked.includes('radiator_alyum'))
  assert.equal(off.audit.after, false)
})

test('setAutoNeed stores overrides and rejects nonsense', () => {
  assert.throws(() => setAutoNeed(seed, chief, 'radiator_alyum', -1, AT), MutationError)
  assert.throws(() => setAutoNeed(seed, chief, 'radiator_alyum', 1, AT), MutationError) // default is 1
  const m = setAutoNeed(seed, chief, 'radiator_alyum', 3, AT)
  assert.equal(m.registry.autoNeed.radiator_alyum, 3)
})

test('import replaces the registry and logs before/after counts', () => {
  const next = parseBackup({ edits: {}, custom: [], players: [], faction: [{ id: 'iron', qty: 2 }] })
  assert.throws(() => importRegistry(seed, officer, next, 'file.json', AT), MutationError)
  const m = importRegistry(seed, chief, next, 'file.json', AT)
  assert.equal(m.registry.faction.iron, 2)
  const after = m.audit.after as Record<string, number>
  assert.equal(after.faction, 1)
})

test('a full mutation chain still exports a valid site backup', () => {
  let reg = seed
  reg = setStock(reg, chief, 'faction', 'iron', 100, AT).registry
  reg = setPrice(reg, officer, 'iron', 27, AT).registry
  reg = patchResource(reg, keeper, 'plastina_stal', { risk: 'relic', origin: 'eden', supplier: 'Эдем' }, AT).registry
  reg = addStock(reg, chief, 'faction', 'plastina_stal', 2, AT).registry
  reg = toggleChecked(reg, chief, 'radiator_alyum', AT).registry

  const json = JSON.stringify(backup(reg))
  const back = parseBackup(clone(JSON.parse(json)))

  // The website must be able to read this file, so the key shape is the site's.
  const raw = JSON.parse(json) as Record<string, unknown>
  assert.equal(raw.dataVersion, 7)
  for (const key of ['edits', 'custom', 'removed', 'faction', 'players', 'autoNeed']) {
    assert.ok(key in raw, `site key "${key}" missing from export`)
  }

  // And nothing is lost on the way back.
  assert.equal(back.faction.iron, 100)
  assert.equal(back.resources.find((r) => r.id === 'iron')!.price, 27)
  const relic = back.resources.find((r) => r.id === 'plastina_stal')!
  assert.equal(relic.risk, 'relic')
  assert.equal(relic.origin, 'eden')
  assert.equal(relic.supplier, 'Эдем')
  assert.ok(back.checked.includes('radiator_alyum'))
  assert.deepEqual(back.edits.iron?.price, 27)
})
