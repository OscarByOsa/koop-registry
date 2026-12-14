import test from 'node:test'
import assert from 'node:assert/strict'
import {
  indexById,
  stockValue,
  stockPositions,
  relicShare,
  deficit,
  totalQtyAcross,
  recipeFeasible,
  craftCount,
  autoTotals,
  topHolders,
  stockMatrix,
  lineValue,
  priceOf,
} from '../src/core/calc.ts'
import { seed, autoFor, armorFor, craftsFor } from '../src/db/site.ts'
import type { Registry, Stock } from '../src/model.ts'

const index = indexById(seed.resources)

test('stock value sums qty x price and ignores unknown ids', () => {
  const stock: Stock = { moneta_sssr: 10, iron: 2, deleted_resource: 999 }
  // 10*2 + 2*20 + 999*0
  assert.equal(stockValue(index, stock), 60)
  assert.equal(priceOf(index, 'deleted_resource'), 0)
  assert.equal(lineValue(index, 'iron', 3), 60)
})

test('negative and zero quantities do not pollute totals', () => {
  assert.equal(stockValue(index, { iron: -5 }), 0)
  assert.equal(stockPositions({ iron: 0, copper: 3, gold: -1 }), 1)
})

test('relic share separates relics by value and count', () => {
  const registry: Registry = {
    ...seed,
    resources: seed.resources.map((r) =>
      r.id === 'plastina_stal' ? { ...r, risk: 'relic' as const } : r
    ),
  }
  const idx = indexById(registry.resources)
  const stock: Stock = { plastina_stal: 2, iron: 10 }
  const share = relicShare(idx, stock)
  // relics: 2 * 2000 = 4000 ; total 4000 + 10*20 = 4200
  assert.equal(share.value, 4000)
  assert.equal(share.total, 4200)
  assert.equal(share.relicPositions, 1)
  assert.equal(share.positions, 2)
  assert.ok(Math.abs(share.ratio - 4000 / 4200) < 1e-9)
})

test('relic share of an empty warehouse is zero, not NaN', () => {
  const s = relicShare(index, {})
  assert.equal(s.ratio, 0)
  assert.equal(s.total, 0)
})

test('deficit aggregates across faction and agent warehouses', () => {
  const stocks: Stock[] = [{ iron: 5 }, { iron: 7, copper: 2 }]
  const d = deficit(index, stocks, { iron: 20, copper: 2 })
  assert.equal(totalQtyAcross(stocks, 'iron'), 12)
  assert.equal(d.length, 1)
  assert.equal(d[0].id, 'iron')
  assert.equal(d[0].missing, 8)
  assert.equal(d[0].have, 12)
  // Copper is covered exactly, so it is not a deficit.
  assert.ok(!d.some((x) => x.id === 'copper'))
})

test('deficit is ordered by money at risk, not by quantity', () => {
  const d = deficit(index, [], { moneta_sssr: 100, plastina_stal: 2 })
  // 100*2 = 200 vs 2*2000 = 4000
  assert.equal(d[0].id, 'plastina_stal')
})

test('recipe feasibility reports exactly what is missing', () => {
  const need: Stock = { iron: 10, copper: 5 }
  const partial = recipeFeasible({ iron: 4 }, need)
  assert.equal(partial.feasible, false)
  assert.deepEqual(partial.missing, [
    { id: 'iron', qty: 6 },
    { id: 'copper', qty: 5 },
  ])
  assert.equal(recipeFeasible({ iron: 10, copper: 5 }, need).feasible, true)
  // Exact match counts as feasible.
  assert.equal(recipeFeasible({ iron: 10, copper: 5 }, need).missing.length, 0)
})

test('craftCount is limited by the scarcest ingredient', () => {
  // auto needs 1 of everything by default; give 5 radiators and 3 gears
  assert.equal(craftCount({ radiator_alyum: 5, shesternya_stal: 3 }, { radiator_alyum: 1, shesternya_stal: 1 }), 3)
  assert.equal(craftCount({}, { radiator_alyum: 1 }), 0)
  assert.equal(craftCount({ iron: 10 }, {}), 0)
})

