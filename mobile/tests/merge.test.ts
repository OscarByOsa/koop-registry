import test from 'node:test'
import assert from 'node:assert/strict'
import { applyChange, applyChanges, excludeOwn, latestAt } from '../src/services/merge.ts'
import { fetchProfile } from '../src/services/supabase.ts'
import type { Registry } from '../src/model.ts'
import type { PulledChange } from '../src/services/sync.ts'

/** Минимальный реестр для проверки слияния. */
const registry = (): Registry =>
  ({
    resources: [
      { id: 'iron', name: 'Железо', price: 10, tier: 'common', cat: 'metal', unit: 'шт', risk: 'normal' },
      { id: 'gold', name: 'Золото', price: 20, tier: 'rare', cat: 'metal', unit: 'шт', risk: 'normal' },
    ],
    agents: [
      { id: 'oscarbyosa', name: 'Оскар', trust: 5, stock: { iron: 3 } },
      { id: 'other', name: 'Другой', trust: 3, stock: {} },
    ],
    faction: { iron: 100 },
    checked: [],
    autoNeed: {},
    edits: {},
    custom: [],
    removed: [],
    schemaVersion: 7,
  }) as unknown as Registry

const change = (over: Partial<PulledChange>): PulledChange => ({
  opId: 'op-1',
  at: '2026-05-01T10:00:00.000Z',
  kind: 'stock',
  targetId: 'iron',
  payload: {},
  ...over,
})

/* ==========================================================================
   РОЛЬ: причина бага «Глава видит Наблюдателя»
   ========================================================================== */

test('fetchProfile asks for the CURRENT user, never the first row', async () => {
  const calls: string[] = []
  const fetchImpl = async (input: string) => {
    calls.push(input)
    return {
      ok: true,
      status: 200,
      text: async () => '[]',
      json: async () => [{ id: 'me', role: 'chief', agent_id: null, display_name: null }],
    }
  }

  await fetchProfile(
    { url: 'https://x.supabase.co', anonKey: 'a', accessToken: 'jwt' },
    'me',
    fetchImpl as never
  )

  // Без id=eq. запрос вернул бы чужой профиль: политика read_profile
  // разрешает читать ВСЕ профили Кооперата.
  assert.match(calls[0], /id=eq\.me/)
})

test('fetchProfile does not guess when the user id is empty', async () => {
  let called = false
  const fetchImpl = async () => {
    called = true
    return { ok: true, status: 200, text: async () => '[]', json: async () => [] }
  }
  const result = await fetchProfile(
    { url: 'https://x.supabase.co', anonKey: 'a', accessToken: 'jwt' },
    '',
    fetchImpl as never
  )
  assert.equal(result, null)
  // Запрос без фильтра вернул бы чужую роль — лучше не спрашивать вовсе.
  assert.equal(called, false)
})

test('fetchProfile returns null when the profile is missing', async () => {
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    text: async () => '[]',
    json: async () => [],
  })
  const result = await fetchProfile(
    { url: 'https://x.supabase.co', anonKey: 'a', accessToken: 'jwt' },
    'me',
    fetchImpl as never
  )
  assert.equal(result, null)
})

/* ==========================================================================
   СЛИЯНИЕ СКЛАДА: итоговое количество, а не дельта
   ========================================================================== */

test('a stock change sets the quantity from the server, not the delta', () => {
  const before = registry()
  // На сервере итог 105, а дельта была +5. Применить дельту значило бы 105+5=110.
  const after = applyChange(
    before,
    change({ kind: 'stock', targetId: 'iron', payload: { owner: 'faction', delta: 5, qty: 105 } })
  )
  assert.equal(after.faction.iron, 105)
})

test('applying the same stock change twice does not double the quantity', () => {
  const before = registry()
  const c = change({ kind: 'stock', payload: { owner: 'faction', delta: 5, qty: 105 } })
  const once = applyChange(before, c)
  const twice = applyChange(once, c)
  assert.equal(twice.faction.iron, 105)
})

test('a zero quantity removes the position instead of leaving a zero row', () => {
  const after = applyChange(
    registry(),
    change({ kind: 'stock', payload: { owner: 'faction', qty: 0 } })
  )
  assert.equal('iron' in after.faction, false)
})

