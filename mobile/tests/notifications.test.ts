import test from 'node:test'
import assert from 'node:assert/strict'
import {
  planNotifications,
  priceChangeNotification,
  factionStockNotification,
  dedupe,
  digest,
  AGENT_SILENCE_HOURS,
} from '../src/services/notifications.ts'
import { seed, autoFor } from '../src/db/site.ts'
import type { Registry } from '../src/model.ts'

const NOW = Date.parse('2026-05-10T12:00:00.000Z')

const emptyRegistry = (): Registry => ({
  ...seed,
  faction: {},
  agents: seed.agents.map((a) => ({ ...a, stock: {} })),
})

test('every unmet auto-craft position produces a low-stock alert', () => {
  const reg = emptyRegistry()
  const needs = autoFor(reg).need
  const planned = planNotifications({ registry: reg, needs, presence: {}, now: NOW })
  const low = planned.filter((n) => n.kind === 'lowStock')
  assert.equal(low.length, Object.keys(needs).length)
  assert.match(low[0].title, /Запас на исходе/)
})

test('a well-stocked position produces no alert', () => {
  const reg = emptyRegistry()
  const needs = autoFor(reg).need
  const filled: Registry = { ...reg, faction: Object.fromEntries(Object.keys(needs).map((id) => [id, 100])) }
  const planned = planNotifications({ registry: filled, needs, presence: {}, now: NOW })
  assert.equal(planned.filter((n) => n.kind === 'lowStock').length, 0)
})

test('relic stock raises a high-priority alert with supplier and verification', () => {
  const reg: Registry = {
    ...seed,
    faction: { plastina_stal: 2 },
    resources: seed.resources.map((r) =>
      r.id === 'plastina_stal' ? { ...r, risk: 'relic' as const, supplier: 'Эдем', verified: true } : r
    ),
  }
  const planned = planNotifications({ registry: reg, needs: {}, presence: {}, now: NOW })
  const relic = planned.find((n) => n.kind === 'relic' && n.data.resourceId === 'plastina_stal')
  assert.ok(relic)
  assert.equal(relic.priority, 'high')
  assert.match(relic.body, /Эдем/)
  assert.match(relic.body, /проверено/)
})

test('a relic with no stock raises nothing', () => {
  const reg: Registry = {
    ...seed,
    faction: {},
    agents: seed.agents.map((a) => ({ ...a, stock: {} })),
    resources: seed.resources.map((r) => (r.id === 'iron' ? { ...r, risk: 'relic' as const } : r)),
  }
  const planned = planNotifications({ registry: reg, needs: {}, presence: {}, now: NOW })
  assert.equal(planned.filter((n) => n.kind === 'relic').length, 0)
})

test('agent silence is measured against the threshold', () => {
  const reg = emptyRegistry()
  const agent = reg.agents[0]
  const recent = new Date(NOW - 3_600_000).toISOString()
  const stale = new Date(NOW - (AGENT_SILENCE_HOURS + 2) * 3_600_000).toISOString()

  const quiet = planNotifications({ registry: reg, needs: {}, presence: { [agent.id]: recent }, now: NOW })
  assert.equal(quiet.filter((n) => n.kind === 'agentSilent').length, 0)

  const silent = planNotifications({ registry: reg, needs: {}, presence: { [agent.id]: stale }, now: NOW })
  const alert = silent.find((n) => n.kind === 'agentSilent')
  assert.ok(alert)
  assert.match(alert.title, new RegExp(agent.name))
  // A trusted agent going silent matters more.
  assert.equal(alert.priority, 'default')
})

test('a trusted silent agent is high priority', () => {
  const reg: Registry = {
    ...emptyRegistry(),
    agents: [{ ...seed.agents[0], trustLevel: 'trusted' }],
  }
  const stale = new Date(NOW - (AGENT_SILENCE_HOURS + 1) * 3_600_000).toISOString()
  const planned = planNotifications({ registry: reg, needs: {}, presence: { [reg.agents[0].id]: stale }, now: NOW })
  assert.equal(planned.find((n) => n.kind === 'agentSilent')?.priority, 'high')
})

test('an agent with no signal at all is not reported as silent', () => {
  const reg = emptyRegistry()
  const planned = planNotifications({ registry: reg, needs: {}, presence: {}, now: NOW })
  assert.equal(planned.filter((n) => n.kind === 'agentSilent').length, 0)
})

test('high priority notifications sort first', () => {
  const reg: Registry = {
    ...seed,
    faction: { plastina_stal: 1 },
    resources: seed.resources.map((r) =>
      r.id === 'plastina_stal' ? { ...r, risk: 'relic' as const } : r
    ),
  }
  const planned = planNotifications({ registry: reg, needs: autoFor(reg).need, presence: {}, now: NOW })
  assert.equal(planned[0].priority, 'high')
})

test('price change notifications describe direction and percentage', () => {
  const iron = seed.resources.find((r) => r.id === 'iron')!
  const up = priceChangeNotification(iron, 20, 30)
  assert.match(up.title, /подорожал/)
  assert.match(up.body, /\+50%/)
  const down = priceChangeNotification(iron, 20, 10)
  assert.match(down.title, /подешевел/)
  assert.match(down.body, /-50%/)
  // A price dropping to zero must not divide by zero.
  assert.ok(Number.isFinite(Number(priceChangeNotification(iron, 0, 5).body.replace(/\D/g, ''))))
})

test('faction stock notifications show the delta', () => {
  const iron = seed.resources.find((r) => r.id === 'iron')!
  const n = factionStockNotification(iron, 10, 15)
  assert.match(n.body, /10 → 15/)
  assert.match(n.body, /\+5/)
})

test('dedupe drops already-shown keys', () => {
  const iron = seed.resources.find((r) => r.id === 'iron')!
  const a = priceChangeNotification(iron, 20, 30)
  const b = priceChangeNotification(iron, 30, 40)
  const kept = dedupe([a, b], [a.key])
  assert.deepEqual(kept.map((n) => n.key), [b.key])
})

test('digest summarises positions, value and relics', () => {
  const reg: Registry = {
    ...seed,
    faction: { iron: 10 },
    resources: seed.resources.map((r) =>
      r.id === 'plastina_stal' ? { ...r, risk: 'relic' as const } : r
    ),
  }
  const d = digest(reg)
  assert.ok(d.positions > 0)
  assert.ok(d.value > 0)
  assert.ok(d.relics >= 1)
})
