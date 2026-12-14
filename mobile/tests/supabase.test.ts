import test from 'node:test'
import assert from 'node:assert/strict'
import {
  headers,
  configFromEnv,
  projectConfig,
  isConfigured,
  interpretRpc,
  riskOf,
  parseAuthResponse,
  authError,
  signIn,
  signUp,
  refreshSession,
  createSupabaseTransport,
  type FetchLike,
} from '../src/services/supabase.ts'
import { SERVER_SCHEMA } from '../src/services/schema.ts'
import { flush } from '../src/services/sync.ts'
import type { OutboxOp } from '../src/model.ts'

const config = { url: 'https://x.supabase.co', anonKey: 'anon', accessToken: 'jwt' }

const op = (opId: string, over: Partial<OutboxOp> = {}): OutboxOp => ({
  opId,
  at: '2026-05-01T10:00:00.000Z',
  actorId: 'u1',
  actorRole: 'officer',
  kind: 'stock',
  target: 'Склад фракции · Железо',
  targetId: 'iron',
  payload: { owner: 'faction', resourceId: 'iron', delta: 5, qty: 15 },
  attempts: 0,
  ...over,
})

/** Поддельный fetch, отдающий заранее заданные ответы. */
function fakeFetch(responses: { status: number; body?: string }[]): FetchLike & { calls: string[]; bodies: string[] } {
  const calls: string[] = []
  const bodies: string[] = []
  let i = 0
  const fn = (async (input: string, init?: { body?: string }) => {
    calls.push(input)
    bodies.push(init?.body ?? '')
    const r = responses[Math.min(i, responses.length - 1)]
    i++
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      text: async () => r.body ?? '',
      json: async () => JSON.parse(r.body ?? '[]'),
    }
  }) as FetchLike & { calls: string[]; bodies: string[] }
  fn.calls = calls
  fn.bodies = bodies
  return fn
}

test('headers carry the anon key and the user JWT', () => {
  const h = headers(config)
  assert.equal(h.apikey, 'anon')
  // RLS видит именно пользователя, а не анонимный ключ.
  assert.equal(h.Authorization, 'Bearer jwt')
})

