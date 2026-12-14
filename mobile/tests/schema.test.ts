import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MIGRATIONS,
  SCHEMA_VERSION,
  currentVersion,
  pendingMigrations,
  migrationPlan,
  createSchema,
} from '../src/db/schema.ts'

test('migrations form an unbroken chain from 0 to the current version', () => {
  const sorted = [...MIGRATIONS].sort((a, b) => a.from - b.from)
  assert.equal(sorted[0].from, 0)
  for (let i = 1; i < sorted.length; i++) {
    // Each migration starts exactly where the previous one ended.
    assert.equal(sorted[i].from, sorted[i - 1].to, `gap before ${sorted[i].name}`)
    assert.equal(sorted[i].to, sorted[i].from + 1, `${sorted[i].name} must advance by one`)
  }
  assert.equal(sorted[sorted.length - 1].to, SCHEMA_VERSION)
})

test('every migration has statements and a name', () => {
  for (const m of MIGRATIONS) {
    assert.ok(m.name.length > 0)
    assert.ok(m.statements.length > 0, `${m.name} has no statements`)
    for (const sql of m.statements) {
      assert.ok(sql.trim().length > 0)
      assert.match(sql.trim(), /^(CREATE|INSERT|ALTER|DELETE|UPDATE|PRAGMA)/i)
    }
  }
})

test('currentVersion reads the meta row and tolerates a missing one', () => {
  assert.equal(currentVersion([]), 0)
  assert.equal(currentVersion([{ key: 'schema_version', value: '2' }]), 2)
  // Corrupt values must not wedge the app at an impossible version.
  assert.equal(currentVersion([{ key: 'schema_version', value: 'мусор' }]), 0)
})

test('a fresh install applies every migration', () => {
  assert.equal(pendingMigrations(0).length, MIGRATIONS.length)
  const plan = migrationPlan(0)
  assert.equal(plan.to, SCHEMA_VERSION)
  assert.ok(plan.statements.length > 0)
})

test('an up-to-date database applies nothing', () => {
  assert.equal(pendingMigrations(SCHEMA_VERSION).length, 0)
  const plan = migrationPlan(SCHEMA_VERSION)
  assert.equal(plan.to, SCHEMA_VERSION)
  assert.equal(plan.statements.length, 0)
})

test('an outdated database applies only the missing migrations', () => {
  const pending = pendingMigrations(2)
  assert.ok(pending.length > 0)
  for (const m of pending) assert.ok(m.from >= 2)

  const plan = migrationPlan(2)
  assert.equal(plan.to, SCHEMA_VERSION)
  // Version 3 introduced QR tags, price history and agent presence.
  const joined = plan.statements.join('\n')
  assert.match(joined, /qr_tag/)
  assert.match(joined, /price_history/)
  assert.match(joined, /agent_ping/)
})

test('createSchema builds the whole database from scratch', () => {
  const sql = createSchema().join('\n')
  for (const table of ['meta', 'registry', 'stock_line', 'audit', 'outbox', 'resource_index', 'settings', 'qr_tag', 'price_history']) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`), `missing table ${table}`)
  }
})

test('the registry table is a singleton document', () => {
  const sql = createSchema().join('\n')
  assert.match(sql, /registry[\s\S]*CHECK \(id = 1\)/)
})

test('stock quantities cannot go negative in the schema', () => {
  const sql = createSchema().join('\n')
  assert.match(sql, /qty INTEGER NOT NULL DEFAULT 0 CHECK \(qty >= 0\)/)
})

test('migration statements are idempotent where it matters', () => {
  const sql = createSchema().join('\n')
  // Re-running must not fail on existing tables or indexes.
  const creates = sql.match(/CREATE (TABLE|INDEX)(?! IF NOT EXISTS)/g)
  assert.equal(creates, null, 'all CREATE statements must use IF NOT EXISTS')
})
