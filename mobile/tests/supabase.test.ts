import test from 'node:test'
import assert from 'node:assert/strict'
import {
  headers,
  configFromEnv,
  toRemote,
  interpretResponse,
  createSupabaseTransport,
  SERVER_SCHEMA,
  type FetchLike,
} from '../src/services/supabase.ts'
import { flush, type OutboxOp } from '../src/services/sync.ts'

const config = { url: 'https://x.supabase.co', anonKey: 'anon', accessToken: 'jwt' }

const op = (opId: string): OutboxOp => ({
  opId,
  at: '2026-05-01T10:00:00.000Z',
  actorId: 'u1',
  actorRole: 'officer',
  kind: 'stock',
  target: 'Склад фракции · Железо',
  targetId: 'iron',
  payload: { owner: 'faction', resourceId: 'iron', delta: 5, qty: 15 },
  attempts: 0,
})

/** Поддельный fetch, отдающий заранее заданные ответы. */
function fakeFetch(responses: { status: number; body?: string }[]): FetchLike & { calls: string[] } {
  const calls: string[] = []
  let i = 0
  const fn = (async (input: string) => {
    calls.push(input)
    const r = responses[Math.min(i, responses.length - 1)]
    i++
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      text: async () => r.body ?? '',
      json: async () => JSON.parse(r.body ?? '[]'),
    }
  }) as FetchLike & { calls: string[] }
  fn.calls = calls
  return fn
}

test('headers carry the anon key and the user JWT', () => {
  const h = headers(config)
  assert.equal(h.apikey, 'anon')
  // RLS sees the user token, not the anon key.
  assert.equal(h.Authorization, 'Bearer jwt')
  assert.equal(h['Content-Type'], 'application/json')
})

test('a missing config means sync is simply not configured', () => {
  assert.equal(configFromEnv({}, 'jwt'), null)
  assert.equal(configFromEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://x' }, 'jwt'), null)
  assert.equal(configFromEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://x', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'a' }, ''), null)
  const ok = configFromEnv(
    { EXPO_PUBLIC_SUPABASE_URL: 'https://x/', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'a' },
    'jwt'
  )
  assert.ok(ok)
  // Trailing slash must not produce a double slash in requests.
  assert.equal(ok.url, 'https://x')
})

test('an op is mapped onto the server row shape', () => {
  const remote = toRemote(op('op-1'))
  assert.equal(remote.op_id, 'op-1')
  assert.equal(remote.kind, 'stock')
  assert.equal(remote.target_id, 'iron')
  assert.equal(remote.payload.delta, 5)
})

test('HTTP statuses are classified the way the queue needs', () => {
  // Success.
  assert.equal(interpretResponse('a', 201, '').status, 'applied')
  assert.equal(interpretResponse('a', 200, '').status, 'applied')
  // Unique-violation on op_id means "already applied" — success, not failure.
  assert.equal(interpretResponse('a', 409, '').status, 'duplicate')
  // Permission problems must not be retried forever.
  const forbidden = interpretResponse('a', 403, '')
  assert.equal(forbidden.status, 'rejected')
  assert.equal(forbidden.status === 'rejected' && forbidden.fatal, true)
  // Server hiccups are retried.
  assert.equal(interpretResponse('a', 503, '').status, 'retry')
})

test('push sends one request per op so one failure cannot sink the batch', async () => {
  const fetchImpl = fakeFetch([{ status: 201 }, { status: 503 }])
  const transport = createSupabaseTransport(config, fetchImpl)
  const outcomes = await transport.push([op('a'), op('b')])
  assert.equal(fetchImpl.calls.length, 2)
  assert.equal(outcomes[0].status, 'applied')
  assert.equal(outcomes[1].status, 'retry')
})

test('a network error on push becomes a retry, not a lost op', async () => {
  const failing: FetchLike = async () => {
    throw new Error('ECONNRESET')
  }
  const transport = createSupabaseTransport(config, failing)
  const outcomes = await transport.push([op('a')])
  assert.equal(outcomes[0].status, 'retry')
})

test('pull requests only newer changes when a cursor is known', async () => {
  const fetchImpl = fakeFetch([{ status: 200, body: '[]' }])
  const transport = createSupabaseTransport(config, fetchImpl)
  await transport.pull('2026-05-01T00:00:00.000Z')
  assert.match(fetchImpl.calls[0], /at=gt\./)
})

test('pull without a cursor asks for the latest window', async () => {
  const fetchImpl = fakeFetch([{ status: 200, body: '[]' }])
  const transport = createSupabaseTransport(config, fetchImpl)
  await transport.pull(null)
  assert.ok(!fetchImpl.calls[0].includes('at=gt.'))
})

test('pull maps rows into domain changes', async () => {
  const rows = [
    { op_id: 'o1', at: '2026-05-01T10:00:00.000Z', kind: 'price', target_id: 'iron', payload: { price: 30 } },
  ]
  const fetchImpl = fakeFetch([{ status: 200, body: JSON.stringify(rows) }])
  const transport = createSupabaseTransport(config, fetchImpl)
  const changes = await transport.pull(null)
  assert.equal(changes.length, 1)
  assert.equal(changes[0].targetId, 'iron')
  assert.equal(changes[0].kind, 'price')
})

test('a failing pull throws so the caller can stay offline', async () => {
  const fetchImpl = fakeFetch([{ status: 500, body: 'boom' }])
  const transport = createSupabaseTransport(config, fetchImpl)
  await assert.rejects(() => transport.pull(null), /pull failed/)
})

test('the full flush loop survives a server that answers 409 (already applied)', async () => {
  const fetchImpl = fakeFetch([{ status: 409 }])
  const transport = createSupabaseTransport(config, fetchImpl)
  const result = await flush([op('a')], transport)
  // The op is dropped as a duplicate, and the queue drains.
  assert.equal(result.queue.length, 0)
  assert.equal(result.dropped.length, 1)
})

test('the server schema enforces the same roles as the app', () => {
  // RLS must gate writing on the profile role, not on client claims.
  assert.match(SERVER_SCHEMA, /enable row level security/)
  assert.match(SERVER_SCHEMA, /create policy stock_write/)
  assert.match(SERVER_SCHEMA, /p\.role in \('chief','officer'\)/)
  // Relic work is keeper/chief on the server too.
  assert.match(SERVER_SCHEMA, /p\.role in \('chief','officer','keeper'\)/)
  // The op journal must be idempotent by primary key.
  assert.match(SERVER_SCHEMA, /op_id uuid primary key/)
  // Stock deltas must be atomic and clamped.
  assert.match(SERVER_SCHEMA, /greatest\(0, stock\.qty \+/)
})