test('auto totals count covered positions, matching the site', () => {
  const reg: Registry = { ...seed, faction: {} }
  const recipe = autoFor(reg)
  const totals = autoTotals(recipe.groups)
  assert.equal(totals.positions, 13)
  assert.equal(totals.covered, 0)
  // Every auto position is 1 by default; sum is the sum of prices.
  const expected = Object.keys(recipe.need).reduce((s, id) => s + priceOf(index, id), 0)
  assert.equal(totals.sum, expected)

  const covered = autoTotals(
    autoFor({ ...reg, faction: { radiator_alyum: 1 } }).groups
  )
  assert.equal(covered.covered, 1)
})

test('auto need overrides flow through the recipe', () => {
  const reg: Registry = { ...seed, autoNeed: { radiator_alyum: 0, shesternya_stal: 4 } }
  const recipe = autoFor(reg)
  const radiator = recipe.groups.flatMap((g) => g.lines).find((l) => l.id === 'radiator_alyum')
  const gear = recipe.groups.flatMap((g) => g.lines).find((l) => l.id === 'shesternya_stal')
  assert.equal(radiator?.need, 0)
  assert.equal(gear?.need, 4)
  // A zero-need position is not counted as a required position.
  const totals = autoTotals(recipe.groups)
  assert.equal(totals.positions, 12)
})

test('armor recipes use the site quantities and price', () => {
  const sets = armorFor(seed)
  assert.equal(sets.length, 3)
  assert.equal(sets[0].need.tkan_kevlar, 61)
  assert.equal(sets[0].price, 42000)
  const heavy = sets.find((s) => s.id === 'heavy')!
  assert.equal(heavy.need.zaklepka_stal, 34)
  assert.equal(heavy.need.amort_vstavka, 9)
})

test('craft recipes expose a 3x3 grid with empty slots and external items', () => {
  const list = craftsFor(seed)
  assert.equal(list.length, 6)
  const wrench = list.find((c) => c.id === 'car_wrench')!
  // pattern ["BMB", " M ", " M "] -> middle of row 0 is 'M' = shlak_metall
  assert.equal(wrench.grid[1][0], null)
  assert.equal(wrench.grid[0][1], 'ittems:shlak_metall')
  assert.equal(wrench.grid[0][0], 'ittems:bolt_gaika')
  // bolt_gaika appears twice (B at both ends of row 0) + shlak_metall 3x (M)
  assert.equal(wrench.need.bolt_gaika, 2)
  assert.equal(wrench.need.shlak_metall, 3)
  assert.equal(wrench.external['badcars:car_wrench'], undefined)

  const rail = list.find((c) => c.id === 'rail_layer')!
  // minecraft items are not warehouse resources
  assert.equal(Object.keys(rail.need).length, 0)
  // pattern ["II ", "IRI", " SI"] -> I appears 5 times
  assert.equal(rail.external['minecraft:iron_ingot'], 5)
  assert.equal(rail.external['minecraft:redstone'], 1)
  assert.equal(rail.external['minecraft:stick'], 1)
})

test('top holders ranks agents by quantity', () => {
  const agents = [
    { id: 'a', name: 'A', stock: { iron: 5 } },
    { id: 'b', name: 'B', stock: { iron: 50 } },
    { id: 'c', name: 'C', stock: {} as Stock },
  ]
  const top = topHolders(agents, 'iron')
  assert.deepEqual(top.map((t) => t.agentId), ['b', 'a'])
  assert.equal(top[0].qty, 50)
})

test('stock matrix lists only non-empty cells', () => {
  const agents = [
    { id: 'a', name: 'A', stock: { iron: 5, copper: 0 } },
    { id: 'b', name: 'B', stock: { iron: 1, copper: 2 } },
  ]
  const m = stockMatrix(agents, ['iron', 'copper'])
  assert.deepEqual(m[0].cells, [{ id: 'iron', qty: 5 }])
  assert.equal(m[1].cells.length, 2)
  assert.equal(m[1].total, 2)
})
