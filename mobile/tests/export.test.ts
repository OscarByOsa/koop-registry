import test from 'node:test'
import assert from 'node:assert/strict'
import {
  catalogDoc,
  stockDoc,
  allStocksDoc,
  autoDoc,
  armorDoc,
  relicsDoc,
  deficitDoc,
  auditDoc,
  toSheets,
  sheetName,
  hasContent,
  exportFilename,
  originLabel,
  riskLabel,
  footerNote,
} from '../src/services/export.ts'
import { seed, parseBackup } from '../src/db/site.ts'
import { indexById } from '../src/core/calc.ts'
import type { AuditEntry, Registry } from '../src/model.ts'

const AT = '2026-05-01T10:00:00.000Z'
const index = indexById(seed.resources)

test('catalog doc groups by rarity and keeps the site columns plus lore fields', () => {
  const doc = catalogDoc(seed.resources, AT)
  assert.match(doc.title, /Каталог/)
  assert.ok(doc.seal)
  const tables = doc.sections.filter((s) => s.kind === 'table')
  assert.ok(tables.length > 0)
  const junk = tables.find((t) => t.title.includes('Хлам'))!
  assert.ok(junk.title.includes('поз.'))
  // Every row carries origin and risk — the mobile addition.
  const keys = junk.columns.map((c) => c.key)
  assert.ok(keys.includes('origin'))
  assert.ok(keys.includes('risk'))
  assert.equal(junk.rows.length > 0, true)
  assert.equal(junk.rows[0].length, junk.columns.length)
})

test('a catalog with no resources still produces a valid, empty document', () => {
  const doc = catalogDoc([], AT)
  assert.equal(hasContent(doc), false)
  assert.equal(doc.sections.length, 0)
})

test('stock doc totals match the calculator and show the relic share', () => {
  const stock = { moneta_sssr: 10, iron: 2 }
  const doc = stockDoc(index, 'Склад фракции', stock, AT)
  const stats = doc.sections.find((s) => s.kind === 'stats')!
  assert.ok(stats.kind === 'stats')
  const total = stats.items.find((i) => i.label === 'Стоимость склада')!
  // 10*2 + 2*20 = 60
  assert.match(total.value, /60/)
  const positions = stats.items.find((i) => i.label === 'Позиций')!
  assert.equal(positions.value, '2')

  const table = doc.sections.find((s) => s.kind === 'table')!
  assert.ok(table.kind === 'table')
  assert.equal(table.rows.length, 2)
  assert.deepEqual(table.footer, ['Итого', '', '', '', 60, ''])
})

test('an empty warehouse reports zero without NaN', () => {
  const doc = stockDoc(index, 'Пусто', {}, AT)
  const stats = doc.sections.find((s) => s.kind === 'stats')!
  assert.ok(stats.kind === 'stats')
  assert.match(stats.items.find((i) => i.label === 'Доля реликвий')!.value, /0%/)
})

test('all stocks doc merges the faction and every agent', () => {
  const doc = allStocksDoc(seed, AT)
  assert.match(doc.title, /Склады/)
  // 1 faction + 3 agents = 4 stats sections
  assert.equal(doc.sections.filter((s) => s.kind === 'stats').length, 4)
})

test('auto doc marks covered positions and totals the kit', () => {
  const reg: Registry = { ...seed, faction: { radiator_alyum: 1 } }
  const doc = autoDoc(reg, AT)
  const stats = doc.sections.find((s) => s.kind === 'stats')!
  assert.ok(stats.kind === 'stats')
  assert.match(stats.items.find((i) => i.label === 'Есть на складе')!.value, /1 из 13/)

  const engine = doc.sections.find((s) => s.kind === 'table' && s.title.includes('Двигатель'))!
  assert.ok(engine.kind === 'table')
  assert.equal(engine.rows[0][3], '✓ на складе')
})

test('armor doc prints all three sets with resource cost footers', () => {
  const doc = armorDoc(seed, AT)
  const tables = doc.sections.filter((s) => s.kind === 'table')
  assert.equal(tables.length, 3)
  for (const t of tables) {
    assert.ok(t.kind === 'table')
    assert.ok(t.footer, 'armor tables carry a cost footer')
    assert.match(t.subtitle ?? '', /15%/)
  }
})