test('a missing config means sync is simply not configured', () => {
  assert.equal(configFromEnv({}, 'jwt'), null)
  assert.equal(configFromEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://x' }, 'jwt'), null)
  assert.equal(projectConfig({}), null)
  assert.equal(isConfigured({}), false)

  const ok = projectConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://x/', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'a' })
  assert.ok(ok)
  // Хвостовой слэш не должен давать двойной слэш в запросах.
  assert.equal(ok.url, 'https://x')
  assert.equal(isConfigured({ EXPO_PUBLIC_SUPABASE_URL: 'https://x', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'a' }), true)
})

test('push goes through the apply_op RPC, not a direct insert', async () => {
  const fetchImpl = fakeFetch([{ status: 200, body: '"applied"' }])
  const transport = createSupabaseTransport(config, fetchImpl)
  await transport.push([op('a')])
  // Прямой INSERT запрещён RLS-политикой — единственный путь это RPC.
  assert.match(fetchImpl.calls[0], /\/rest\/v1\/rpc\/apply_op$/)
})

test('the RPC body carries the op without trusting the client for identity', async () => {
  const fetchImpl = fakeFetch([{ status: 200, body: '"applied"' }])
  const transport = createSupabaseTransport(config, fetchImpl)
  await transport.push([op('a')])
  const body = JSON.parse(fetchImpl.bodies[0]) as Record<string, unknown>
  assert.equal(body.p_op_id, 'a')
  assert.equal(body.p_kind, 'stock')
  assert.equal(body.p_target_id, 'iron')
  // Автор и роль НЕ отправляются: сервер берёт их из auth.uid() и profiles.
  assert.equal('p_actor' in body, false)
  assert.equal('p_role' in body, false)
})

test('apply_op results are classified the way the queue needs', () => {
  assert.equal(interpretRpc('a', 200, '"applied"').status, 'applied')
  assert.equal(interpretRpc('a', 200, 'applied').status, 'applied')
  // Повтор после обрыва — успех, а не ошибка.
  assert.equal(interpretRpc('a', 200, '"duplicate"').status, 'duplicate')
  // Нет прав: повторять бессмысленно.
  const forbidden = interpretRpc('a', 200, '"forbidden"')
  assert.equal(forbidden.status, 'rejected')
  assert.equal(forbidden.status === 'rejected' && forbidden.fatal, true)
  // Сбой сервера: повторим.
  assert.equal(interpretRpc('a', 503, '').status, 'retry')
})

test('an expired token is retried, never dropped', () => {
  // 401 значит «сессия истекла», а не «нет прав». Пометить операцию
  // fatal здесь — значит удалить правку из очереди навсегда: агент
  // увидит «очередь 0», а на сервере ничего не появится.
  const expired = interpretRpc('a', 401, '')
  assert.equal(expired.status, 'retry')
})

test('a project-level denial is fatal so the queue does not spin forever', () => {
  const denied = interpretRpc('a', 403, '')
  assert.equal(denied.status, 'rejected')
  assert.equal(denied.status === 'rejected' && denied.fatal, true)
})

test('an unknown RPC answer is retried, never dropped', () => {
  const r = interpretRpc('a', 200, '"что-то новое"')
  assert.equal(r.status, 'retry')
})

test('push sends one request per op so one failure cannot sink the batch', async () => {
  const fetchImpl = fakeFetch([{ status: 200, body: '"applied"' }, { status: 503 }])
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

test('pull asks only for newer changes when a cursor is known', async () => {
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
  await assert.rejects(() => transport.pull(null), /500/)
})

test('the full flush loop survives a server that answers duplicate', async () => {
  const fetchImpl = fakeFetch([{ status: 200, body: '"duplicate"' }])
  const transport = createSupabaseTransport(config, fetchImpl)
  const result = await flush([op('a')], transport)
  assert.equal(result.queue.length, 0)
  assert.equal(result.dropped.length, 1)
})

test('risk travels with the op so the server can gate relics', () => {
  assert.equal(riskOf(op('a', { payload: { risk: 'relic' } })), 'relic')
  assert.equal(riskOf(op('a', { payload: { risk: 'gray' } })), 'gray')
  assert.equal(riskOf(op('a', { payload: {} })), 'normal')
})

/* ==========================================================================
   АВТОРИЗАЦИЯ
   ========================================================================== */

const authBody = JSON.stringify({
  access_token: 'at',
  refresh_token: 'rt',
  expires_in: 3600,
  user: { id: 'u1', email: 'agent@koop.ru' },
})

test('a successful auth response becomes a session with expiry', () => {
  const now = Date.parse('2026-05-01T10:00:00.000Z')
  const s = parseAuthResponse(200, authBody, now)
  assert.ok(s)
  assert.equal(s.accessToken, 'at')
  assert.equal(s.refreshToken, 'rt')
  assert.equal(s.userId, 'u1')
  assert.equal(s.email, 'agent@koop.ru')
  assert.equal(s.expiresAt, now + 3600_000)
})

test('a failed or malformed auth response yields null', () => {
  assert.equal(parseAuthResponse(400, '{"error":"bad"}'), null)
  assert.equal(parseAuthResponse(200, 'not json'), null)
  assert.equal(parseAuthResponse(200, '{"access_token":"a"}'), null)
})

test('auth errors are shown in human language', () => {
  assert.match(authError(400, '{"error_description":"Invalid login credentials"}'), /Invalid login/)
  assert.match(authError(400, 'not json'), /неверный email/)
  assert.match(authError(429, ''), /подождите/)
})

test('signIn posts to the password grant and returns a session', async () => {
  const fetchImpl = fakeFetch([{ status: 200, body: authBody }])
  const res = await signIn('https://x', 'anon', 'agent@koop.ru', 'pw', fetchImpl)
  assert.ok(res.ok)
  assert.match(fetchImpl.calls[0], /grant_type=password/)
  assert.match(fetchImpl.bodies[0], /agent@koop\.ru/)
})

test('signIn reports a wrong password instead of throwing', async () => {
  const fetchImpl = fakeFetch([{ status: 400, body: '{"error_description":"Invalid login credentials"}' }])
  const res = await signIn('https://x', 'anon', 'a@b', 'bad', fetchImpl)
  assert.equal(res.ok, false)
  assert.match(res.ok === false ? res.error : '', /Invalid/)
})

test('signUp detects the "confirm your email" case', async () => {
  // Supabase возвращает пользователя без токенов, если включено подтверждение.
  const fetchImpl = fakeFetch([{ status: 200, body: JSON.stringify({ id: 'u1', email: 'a@b' }) }])
  const res = await signUp('https://x', 'anon', 'a@b', 'pw', fetchImpl)
  assert.ok(res.ok)
  assert.equal(res.needsConfirm, true)
  assert.equal(res.session, null)
})

test('refreshSession exchanges the refresh token for a new access token', async () => {
  const fetchImpl = fakeFetch([{ status: 200, body: authBody }])
  const s = await refreshSession('https://x', 'anon', 'rt', fetchImpl)
  assert.ok(s)
  assert.equal(s.accessToken, 'at')
  assert.match(fetchImpl.calls[0], /grant_type=refresh_token/)
})

/* ==========================================================================
   СХЕМА
   ========================================================================== */

test('the schema gates writing on the profile role, not client claims', () => {
  assert.match(SERVER_SCHEMA, /enable row level security/)
  // Роль берётся из profiles, а не из тела запроса.
  assert.match(SERVER_SCHEMA, /select role, agent_id into v_role, v_agent from profiles/)
  // Автор берётся из auth.uid().
  assert.match(SERVER_SCHEMA, /v_actor uuid := auth\.uid\(\)/)
})

test('direct inserts into the journal are forbidden', () => {
  assert.match(SERVER_SCHEMA, /no_direct_insert on registry_ops for insert to authenticated with check \(false\)/)
})

test('the op journal is idempotent by primary key', () => {
  assert.match(SERVER_SCHEMA, /op_id uuid primary key/)
  assert.match(SERVER_SCHEMA, /if v_exists then\s+return 'duplicate'/)
})

test('stock deltas are atomic and clamped at zero', () => {
  assert.match(SERVER_SCHEMA, /greatest\(0, stock\.qty \+/)
})

test('relics require chief or keeper on the server too', () => {
  assert.match(SERVER_SCHEMA, /if v_role not in \('chief','keeper'\) then return 'forbidden'/)
})

test('an agent may write only their own warehouse', () => {
  assert.match(SERVER_SCHEMA, /v_role = 'agent' and v_agent = p_payload->>'owner'/)
})

test('a new user gets a profile automatically, as an observer', () => {
  assert.match(SERVER_SCHEMA, /create trigger on_auth_user_created/)
  assert.match(SERVER_SCHEMA, /values \(new\.id, 'observer'/)
})