test('a negative quantity is clamped to zero', () => {
  const after = applyChange(
    registry(),
    change({ kind: 'stock', payload: { owner: 'faction', qty: -7 } })
  )
  assert.equal(after.faction.iron, undefined)
})

test('an agent stock change lands on that agent only', () => {
  const after = applyChange(
    registry(),
    change({ kind: 'stock', payload: { owner: 'oscarbyosa', qty: 42 } })
  )
  assert.equal(after.agents[0].stock.iron, 42)
  // Чужой склад не тронут.
  assert.deepEqual(after.agents[1].stock, {})
  assert.equal(after.faction.iron, 100)
})

test('a change for an unknown agent is ignored instead of inventing one', () => {
  const before = registry()
  const after = applyChange(before, change({ kind: 'stock', payload: { owner: 'ghost', qty: 9 } }))
  assert.equal(after, before)
})

/* ==========================================================================
   СЛИЯНИЕ ЦЕН И КАРТОЧЕК
   ========================================================================== */

test('a price change updates the resource', () => {
  const after = applyChange(registry(), change({ kind: 'price', targetId: 'gold', payload: { price: 77 } }))
  assert.equal(after.resources.find((r) => r.id === 'gold')?.price, 77)
})

test('a price change for an unknown resource is ignored', () => {
  const before = registry()
  const after = applyChange(before, change({ kind: 'price', targetId: 'ghost', payload: { price: 1 } }))
  assert.equal(after, before)
})

test('a later price wins over an earlier one', () => {
  const changes = [
    change({ opId: 'a', at: '2026-05-01T10:00:00.000Z', kind: 'price', targetId: 'iron', payload: { price: 50 } }),
    change({ opId: 'b', at: '2026-05-01T11:00:00.000Z', kind: 'price', targetId: 'iron', payload: { price: 60 } }),
  ]
  const after = applyChanges(registry(), changes)
  assert.equal(after.resources.find((r) => r.id === 'iron')?.price, 60)
})

test('a resource patch merges fields without dropping the rest', () => {
  const after = applyChange(
    registry(),
    change({ kind: 'resource', targetId: 'iron', payload: { patch: { name: 'Железный лом' } } })
  )
  const iron = after.resources.find((r) => r.id === 'iron')
  assert.equal(iron?.name, 'Железный лом')
  // Цена и остальные поля сохранились.
  assert.equal(iron?.price, 10)
  assert.equal(iron?.cat, 'metal')
})

test('reset and import are not merged automatically', () => {
  const before = registry()
  for (const kind of ['reset', 'import', 'check', 'agent'] as const) {
    const after = applyChange(before, change({ kind, payload: {} }))
    assert.equal(after, before, `${kind} не должен сливаться автоматически`)
  }
})

test('merging never mutates the input registry', () => {
  const before = registry()
  const snapshot = JSON.stringify(before)
  applyChange(before, change({ kind: 'price', targetId: 'iron', payload: { price: 999 } }))
  assert.equal(JSON.stringify(before), snapshot)
})

/* ==========================================================================
   ВСПОМОГАТЕЛЬНОЕ
   ========================================================================== */

test('own operations are excluded from pulled changes', () => {
  const changes = [change({ opId: 'mine' }), change({ opId: 'theirs' })]
  const result = excludeOwn(changes, new Set(['mine']))
  assert.equal(result.length, 1)
  assert.equal(result[0].opId, 'theirs')
})

test('latestAt returns the newest timestamp for the cursor', () => {
  const changes = [
    change({ at: '2026-05-01T10:00:00.000Z' }),
    change({ at: '2026-05-01T12:00:00.000Z' }),
    change({ at: '2026-05-01T11:00:00.000Z' }),
  ]
  assert.equal(latestAt(changes), '2026-05-01T12:00:00.000Z')
})

test('latestAt is null for an empty batch', () => {
  assert.equal(latestAt([]), null)
})

test('malformed payloads do not corrupt the registry', () => {
  const before = registry()
  const bad = [
    change({ kind: 'stock', payload: { owner: 'faction', qty: 'not a number' } }),
    change({ kind: 'price', payload: { price: null } }),
    change({ kind: 'resource', payload: { patch: 'oops' } }),
  ]
  for (const c of bad) {
    const after = applyChange(before, c)
    assert.equal(JSON.stringify(after), JSON.stringify(before))
  }
})
