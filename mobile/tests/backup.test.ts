import test from 'node:test'
import assert from 'node:assert/strict'
import {
  backupName,
  makeBackup,
  byteLength,
  shouldAutoBackup,
  rotate,
  validateBackupText,
  describeBackup,
  totalBytes,
  MAX_BACKUPS,
  AUTO_BACKUP_INTERVAL_MS,
} from '../src/services/backup.ts'
import { seed } from '../src/db/site.ts'
import { backupJson } from '../src/db/site.ts'
import type { BackupEntry } from '../src/services/backup.ts'

const AT = '2026-05-01T10:00:00.000Z'

test('a backup is valid JSON the site could read', () => {
  const { entry, json } = makeBackup(seed, 'manual', AT)
  assert.match(entry.name, /^koop-backup-2026-05-01T10-00-00-manual\.json$/)
  assert.equal(entry.bytes, byteLength(json))
  const parsed = JSON.parse(json) as Record<string, unknown>
  assert.equal(parsed.dataVersion, 7)
})

test('byteLength counts UTF-8, not characters', () => {
  assert.equal(byteLength('abc'), 3)
  assert.equal(byteLength('гайка'), 10) // 5 Cyrillic letters x 2 bytes
  assert.equal(byteLength(backupJson(seed)), Buffer.byteLength(backupJson(seed), 'utf8'))
  assert.ok(byteLength(backupJson(seed)) > 5_000)
})

test('a fresh install asks for a backup immediately', () => {
  assert.equal(shouldAutoBackup(null, seed, Date.parse(AT)), true)
})

test('the auto-backup interval is respected', () => {
  const last = AT
  const soon = Date.parse(AT) + 60_000
  assert.equal(shouldAutoBackup(last, seed, soon), false)
  const later = Date.parse(AT) + AUTO_BACKUP_INTERVAL_MS + 1
  assert.equal(shouldAutoBackup(last, seed, later), true)
})

test('an empty registry is never backed up', () => {
  const empty = { ...seed, resources: [] }
  assert.equal(shouldAutoBackup(null, empty, Date.parse(AT)), false)
})

test('an unreadable last-backup timestamp forces a backup', () => {
  assert.equal(shouldAutoBackup('мусор', seed, Date.parse(AT)), true)
})

test('rotation keeps the newest copies and returns the rest', () => {
  const entries: BackupEntry[] = Array.from({ length: MAX_BACKUPS + 4 }, (_, i) => ({
    name: `b${i}`,
    at: new Date(Date.parse(AT) + i * 1000).toISOString(),
    bytes: 100,
    origin: 'auto',
  }))
  const removed = rotate(entries)
  assert.equal(removed.length, 4)
  // The oldest ones go first.
  assert.deepEqual(removed.map((e) => e.name).sort(), ['b0', 'b1', 'b2', 'b3'])
})

test('rotation of a small set removes nothing', () => {
  assert.equal(rotate([]).length, 0)
  assert.equal(rotate([{ name: 'a', at: AT, bytes: 1, origin: 'auto' }]).length, 0)
})

test('corrupted backups are rejected before touching state', () => {
  assert.equal(validateBackupText('{ not json').ok, false)
  // A structurally wrong payload is rejected.
  assert.equal(validateBackupText(JSON.stringify({ players: 42 })).ok, false)
  assert.equal(validateBackupText(JSON.stringify({ faction: [{ id: 'iron', qty: -1 }] })).ok, false)
})

test('a minimal but valid site overlay restores the full price list', () => {
  // This is the important nuance: an empty overlay is a VALID site backup —
  // the site stores edits on top of the built-in price list, so a backup with
  // no edits still means "the whole catalog, unchanged".
  const r = validateBackupText(JSON.stringify({ edits: {}, custom: [], players: [] }))
  assert.ok(r.ok)
  assert.equal(r.registry.resources.length, seed.resources.length)
})

test('a real backup validates and restores', () => {
  const text = backupJson(seed)
  const r = validateBackupText(text)
  assert.ok(r.ok)
  assert.equal(r.registry.resources.length, seed.resources.length)
})

test('backup descriptions are human readable', () => {
  const d = describeBackup({ name: 'x', at: AT, bytes: 20_480, origin: 'auto' })
  assert.match(d, /авто/)
  assert.match(d, /20 КБ/)
})

test('total size sums every copy', () => {
  assert.equal(
    totalBytes([
      { name: 'a', at: AT, bytes: 10, origin: 'auto' },
      { name: 'b', at: AT, bytes: 15, origin: 'manual' },
    ]),
    25
  )
})

test('backup names are distinct per origin', () => {
  assert.notEqual(backupName(AT, 'auto'), backupName(AT, 'manual'))
})
