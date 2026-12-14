import test from 'node:test'
import assert from 'node:assert/strict'
import {
  reducer,
  initialState,
  defaultSettings,
  actorOf,
  pendingCount,
  visibleTabs,
  canOpenScreen,
  filterAudit,
  shadowEntries,
  AUDIT_MEMORY_LIMIT,
} from '../src/store/state.ts'
import { setStock, setPrice } from '../src/core/registry.ts'
import { seed } from '../src/db/site.ts'
import type { AuditEntry, Role } from '../src/model.ts'

const AT = '2026-05-01T10:00:00.000Z'
const chief = { id: 'u1', role: 'chief' as const }

test('applying a mutation updates the registry, audit and outbox together', () => {
  const m = setStock(seed, chief, 'faction', 'iron', 40, AT)
  const next = reducer(initialState, { type: 'apply', mutation: m })
  assert.equal(next.registry.faction.iron, 40)
  assert.equal(next.audit.length, 1)
  assert.equal(next.audit[0].id, m.audit.id)
  assert.equal(next.outbox.length, 1)
  assert.equal(pendingCount(next), 1)
  // The original state is untouched.
  assert.equal(initialState.audit.length, 0)
})

test('newest audit entries come first', () => {
  let s = initialState
  s = reducer(s, { type: 'apply', mutation: setStock(seed, chief, 'faction', 'iron', 1, AT) })
  s = reducer(s, { type: 'apply', mutation: setPrice(s.registry, chief, 'iron', 25, AT) })
  assert.equal(s.audit[0].kind, 'price')
  assert.equal(s.audit[1].kind, 'stock')
})

test('the in-memory audit is capped while the DB keeps everything', () => {
  let s = initialState
  for (let i = 1; i <= AUDIT_MEMORY_LIMIT + 10; i++) {
    s = reducer(s, { type: 'apply', mutation: setStock(seed, chief, 'faction', 'iron', i, AT) })
  }
  assert.equal(s.audit.length, AUDIT_MEMORY_LIMIT)
  assert.equal(s.outbox.length, AUDIT_MEMORY_LIMIT + 10, 'the outbox is not capped')
})

test('hydration marks the store ready and merges persisted settings', () => {
  const s = reducer(initialState, {
    type: 'hydrate',
    state: { settings: { ...defaultSettings, role: 'officer', theme: 'light' } },
  })
  assert.equal(s.hydrated, true)
  assert.equal(s.settings.role, 'officer')
  assert.equal(s.settings.theme, 'light')
})

test('settings patches merge without dropping other keys', () => {
  const s = reducer(initialState, { type: 'setSettings', patch: { lang: 'en' } })
  assert.equal(s.settings.lang, 'en')
  assert.equal(s.settings.theme, initialState.settings.theme)
  assert.equal(s.settings.fontScale, 1)
})

test('sync status transitions are explicit', () => {
  let s = reducer(initialState, { type: 'setSync', status: 'syncing' })
  assert.equal(s.syncStatus, 'syncing')
  s = reducer(s, { type: 'setSync', status: 'error', lastError: 'таймаут' })
  assert.equal(s.syncStatus, 'error')
  assert.equal(s.lastError, 'таймаут')
  s = reducer(s, { type: 'setSync', status: 'online', lastSyncAt: AT, lastError: null })
  assert.equal(s.lastSyncAt, AT)
  assert.equal(s.lastError, null)
})

test('actorOf builds the audit identity from settings', () => {
  const a = actorOf({ ...defaultSettings, role: 'agent', agentId: 'oscar' })
  assert.equal(a.role, 'agent')
  assert.equal(a.agentId, 'oscar')
  // Roles without a warehouse have no agentId key at all.
  const c = actorOf({ ...defaultSettings, role: 'chief' })
  assert.equal('agentId' in c, false)
})

test('an agent does not see the agents tab', () => {
  assert.deepEqual(visibleTabs('agent'), ['catalog', 'auto', 'craft', 'armor', 'faction'])
  assert.ok(visibleTabs('observer').includes('agents'))
  assert.equal(visibleTabs('chief').length, 6)
})

test('relic and shadow screens are keeper/chief only', () => {
  const roles: Role[] = ['chief', 'officer', 'agent', 'observer', 'keeper']
  for (const r of roles) {
    const expected = r === 'chief' || r === 'keeper'
    assert.equal(canOpenScreen(r, 'relics'), expected, `relics/${r}`)
    assert.equal(canOpenScreen(r, 'shadow'), expected, `shadow/${r}`)
  }
  assert.equal(canOpenScreen('observer', 'audit'), false)
  assert.equal(canOpenScreen('agent', 'audit'), true)
  assert.equal(canOpenScreen('chief', 'catalog'), true)
})

const entry = (id: string, over: Partial<AuditEntry> = {}): AuditEntry => ({
  id,
  at: AT,
  actorId: 'u1',
  actorRole: 'officer',
  kind: 'price',
  target: 'Железо',
  targetId: 'iron',
  before: 1,
  after: 2,
  risk: 'normal',
  ...over,
})

test('audit filtering by actor, kind, risk and date', () => {
  const entries = [
    entry('a', { actorId: 'u1', kind: 'price' }),
    entry('b', { actorId: 'u2', kind: 'stock', at: '2026-05-02T10:00:00.000Z' }),
    entry('c', { actorId: 'u1', kind: 'stock', risk: 'relic', at: '2026-05-03T10:00:00.000Z' }),
  ]
  assert.deepEqual(filterAudit(entries, { actorId: 'u1' }).map((e) => e.id), ['a', 'c'])
  assert.deepEqual(filterAudit(entries, { kind: 'stock' }).map((e) => e.id), ['b', 'c'])
  assert.deepEqual(filterAudit(entries, { risk: 'relic' }).map((e) => e.id), ['c'])
  assert.deepEqual(filterAudit(entries, { from: '2026-05-02T00:00:00.000Z' }).map((e) => e.id), ['b', 'c'])
  assert.deepEqual(filterAudit(entries, {}).length, 3)
})

test('shadow ledger holds only risky deals', () => {
  const entries = [entry('a'), entry('b', { risk: 'gray' }), entry('c', { risk: 'relic' })]
  assert.deepEqual(shadowEntries(entries).map((e) => e.id), ['b', 'c'])
})

test('reducer ignores unknown actions instead of crashing', () => {
  // @ts-expect-error deliberately invalid action
  const s = reducer(initialState, { type: 'nope' })
  assert.equal(s, initialState)
})
