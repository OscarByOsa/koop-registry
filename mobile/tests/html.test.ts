import test from 'node:test'
import assert from 'node:assert/strict'
import { docToHtml, esc, PRINT_CSS, renderSection } from '../src/services/export/html.ts'
import { catalogDoc, stockDoc, autoDoc, armorDoc, auditDoc, toSheets } from '../src/services/export.ts'
import { seed } from '../src/db/site.ts'
import { indexById } from '../src/core/calc.ts'

const AT = '2026-05-01T10:00:00.000Z'
const index = indexById(seed.resources)

test('esc neutralises markup in resource names', () => {
  assert.equal(esc('<b>'), '&lt;b&gt;')
  assert.equal(esc('a & b'), 'a &amp; b')
  assert.equal(esc(`"'`), '&quot;&#39;')
  assert.equal(esc('Железо'), 'Железо')
})

test('a catalog document renders a complete HTML page', () => {
  const html = docToHtml(catalogDoc(seed.resources, AT), null)
  assert.match(html, /^<!DOCTYPE html>/)
  assert.match(html, /<html lang="ru">/)
  assert.match(html, /<\/html>$/)
  assert.match(html, /Каталог ресурсов/)
  // The print stylesheet is inlined: expo-print has no external files.
  assert.ok(html.includes(PRINT_CSS))
  assert.match(html, /<table>/)
  assert.match(html, /<thead>/)
})

test('table sections use right-aligned numeric cells', () => {
  const doc = stockDoc(index, 'Склад фракции', { iron: 5, moneta_sssr: 3 }, AT)
  const html = docToHtml(doc, null)
  // The quantity and value columns must be numeric.
  assert.match(html, /<td class="num">5<\/td>/)
  assert.match(html, /<td class="num">100<\/td>/)
})

test('stats sections render as cards, not tables', () => {
  const doc = stockDoc(index, 'Склад', { iron: 1 }, AT)
  const html = docToHtml(doc, null)
  assert.match(html, /class="stat"/)
  assert.match(html, /class="label"/)
})

test('a footer row is rendered in tfoot', () => {
  const doc = stockDoc(index, 'Склад', { iron: 2 }, AT)
  const html = docToHtml(doc, null)
  assert.match(html, /<tfoot>/)
  assert.match(html, /Итого/)
})

test('the Cooperative seal is embedded only when a data URI is supplied', () => {
  const doc = armorDoc(seed, AT)
  const without = docToHtml(doc, null)
  assert.ok(!without.includes('class="seal"'))

  const withSeal = docToHtml(doc, 'data:image/png;base64,AAA')
  assert.match(withSeal, /<img class="seal" src="data:image\/png;base64,AAA"/)
})

test('a document without a seal flag never embeds one', () => {
  const doc = { ...armorDoc(seed, AT), seal: false }
  assert.ok(!docToHtml(doc, 'data:image/png;base64,AAA').includes('class="seal"'))
})

test('the footer note carries the currency and the seal promise', () => {
  const html = docToHtml(catalogDoc(seed.resources, AT), null)
  assert.match(html, /гайка/)
  assert.match(html, /печатью Кооперата/)
})

test('names with quotes do not break the table markup', () => {
  const resources = seed.resources.map((r) => (r.id === 'iron' ? { ...r, name: 'Железо "особое" <сорт>' } : r))
  const html = docToHtml(catalogDoc(resources, AT), null)
  assert.ok(!html.includes('<сорт>'), 'raw angle brackets must be escaped')
  assert.match(html, /&quot;особое&quot;/)
})

test('an empty table section renders valid, empty markup', () => {
  const html = renderSection({
    kind: 'table',
    title: 'Пусто',
    columns: [{ key: 'a', title: 'А' }],
    rows: [],
  })
  assert.match(html, /<tbody><\/tbody>/)
})

test('auto and audit documents render without throwing', () => {
  for (const doc of [autoDoc(seed, AT), armorDoc(seed, AT), auditDoc([], AT)]) {
    const html = docToHtml(doc, null)
    assert.ok(html.length > 200)
    assert.match(html, /<\/html>/)
  }
})

test('every Excel sheet from a rendered doc has a header row', () => {
  const sheets = toSheets(catalogDoc(seed.resources, AT))
  for (const s of sheets) {
    assert.ok(s.header.length > 0)
    assert.equal(s.cols.length, s.header.length)
  }
})
