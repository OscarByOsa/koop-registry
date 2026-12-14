import test from 'node:test'
import assert from 'node:assert/strict'
import { fmt, pluralGayka, gaykaText, priceText, unitPriceText, percent, humanAgo } from '../src/core/format.ts'

test('money formatting matches the site', () => {
  // toLocaleString('ru-RU') uses a non-breaking space group separator.
  assert.equal(fmt(12345).replace(/\s/g, ' '), '12 345')
  assert.equal(fmt(0), '0')
  assert.equal(fmt(null), '0')
  assert.equal(fmt(undefined), '0')
})

test('gayka declension covers the Russian cases', () => {
  const cases: [number, string][] = [
    [1, 'гайка'], [2, 'гайки'], [4, 'гайки'], [5, 'гаек'],
    [11, 'гаек'], [12, 'гаек'], [13, 'гаек'], [14, 'гаек'],
    [21, 'гайка'], [22, 'гайки'], [25, 'гаек'], [0, 'гаек'],
    [101, 'гайка'], [111, 'гаек'], [1001, 'гайка'],
  ]
  for (const [n, want] of cases) assert.equal(pluralGayka(n), want, `n=${n}`)
  // Negative amounts behave like positive ones.
  assert.equal(pluralGayka(-3), 'гайки')
})

test('gaykaText joins number and currency', () => {
  assert.equal(gaykaText(1500).replace(/\s/g, ' '), '1 500 гаек')
})

test('price label wins over numeric price, like the site', () => {
  assert.equal(priceText({ price: 4, priceLabel: '3–4' }), '3–4')
  assert.equal(priceText({ price: 4, priceLabel: null }).replace(/\s/g, ' '), '4')
  assert.equal(priceText({ price: 0, priceLabel: '—' }), '—')
  assert.equal(priceText(null), '—')
  assert.equal(unitPriceText({ price: 12, unit: 'шт' }).replace(/\s/g, ' '), '12 / шт')
  assert.equal(unitPriceText({ price: 12, unit: 'кг' }).replace(/\s/g, ' '), '12 / кг')
})

test('percent trims pointless decimals and survives zero total', () => {
  assert.equal(percent(0, 0), '0%')
  assert.equal(percent(1, 4), '25%')
  assert.equal(percent(1, 3), '33%')
  assert.equal(percent(1, 20), '5%')
})

test('humanAgo reports freshness', () => {
  const now = Date.parse('2026-01-10T12:00:00.000Z')
  assert.equal(humanAgo('2026-01-10T11:59:50.000Z', now), 'только что')
  assert.equal(humanAgo('2026-01-10T11:30:00.000Z', now), '30 мин назад')
  assert.equal(humanAgo('2026-01-10T09:00:00.000Z', now), '3 ч назад')
  assert.equal(humanAgo('2026-01-08T12:00:00.000Z', now), '2 дн назад')
  assert.equal(humanAgo('мусор', now), '—')
})
