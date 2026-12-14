import test from 'node:test'
import assert from 'node:assert/strict'
import {
  encodeQr,
  decodeQr,
  resourceQr,
  relicQr,
  agentStockQr,
  factionStockQr,
  boxQr,
  routeForQr,
  qrMatchesResource,
  cleanLabel,
  QR_LABEL_MAX,
} from '../src/services/qr.ts'

test('a resource tag round-trips', () => {
  const code = resourceQr('iron', '')
  assert.equal(code, 'KOOP1:resource:iron')
  const parsed = decodeQr(code)
  assert.ok(parsed.ok)
  assert.equal(parsed.payload.kind, 'resource')
  assert.equal(parsed.payload.refId, 'iron')
})

test('a relic tag carries its batch label', () => {
  const code = relicQr('plastina_stal', 'Эдем-партия-7')
  const parsed = decodeQr(code)
  assert.ok(parsed.ok)
  assert.equal(parsed.payload.kind, 'relic')
  assert.equal(parsed.payload.label, 'Эдем-партия-7')
})

test('foreign QR codes are rejected, not misread', () => {
  for (const raw of ['https://example.com', 'WIFI:S:net;', '', 'KOOP2:resource:iron', 'KOOP1']) {
    const r = decodeQr(raw)
    assert.equal(r.ok, false, raw)
  }
})

test('an unknown kind is reported clearly', () => {
  const r = decodeQr('KOOP1:banana:iron')
  assert.equal(r.ok, false)
  assert.match(r.ok === false ? r.error : '', /banana/)
})

test('a truncated tag is rejected', () => {
  const r = decodeQr('KOOP1:resource')
  assert.equal(r.ok, false)
})

test('colons and newlines in a label cannot corrupt the tag', () => {
  assert.equal(cleanLabel('партия:7\nвторая'), 'партия 7 вторая')
  const code = encodeQr({ kind: 'relic', refId: 'x', label: 'a:b' })
  // The separator is stripped, so decoding still finds the whole label.
  const parsed = decodeQr(code)
  assert.ok(parsed.ok)
  assert.equal(parsed.payload.label, 'a b')
})

test('a very long label is clamped', () => {
  const long = 'я'.repeat(200)
  assert.ok(cleanLabel(long).length <= QR_LABEL_MAX)
})

test('scanning routes to the right screen', () => {
  const resource = decodeQr(resourceQr('iron'))
  assert.ok(resource.ok)
  assert.deepEqual(routeForQr(resource.payload), { screen: 'ResourceCard', params: { id: 'iron' } })

  const faction = decodeQr(factionStockQr())
  assert.ok(faction.ok)
  assert.equal(routeForQr(faction.payload).screen, 'Faction')

  const agent = decodeQr(agentStockQr('oscar'))
  assert.ok(agent.ok)
  assert.deepEqual(routeForQr(agent.payload), { screen: 'AgentStock', params: { agentId: 'oscar' } })

  const box = decodeQr(boxQr('faction', 'ящик 12'))
  assert.ok(box.ok)
  assert.equal(routeForQr(box.payload).screen, 'Faction')
})

test('a box label survives the round trip', () => {
  const parsed = decodeQr(boxQr('oscar', 'ящик 12'))
  assert.ok(parsed.ok)
  assert.equal(parsed.payload.label, 'ящик 12')
})

test('qrMatchesResource guards against grabbing the wrong box', () => {
  assert.equal(qrMatchesResource(resourceQr('iron'), 'iron'), true)
  assert.equal(qrMatchesResource(resourceQr('iron'), 'copper'), false)
  assert.equal(qrMatchesResource(relicQr('plastina_stal'), 'plastina_stal'), true)
  // A warehouse tag is not a resource tag.
  assert.equal(qrMatchesResource(factionStockQr(), 'faction'), false)
  assert.equal(qrMatchesResource('garbage', 'iron'), false)
})
