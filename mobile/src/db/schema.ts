/**
 * Схема локальной БД и миграции.
 *
 * Здесь только SQL и чистые функции над строками таблиц — никакого
 * `expo-sqlite`. Причина: миграции обязаны быть проверяемыми без телефона.
 * Драйвер (`expo-sqlite` / WatermelonDB) подключается в `client.ts`.
 *
 * Модель хранения выбрана осознанно:
 *  - реестр лежит «снимком» в одной строке `registry` (JSON): импорт/экспорт
 *    сайта — это операция над целым документом, а не над строками;
 *  - остатки дополнительно разложены в `stock_line` — по ним идут поиск,
 *    дефицит и сравнение складов без разбора всего JSON;
 *  - аудит и очередь синхронизации — отдельные таблицы, потому что это
 *    append-only журналы, и они должны переживать сбой записи снимка.
 *
 * ВАЖНО: каждая операция «снимок + остатки + аудит + outbox» идёт ОДНОЙ
 * транзакцией. Иначе агент в глубине Пустошей получит снимок без записи в
 * очередь и правка не доедет до Кооперата.
 */

/** Версия схемы БД. Растёт вместе с миграциями ниже. */
export const SCHEMA_VERSION = 3

/** Одна миграция: с версии `from` на `to`. */
export interface Migration {
  from: number
  to: number
  name: string
  /** Выполняется в транзакции. */
  statements: string[]
}

/**
 * Миграции по порядку. Каждая применяется ровно один раз и записывается в
 * `schema_migrations`, поэтому повторный запуск безопасен.
 */