test('relic doc lists relics with origin, supplier and verification', () => {
  const relicSeed: Registry = {
    ...seed,
    resources: seed.resources.map((r) =>
      r.id === 'plastina_stal'
        ? { ...r, risk: 'relic' as const, origin: 'eden' as const, supplier: 'Эдем', verified: true }
        : r
    ),
    faction: { plastina_stal: 2 },
  }
  const doc = relicsDoc(relicSeed, AT)
  const table = doc.sections.find((s) => s.kind === 'table')!
  assert.ok(table.kind === 'table')
  assert.equal(table.rows.length, 1)
  const row = table.rows[0]
  assert.equal(row[0], 'Стальная бронеплита')
  assert.equal(row[2], 'Эдем')
  assert.equal(row[3], 'Эдем')
  // 2 on the faction warehouse + 1 already in OscarByOsa's default stock.
  assert.equal(row[4], 3)
  assert.equal(row[5], 'да')
})

test('deficit doc uses the auto recipe and aggregates all warehouses', () => {
  const reg: Registry = { ...seed, faction: {}, agents: seed.agents.map((a) => ({ ...a, stock: {} })) }
  const doc = deficitDoc(reg, AT)
  const table = doc.sections.find((s) => s.kind === 'table')!
  assert.ok(table.kind === 'table')
  // All 13 auto positions are missing.
  assert.equal(table.rows.length, 13)
})

test('audit doc renders before/after values', () => {
  const entries: AuditEntry[] = [
    {
      id: 'a1',
      at: AT,
      actorId: 'u1',
      actorRole: 'officer',
      kind: 'price',
      target: 'Железо',
      targetId: 'iron',
      before: 20,
      after: 33,
      risk: 'normal',
    },
  ]
  const doc = auditDoc(entries, AT)
  const table = doc.sections.find((s) => s.kind === 'table')!
  assert.ok(table.kind === 'table')
  assert.equal(table.rows[0][4], '20')
  assert.equal(table.rows[0][5], '33')
  assert.equal(table.rows[0][6], 'обычный')
})

test('Excel sheets keep every table and give unique, legal names', () => {
  const doc = catalogDoc(seed.resources, AT)
  const sheets = toSheets(doc)
  assert.ok(sheets.length > 0)
  const names = sheets.map((s) => s.name)
  assert.equal(new Set(names).size, names.length, 'sheet names must be unique')
  for (const n of names) {
    assert.ok(n.length <= 31, `"${n}" is too long`)
    assert.ok(!/[[\]:*?/\\]/.test(n), `"${n}" has illegal characters`)
  }
  // Numeric columns are right-sized and the header is present.
  assert.equal(sheets[0].header[0], 'Ресурс')
  assert.equal(sheets[0].rows[0].length, sheets[0].header.length)
})

test('sheetName strips illegal characters and clamps length', () => {
  assert.equal(sheetName('Склад [фракции]: 2026*?/\\'), 'Склад фракции 2026')
  assert.ok(sheetName('x'.repeat(80)).length <= 31)
  assert.equal(sheetName(''), 'Лист')
})

test('filenames are stable and dated', () => {
  assert.equal(exportFilename('catalog', 'pdf', AT), 'koop-catalog-2026-05-01.pdf')
  assert.equal(exportFilename('stocks', 'xlsx', AT), 'koop-stocks-2026-05-01.xlsx')
})

test('lore labels are the product vocabulary', () => {
  assert.equal(originLabel('eden'), 'Эдем')
  assert.equal(originLabel('wasteland'), 'Пустоши')
  assert.equal(originLabel('unknown'), 'неизвестно')
  assert.equal(riskLabel('relic'), 'реликвия')
  assert.equal(riskLabel('gray'), 'серый')
  assert.equal(riskLabel('normal'), 'обычный')
  assert.match(footerNote(), /гайка/)
})

test('an imported registry exports without throwing', () => {
  const imported = parseBackup({ edits: {}, custom: [], players: [], faction: [{ id: 'iron', qty: 3 }] })
  for (const doc of [
    catalogDoc(imported.resources, AT),
    allStocksDoc(imported, AT),
    autoDoc(imported, AT),
    armorDoc(imported, AT),
    relicsDoc(imported, AT),
    deficitDoc(imported, AT),
  ]) {
    assert.ok(doc.title.length > 0)
    assert.equal(hasContent(doc), true)
  }
})
