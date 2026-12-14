import test from 'node:test'
import assert from 'node:assert/strict'
import {
  nextBatch,
  stuckOps,
  applyOutcomes,
  mergeStockDelta,
  resolvePrice,
  describeStatus,
  backoffMs,
  flush,
  initialSyncState,
  MAX_ATTEMPTS,
  type OutboxOp,
  type SyncTransport,
  type PushOutcome,
} from '../src/services/sync.ts'

const op = (opId: string, at: string, attempts = 0): OutboxOp => ({
  opId,
  at,
  actorId: 'u1',
  actorRole: 'officer',
  kind: 'stock',
  target: 't',
  targetId: 'iron',
  payload: { delta: 5 },
  attempts,
})

test('nextBatch sends oldest first and caps the batch', () => {
  const q = [op('c', '2026-01-03T00:00:00Z'), op('a', '2026-01-01T00:00:00Z'), op('b', '2026-01-02T00:00:00Z')]
  assert.deepEqual(nextBatch(q, 2).map((o) => o.opId), ['a', 'b'])
})

test('ops past the retry ceiling never block the queue', () => {
  const q = [op('dead', '2026-01-01T00:00:00Z', MAX_ATTEMPTS), op('live', '2026-01-02T00:00:00Z', 0)]
  assert.deepEqual(nextBatch(q).map((o) => o.opId), ['live'])
  assert.deepEqual(stuckOps(q).map((o) => o.opId), ['dead'])
})

test('applied and duplicate ops leave the queue', () => {
  const q = [op('a', '2026-01-01T00:00:00Z'), op('b', '2026-01-02T00:00:00Z')]
  const outcomes: PushOutcome[] = [
    { status: 'applied', opId: 'a' },
    { status: 'duplicate', opId: 'b' },
  ]
  const r = applyOutcomes(q, outcomes)
  assert.equal(r.queue.length, 0)
  assert.equal(r.dropped.length, 2)
})

test('a retry keeps the op and increments attempts', () => {
  const r = applyOutcomes([op('a', '2026-01-01T00:00:00Z', 2)], [{ status: 'retry', opId: 'a', reason: 'net' }])
  assert.equal(r.queue.length, 1)
  assert.equal(r.queue[0].attempts, 3)
})

test('a fatal rejection drops the op so it cannot wedge the queue', () => {
  const r = applyOutcomes([op('a', '2026-01-01T00:00:00Z')], [
    { status: 'rejected', opId: 'a', reason: 'forbidden', fatal: true },
  ])
  assert.equal(r.queue.length, 0)
  assert.equal(r.dropped[0].reason, 'forbidden')
})

test('stock deltas add up instead of overwriting', () => {
  // Two agents each brought 5 while offline.
  let qty = 10
  qty = mergeStockDelta(qty, 5)
  qty = mergeStockDelta(qty, 3)
  assert.equal(qty, 18)
})

test('stock never goes negative when two devices write off the same goods', () => {
  assert.equal(mergeStockDelta(6, -5), 1)
  assert.equal(mergeStockDelta(6, -5), 1)
  // Second write-off clamps at zero rather than producing -4.
  assert.equal(mergeStockDelta(1, -5), 0)
})

test('price conflicts resolve deterministically by time then opId', () => {
  const older = { price: 100, at: '2026-01-01T10:00:00Z', opId: 'aaa' }
  const newer = { price: 90, at: '2026-01-01T11:00:00Z', opId: 'bbb' }

  // The later timestamp wins regardless of argument order.
  assert.equal(resolvePrice(older, newer).price, 90)
  assert.equal(resolvePrice(newer, older).price, 90)
  // `winner` names the argument position, not the variable.
  assert.equal(resolvePrice(older, newer).winner, 'remote')
  assert.equal(resolvePrice(newer, older).winner, 'local')

  // Same instant: every device must pick the same winner (the greater opId),
  // otherwise the two phones disagree forever.
  const a = { price: 1, at: '2026-01-01T10:00:00Z', opId: 'aaa' }
  const b = { price: 2, at: '2026-01-01T10:00:00Z', opId: 'zzz' }
  assert.equal(resolvePrice(a, b).price, 2)
  assert.equal(resolvePrice(b, a).price, 2)
  assert.equal(resolvePrice(a, b).price, resolvePrice(b, a).price)
})

test('status labels follow the lore', () => {
  assert.equal(describeStatus({ ...initialSyncState, status: 'offline' }).label, 'тишина в эфире')
  assert.match(describeStatus({ ...initialSyncState, status: 'offline', pending: 3 }).label, /3 в очереди/)
  assert.match(describeStatus({ ...initialSyncState, status: 'online' }).label, /Эдем/)
  assert.match(describeStatus({ ...initialSyncState, status: 'syncing', pending: 2 }).label, /караван/)
  assert.match(describeStatus({ ...initialSyncState, status: 'error', lastError: 'timeout' }).label, /timeout/)
})

test('backoff grows and is capped', () => {
  assert.equal(backoffMs(0), 2000)
  assert.equal(backoffMs(1), 4000)
  assert.equal(backoffMs(2), 8000)
  assert.ok(backoffMs(50) <= 5 * 60 * 1000)
})

test('flush with an empty queue reports online without calling the transport', async () => {
  let called = false
  const transport: SyncTransport = {
    async push() {
      called = true
      return []
    },
    async pull() {
      return []
    },
  }
  const r = await flush([], transport)
  assert.equal(called, false)
  assert.equal(r.state.status, 'online')
  assert.equal(r.state.pending, 0)
})

test('a network failure keeps every op and reports offline', async () => {
  const q = [op('a', '2026-01-01T00:00:00Z'), op('b', '2026-01-02T00:00:00Z')]
  const transport: SyncTransport = {
    async push() {
      throw new Error('связь потеряна')
    },
    async pull() {
      return []
    },
  }
  const r = await flush(q, transport)
  assert.equal(r.queue.length, 2)
  assert.equal(r.state.status, 'offline')
  assert.match(r.state.lastError ?? '', /связь/)
  // Attempts still advance so a permanently failing op eventually stops retrying.
  assert.ok(r.queue.every((o) => o.attempts === 1))
})

test('a successful flush clears applied ops and reports pending correctly', async () => {
  const q = [op('a', '2026-01-01T00:00:00Z'), op('b', '2026-01-02T00:00:00Z')]
  const transport: SyncTransport = {
    async push(ops) {
      // Only the first one lands; the second must be retried.
      return ops.map((o): PushOutcome =>
        o.opId === 'a' ? { status: 'applied', opId: 'a' } : { status: 'retry', opId: o.opId, reason: 'busy' }
      )
    },
    async pull() {
      return []
    },
  }
  const r = await flush(q, transport)
  assert.equal(r.queue.length, 1)
  assert.equal(r.queue[0].opId, 'b')
  assert.equal(r.state.pending, 1)
  assert.ok(r.state.lastSyncAt)
})

test('a partially applied batch does not lose unsent ops', async () => {
  // Transport only answers for the first op — the rest must stay queued.
  const q = [op('a', '2026-01-01T00:00:00Z'), op('b', '2026-01-02T00:00:00Z'), op('c', '2026-01-03T00:00:00Z')]
  const transport: SyncTransport = {
    async push() {
      return [{ status: 'applied', opId: 'a' }]
    },
    async pull() {
      return []
    },
  }
  const r = await flush(q, transport)
  assert.deepEqual(r.queue.map((o) => o.opId), ['b', 'c'])
})