export const MIGRATIONS: readonly Migration[] = [
  {
    from: 0,
    to: 1,
    name: 'initial',
    statements: [
      `CREATE TABLE IF NOT EXISTS meta (
         key TEXT PRIMARY KEY NOT NULL,
         value TEXT NOT NULL
       );`,
      // Снимок реестра: один документ, ровно то, что уходит в бэкап сайта.
      `CREATE TABLE IF NOT EXISTS registry (
         id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
         payload TEXT NOT NULL,
         updated_at TEXT NOT NULL
       );`,
      // Остатки в нормализованном виде: быстрый поиск, дефицит, матрица.
      `CREATE TABLE IF NOT EXISTS stock_line (
         owner TEXT NOT NULL,
         resource_id TEXT NOT NULL,
         qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
         PRIMARY KEY (owner, resource_id)
       );`,
      `CREATE INDEX IF NOT EXISTS idx_stock_resource ON stock_line (resource_id);`,
      // Аудит: append-only.
      `CREATE TABLE IF NOT EXISTS audit (
         id TEXT PRIMARY KEY NOT NULL,
         at TEXT NOT NULL,
         actor_id TEXT NOT NULL,
         actor_role TEXT NOT NULL,
         kind TEXT NOT NULL,
         target TEXT NOT NULL,
         target_id TEXT NOT NULL,
         before_json TEXT,
         after_json TEXT,
         risk TEXT NOT NULL DEFAULT 'normal',
         synced INTEGER NOT NULL DEFAULT 0
       );`,
      `CREATE INDEX IF NOT EXISTS idx_audit_at ON audit (at DESC);`,
      `CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit (actor_id, at DESC);`,
      // Очередь синхронизации.
      `CREATE TABLE IF NOT EXISTS outbox (
         op_id TEXT PRIMARY KEY NOT NULL,
         at TEXT NOT NULL,
         actor_id TEXT NOT NULL,
         actor_role TEXT NOT NULL,
         kind TEXT NOT NULL,
         target TEXT NOT NULL,
         target_id TEXT NOT NULL,
         payload_json TEXT NOT NULL,
         attempts INTEGER NOT NULL DEFAULT 0,
         last_error TEXT
       );`,
      `CREATE INDEX IF NOT EXISTS idx_outbox_at ON outbox (at);`,
      `INSERT INTO meta (key, value) VALUES ('schema_version', '1')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    ],
  },
  {
    from: 1,
    to: 2,
    name: 'resource-index-and-settings',
    statements: [
      // Денормализованный индекс ресурсов: поиск с fuzzy-фильтром на телефоне
      // не должен разбирать JSON всего реестра на каждый символ.
      `CREATE TABLE IF NOT EXISTS resource_index (
         id TEXT PRIMARY KEY NOT NULL,
         name TEXT NOT NULL,
         name_lower TEXT NOT NULL,
         cat TEXT NOT NULL,
         tier TEXT NOT NULL,
         price INTEGER NOT NULL DEFAULT 0,
         origin TEXT NOT NULL DEFAULT 'unknown',
         risk TEXT NOT NULL DEFAULT 'normal',
         hidden INTEGER NOT NULL DEFAULT 0,
         ord INTEGER NOT NULL DEFAULT 0,
         tags TEXT NOT NULL DEFAULT ''
       );`,
      `CREATE INDEX IF NOT EXISTS idx_resource_name ON resource_index (name_lower);`,
      `CREATE INDEX IF NOT EXISTS idx_resource_risk ON resource_index (risk);`,
      `CREATE INDEX IF NOT EXISTS idx_resource_tier ON resource_index (tier, ord);`,
      // Настройки: тема, язык, роль, акцент.
      `CREATE TABLE IF NOT EXISTS settings (
         key TEXT PRIMARY KEY NOT NULL,
         value TEXT NOT NULL
       );`,
      `INSERT INTO meta (key, value) VALUES ('schema_version', '2')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    ],
  },
  {
    from: 2,
    to: 3,
    name: 'qr-and-price-history',
    statements: [
      // QR-метки: ящик, реликвия, склад. Код привязан к сущности реестра.
      `CREATE TABLE IF NOT EXISTS qr_tag (
         code TEXT PRIMARY KEY NOT NULL,
         kind TEXT NOT NULL,
         ref_id TEXT NOT NULL,
         label TEXT NOT NULL DEFAULT '',
         created_at TEXT NOT NULL
       );`,
      `CREATE INDEX IF NOT EXISTS idx_qr_ref ON qr_tag (kind, ref_id);`,
      // История цен: sparkline и «кто двигал рынок».
      `CREATE TABLE IF NOT EXISTS price_history (
         id TEXT PRIMARY KEY NOT NULL,
         resource_id TEXT NOT NULL,
         price INTEGER NOT NULL,
         at TEXT NOT NULL,
         actor_id TEXT NOT NULL
       );`,
      `CREATE INDEX IF NOT EXISTS idx_price_history ON price_history (resource_id, at DESC);`,
      // Метка «сердцебиения» агента — для «тишина от агента N часов».
      `CREATE TABLE IF NOT EXISTS agent_ping (
         agent_id TEXT PRIMARY KEY NOT NULL,
         last_seen TEXT NOT NULL
       );`,
      `INSERT INTO meta (key, value) VALUES ('schema_version', '3')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    ],
  },
]

/** Текущая версия схемы, записанная в БД (0 — пустая база). */
export function currentVersion(rows: { key: string; value: string }[]): number {
  const row = rows.find((r) => r.key === 'schema_version')
  const n = row ? Number(row.value) : 0
  return Number.isFinite(n) ? n : 0
}

/** Миграции, которые ещё нужно применить, по порядку. */
export function pendingMigrations(version: number): Migration[] {
  return MIGRATIONS.filter((m) => m.from >= version).sort((a, b) => a.from - b.from)
}

/**
 * План миграции в виде плоского списка SQL + запись новой версии.
 * Драйвер выполняет всё это одной транзакцией.
 */
export function migrationPlan(from: number): { to: number; statements: string[] } {
  const pending = pendingMigrations(from)
  const statements: string[] = []
  for (const m of pending) statements.push(...m.statements)
  const to = pending.length ? pending[pending.length - 1].to : from
  return { to, statements }
}

/** Полная схема «с нуля» — удобно для тестов и для чистой установки. */
export function createSchema(): string[] {
  return migrationPlan(0).statements
}
