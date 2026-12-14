/**
 * SQLite-драйвер: одна транзакция на правку.
 *
 * Контракт, ради которого этот файл существует:
 *
 *   applyMutation(m) пишет СНИМОК + АУДИТ + OUTBOX одной транзакцией.
 *
 * Если приложение убьют между записью снимка и очередью, правка либо есть
 * целиком (и уедет на сервер), либо её нет вовсе. Половинчатого состояния,
 * при котором агент видит новое количество, а Кооперат — старое, не бывает.
 *
 * Драйвер — `expo-sqlite` (sync API). WatermelonDB здесь избыточен: модель
 * данных документная (реестр = один JSON), а не табличная сетка.
 */

import * as SQLite from 'expo-sqlite'
import type { AuditEntry, OutboxOp, Registry } from '../model.ts'
import { MIGRATIONS, SCHEMA_VERSION } from './schema.ts'
import { seed } from './site.ts'
import type { Mutation } from '../core/registry.ts'

const DB_NAME = 'koop.db'

let db: SQLite.SQLiteDatabase | null = null

/** Открывает БД и применяет миграции. Идемпотентно. */
export function openDatabase(): SQLite.SQLiteDatabase {
  if (db) return db
  const handle = SQLite.openDatabaseSync(DB_NAME)
  handle.execSync('PRAGMA journal_mode = WAL;')
  handle.execSync('PRAGMA foreign_keys = ON;')
  migrate(handle)
  db = handle
  return handle
}

/**
 * Применяет недостающие миграции по порядку.
 *
 * Первая миграция создаёт саму таблицу `meta`, поэтому читать версию из неё
 * до применения миграций нельзя: на чистой установке такой таблицы ещё нет
 * и запрос падает с «no such table: meta». Читаем версию только если таблица
 * существует.
 */
function migrate(handle: SQLite.SQLiteDatabase): void {
  let current = 0
  const hasMeta = handle.getFirstSync<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'meta'`
  )
  if (hasMeta) {
    const row = handle.getFirstSync<{ value: string }>(
      `SELECT value FROM meta WHERE key = 'schema_version'`
    )
    current = row ? Number(row.value) || 0 : 0
  }
  if (current >= SCHEMA_VERSION) return

  for (const m of MIGRATIONS) {
    // Применяем только те, что ещё не применены.
    if (m.to <= current) continue
    handle.withTransactionSync(() => {
      for (const sql of m.statements) handle.execSync(sql)
    })
  }
}

/** Читает реестр. Пустая БД — эталонный прайс. */
/**
 * Сохраняет снимок реестра без записи в аудит и очередь.
 *
 * Нужно для слияния изменений с сервера: там нет локальной операции,
 * которую надо отправить обратно, но снимок обязан обновиться — иначе
 * после перезапуска приложение вернётся к состоянию до синхронизации.
 */
export function saveRegistry(handle: SQLite.SQLiteDatabase, registry: Registry, at: string): void {
  handle.withTransactionSync(() => {
    handle.runSync(
      `INSERT INTO registry (id, payload, updated_at) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      [JSON.stringify(registry), at]
    )
  })
}

export function loadRegistry(handle: SQLite.SQLiteDatabase): Registry {
  const row = handle.getFirstSync<{ payload: string }>(`SELECT payload FROM registry WHERE id = 1`)
  if (!row) return seed
  try {
    return JSON.parse(row.payload) as Registry
  } catch {
    // Битый снимок не должен превращаться в пустое приложение.
    return seed
  }
}

