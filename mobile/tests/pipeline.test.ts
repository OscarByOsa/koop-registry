import test from 'node:test'
import assert from 'node:assert/strict'
import { parseBackup, backup } from '../src/db/site.ts'
import { setStock, setPrice, patchResource, addStock, setTrust, deleteResource } from '../src/core/registry.ts'
import { indexById, stockValue, deficit } from '../src/core/calc.ts'
import { autoFor } from '../src/db/site.ts'
import type { Actor } from '../src/model.ts'

const chief: Actor = { id: 'dev', role: 'chief' }
const AT = '2026-05-01T10:00:00.000Z'

/** Копия, какую отдаёт сайт после реальной работы агентов. */
const siteBackup = {
  dataVersion: 7,
  edits: { stvol_vintovka: { price: 120 }, moneta_sssr: { note: 'опт от 100' } },
  custom: [{ id: 'relic_chip', name: 'Чип Эдема', price: 5000, tier: 'legendary', cat: 'electro', out: true }],
  removed: ['plashka_pamyat'],
  faction: [
    { id: 'iron', qty: 40 },
    { id: 'btr_belt', qty: 2 },
  ],
  players: [{ player: 'OscarByOsa', role: 'Участник фракции', items: [{ id: 'iron', qty: 10 }] }],
  autoNeed: { radiator_alyum: 3 },
}

test('a real site backup imports with all its meaning intact', () => {
  const reg = parseBackup(siteBackup)
  assert.equal(reg.resources.find((r) => r.id === 'stvol_vintovka')?.price, 120)
  assert.equal(reg.resources.find((r) => r.id === 'moneta_sssr')?.note, 'опт от 100')
  assert.ok(reg.resources.some((r) => r.id === 'relic_chip'), 'custom resource present')
  assert.ok(!reg.resources.some((r) => r.id === 'plashka_pamyat'), 'removed resource gone')
  // The legacy alias is folded into the current id.
  assert.equal(reg.faction.btr_belt_762, 2)
  assert.equal(reg.faction.iron, 40)
  assert.equal(reg.autoNeed.radiator_alyum, 3)
})

test('a full field session survives the export/import cycle unchanged', () => {
  let reg = parseBackup(siteBackup)

  // Полевая работа: приход на склад, новая цена, метка реликвии.
  reg = setStock(reg, chief, 'faction', 'iron', 100, AT).registry
  reg = setPrice(reg, chief, 'stvol_vintovka', 150, AT).registry
  reg = patchResource(
    reg,
    chief,
    'relic_chip',
    { risk: 'relic', origin: 'eden', supplier: 'Эдем', verified: true },
    AT
  ).registry
  reg = addStock(reg, chief, 'faction', 'relic_chip', 4, AT).registry
  reg = setTrust(reg, chief, reg.agents[0].id, 'trusted', AT).registry

  const out = backup(reg)
  const again = parseBackup(JSON.parse(JSON.stringify(out)))

  // Значения должны совпасть полностью: иначе агент видит одно, а бэкап несёт другое.
  assert.deepEqual(again, reg)

  // И сайт должен увидеть свои ключи.
  assert.equal(out.dataVersion, 7)
  for (const key of ['edits', 'custom', 'removed', 'faction', 'players', 'autoNeed']) {
    assert.ok(key in out, `site key ${key}`)
  }
  assert.equal(out.edits.stvol_vintovka?.price, 150)
  assert.ok(out.faction.some((r) => r.id === 'btr_belt_762'))
})

test('editing a custom resource keeps its declaration in sync (regression)', () => {
  // Найденный дефект: patchResource обновлял карточку, но не запись `custom`,
  // поэтому экспорт увозил «неизвестно / normal» вместо «Эдем / реликвия».
  let reg = parseBackup(siteBackup)
  reg = patchResource(
    reg,
    chief,
    'relic_chip',
    { risk: 'relic', origin: 'eden', supplier: 'Эдем', verified: true },
    AT
  ).registry

  const declaration = reg.custom.find((c) => c.id === 'relic_chip')
  assert.ok(declaration, 'custom entry still exists')
  assert.equal(declaration.risk, 'relic')
  assert.equal(declaration.origin, 'eden')
  assert.equal(declaration.supplier, 'Эдем')
  assert.equal(declaration.verified, true)

  // И это то, что реально уезжает в файл.
  const out = backup(reg)
  const exported = out.custom.find((c) => c.id === 'relic_chip')
  // `custom` в форме сайта расширен мобильными полями (см. SiteCustomResource).
  assert.equal(exported?.risk, 'relic')
  assert.equal(exported?.origin, 'eden')
})

test('changing the price of a custom resource also updates its declaration', () => {
  let reg = parseBackup(siteBackup)
  reg = setPrice(reg, chief, 'relic_chip', 6500, AT).registry
  assert.equal(reg.custom.find((c) => c.id === 'relic_chip')?.price, 6500)
  assert.equal(backup(reg).custom.find((c) => c.id === 'relic_chip')?.price, 6500)
})

test('deleting a custom resource removes it from the declaration too', () => {
  let reg = parseBackup(siteBackup)
  reg = deleteResource(reg, chief, 'relic_chip', AT).registry
  assert.ok(!reg.custom.some((c) => c.id === 'relic_chip'))
  // And it must NOT be recorded as "removed" — it never was in the price list.
  assert.ok(!reg.removed.includes('relic_chip'))
})

test('the whole pipeline produces valid documents after an import', () => {
  const reg = parseBackup(siteBackup)
  const index = indexById(reg.resources)
  // Стоимость и дефицит считаются на импортированных данных.
  assert.ok(stockValue(index, reg.faction) > 0)
  const def = deficit(index, [reg.faction, ...reg.agents.map((a) => a.stock)], autoFor(reg).need)
  assert.ok(def.length > 0)
})