/** Последние записи аудита (новые первыми). */
export function loadAudit(handle: SQLite.SQLiteDatabase, limit = 500): AuditEntry[] {
  const rows = handle.getAllSync<{
    id: string
    at: string
    actor_id: string
    actor_role: string
    kind: string
    target: string
    target_id: string
    before_json: string | null
    after_json: string | null
    risk: string
  }>(`SELECT * FROM audit ORDER BY at DESC LIMIT ?`, [limit])

  return rows.map((r) => ({
    id: r.id,
    at: r.at,
    actorId: r.actor_id,
    actorRole: r.actor_role as AuditEntry['actorRole'],
    kind: r.kind as AuditEntry['kind'],
    target: r.target,
    targetId: r.target_id,
    before: r.before_json ? safeParse(r.before_json) : null,
    after: r.after_json ? safeParse(r.after_json) : null,
    risk: r.risk as AuditEntry['risk'],
  }))
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

/** Очередь на отправку. */
export function loadOutbox(handle: SQLite.SQLiteDatabase): OutboxOp[] {
  const rows = handle.getAllSync<{
    op_id: string
    at: string
    actor_id: string
    actor_role: string
    kind: string
    target: string
    target_id: string
    payload_json: string
    attempts: number
  }>(`SELECT * FROM outbox ORDER BY at ASC`)

  return rows.map((r) => ({
    opId: r.op_id,
    at: r.at,
    actorId: r.actor_id,
    actorRole: r.actor_role as OutboxOp['actorRole'],
    kind: r.kind as OutboxOp['kind'],
    target: r.target,
    targetId: r.target_id,
    payload: safeParse(r.payload_json) as Record<string, unknown>,
    attempts: r.attempts,
  }))
}

/**
 * Применяет мутацию: снимок, аудит, очередь и нормализованные остатки —
 * одной транзакцией.
 */
export function applyMutation(handle: SQLite.SQLiteDatabase, mutation: Mutation): void {
  const { registry, audit, outbox } = mutation
  handle.withTransactionSync(() => {
    handle.runSync(
      `INSERT INTO registry (id, payload, updated_at) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      [JSON.stringify(registry), audit.at]
    )

    handle.runSync(
      `INSERT INTO audit (id, at, actor_id, actor_role, kind, target, target_id, before_json, after_json, risk, synced)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        audit.id,
        audit.at,
        audit.actorId,
        audit.actorRole,
        audit.kind,
        audit.target,
        audit.targetId,
        JSON.stringify(audit.before ?? null),
        JSON.stringify(audit.after ?? null),
        audit.risk,
      ]
    )

    handle.runSync(
      `INSERT INTO outbox (op_id, at, actor_id, actor_role, kind, target, target_id, payload_json, attempts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        outbox.opId,
        outbox.at,
        outbox.actorId,
        outbox.actorRole,
        outbox.kind,
        outbox.target,
        outbox.targetId,
        JSON.stringify(outbox.payload),
      ]
    )

    syncStockLines(handle, registry)
    syncResourceIndex(handle, registry)
    recordPrice(handle, outbox)
  })
}

/** Переписывает нормализованные остатки (нужны для быстрого поиска и дефицита). */
function syncStockLines(handle: SQLite.SQLiteDatabase, registry: Registry): void {
  handle.execSync('DELETE FROM stock_line')
  const insert = (owner: string, stock: Record<string, number>) => {
    for (const [resourceId, qty] of Object.entries(stock)) {
      if (qty <= 0) continue
      handle.runSync(
        `INSERT INTO stock_line (owner, resource_id, qty) VALUES (?, ?, ?)
         ON CONFLICT(owner, resource_id) DO UPDATE SET qty = excluded.qty`,
        [owner, resourceId, qty]
      )
    }
  }
  insert('faction', registry.faction)
  for (const a of registry.agents) insert(a.id, a.stock)
}

/** Обновляет денормализованный индекс ресурсов. */
function syncResourceIndex(handle: SQLite.SQLiteDatabase, registry: Registry): void {
  handle.execSync('DELETE FROM resource_index')
  for (const r of registry.resources) {
    handle.runSync(
      `INSERT INTO resource_index (id, name, name_lower, cat, tier, price, origin, risk, hidden, ord, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.id,
        r.name,
        r.name.toLowerCase(),
        r.cat,
        r.tier,
        r.price,
        r.origin,
        r.risk,
        r.hidden ? 1 : 0,
        r.order,
        r.tags.join(' '),
      ]
    )
  }
}

/** Пишет точку в историю цен, если операция — изменение цены. */
function recordPrice(handle: SQLite.SQLiteDatabase, op: OutboxOp): void {
  if (op.kind !== 'price') return
  const price = Number(op.payload.price)
  if (!Number.isFinite(price)) return
  handle.runSync(
    `INSERT INTO price_history (id, resource_id, price, at, actor_id) VALUES (?, ?, ?, ?, ?)`,
    [op.opId, op.targetId, Math.trunc(price), op.at, op.actorId]
  )
}

/** История цен по ресурсу (для sparkline). */
export function priceHistory(
  handle: SQLite.SQLiteDatabase,
  resourceId: string,
  limit = 30
): { price: number; at: string }[] {
  return handle.getAllSync<{ price: number; at: string }>(
    `SELECT price, at FROM price_history WHERE resource_id = ? ORDER BY at DESC LIMIT ?`,
    [resourceId, limit]
  )
}

/** Сохраняет настройки (тема, язык, роль). */
export function saveSettings(handle: SQLite.SQLiteDatabase, settings: Record<string, unknown>): void {
  handle.withTransactionSync(() => {
    for (const [key, value] of Object.entries(settings)) {
      handle.runSync(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [key, JSON.stringify(value)]
      )
    }
  })
}

/** Читает настройки. */
export function loadSettings(handle: SQLite.SQLiteDatabase): Record<string, unknown> {
  const rows = handle.getAllSync<{ key: string; value: string }>(`SELECT key, value FROM settings`)
  const out: Record<string, unknown> = {}
  for (const r of rows) {
    try {
      out[r.key] = JSON.parse(r.value)
    } catch {
      out[r.key] = r.value
    }
  }
  return out
}

/** Убирает отправленные операции из очереди. */
export function clearOutbox(handle: SQLite.SQLiteDatabase, opIds: readonly string[]): void {
  if (!opIds.length) return
  handle.withTransactionSync(() => {
    for (const id of opIds) handle.runSync(`DELETE FROM outbox WHERE op_id = ?`, [id])
  })
}

/** Увеличивает счётчик попыток у «застрявшей» операции. */
export function bumpAttempts(handle: SQLite.SQLiteDatabase, opId: string): void {
  handle.runSync(`UPDATE outbox SET attempts = attempts + 1 WHERE op_id = ?`, [opId])
}

/** Полный сброс локальной БД (выход из аккаунта). */
export function wipeDatabase(handle: SQLite.SQLiteDatabase): void {
  handle.withTransactionSync(() => {
    handle.execSync('DELETE FROM registry; DELETE FROM audit; DELETE FROM outbox; DELETE FROM stock_line; DELETE FROM resource_index; DELETE FROM settings; DELETE FROM price_history; DELETE FROM qr_tag; DELETE FROM agent_ping;')
  })
}
