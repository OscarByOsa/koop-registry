/**
 * Домен «Реестра Кооперата».
 *
 * Two vocabularies live side by side, on purpose:
 *  - site vocabulary (tier/cat/priceLabel/out) — required for lossless import
 *    and export back into the website's JSON;
 *  - mobile vocabulary (origin/risk/supplier/verified/tags/trustLevel) — what
 *    the field agents actually need.
 *
 * `Resource` carries both, so a single resolved list can feed the UI and still
 * be written back into the site's overlay without translation loss.
 *
 * No `enum` anywhere: the app is compiled by Babel/Metro, but the pure logic in
 * `src/db` and `src/core` also runs directly under Node's type-stripping, which
 * only erases erasable syntax.
 */

/* ==========================================================================
   РОЛИ
   ========================================================================== */

/** Роль в Кооперате. Определяет, что агент вправе менять. */
export type Role = 'chief' | 'officer' | 'agent' | 'observer' | 'keeper'

/** Кто именно совершил действие — попадает в аудит. */
export interface Actor {
  /** Стабильный идентификатор устройства/аккаунта. */
  id: string
  role: Role
  /** Для роли `agent` — к чьему складу есть доступ. */
  agentId?: string
}

/* ==========================================================================
   РЕСУРС
   ========================================================================== */

/** Происхождение товара: Пустоши, Эдем или неизвестно. */
export type Origin = 'wasteland' | 'eden' | 'unknown'

/** Уровень риска сделки. `relic` — отдельный учёт. */
export type Risk = 'normal' | 'gray' | 'relic'

/** Строка прайса после применения правок. */
export interface Resource {
  /* --- поля сайта (обязательны для обратной совместимости) --- */
  id: string
  name: string
  price: number
  /** Подпись цены, если в прайсе диапазон («3–4»); иначе null. */
  priceLabel: string | null
  tier: string
  cat: string
  note: string | null
  /** true — позиция вне прайса (унаследована из старых данных). */
  out: boolean

  /* --- поля мобильного приложения --- */
  origin: Origin
  risk: Risk
  supplier: string
  /** Реликвия проверена хранителем. */
  verified: boolean
  tags: string[]
  description: string
  unit: string
  /** Скрыт из каталога, но остаётся на складах. */
  hidden: boolean
  /** Позиция в прайсе — порядок отображения. */
  order: number
}

/**
 * Наложение правок на прайс — ровно то, что сайт хранит в `state.edits`.
 * Дополнительные ключи (origin/risk/...) сайт переживает: он сливает объект
 * через `Object.assign`, а не пересобирает его по списку полей.
 */
export interface ResourcePatch {
  name?: string
  price?: number
  priceLabel?: string | null
  cat?: string
  tier?: string
  note?: string | null
  origin?: Origin
  risk?: Risk
  supplier?: string
  verified?: boolean
  tags?: string[]
  description?: string
  unit?: string
  hidden?: boolean
}

/* ==========================================================================
   СКЛАДЫ
   ========================================================================== */

/** Остатки: `resourceId -> количество`. */
export type Stock = Record<string, number>

/** Уровень доверия к агенту. */
export type TrustLevel = 'trusted' | 'neutral' | 'watched'

/** Агент Кооперата и его личный склад. */
export interface Agent {
  id: string
  name: string
  /** Подпись роли из сайта («Участник фракции», «Караванщик»…). */
  role: string
  stock: Stock
  /** Репутация в гайках/баллах — для «у кого искать». */
  reputation: number
  trustLevel: TrustLevel
}

/* ==========================================================================
   РЕЦЕПТЫ
   ========================================================================== */

/** Строка рецепта: что нужно и сколько. */
export interface RecipeLine {
  id: string
  name: string
  price: number
  need: number
  /** Сколько уже лежит на складе фракции. */
  have: number
}

/** Комплектация авто по системам. */
export interface AutoGroup {
  id: string
  title: string
  hint: string
  lines: RecipeLine[]
}

export interface AutoRecipe {
  id: 'auto'
  name: string
  /** Суммарная потребность по всему комплекту. */
  need: Stock
  groups: AutoGroup[]
}

/** Броня тир-5. */
export interface ArmorRecipe {
  id: string
  name: string
  /** Цена сета с надбавкой за сборку (как в прайсе). */
  price: number
  accent: string
  need: Stock
  lines: RecipeLine[]
}

/** Крафт из сетки 3×3. */
export interface CraftRecipe {
  id: string
  name: string
  /** id предмета-результата: `badcars:winch`, `ittems:...`. */
  item: string
  output: number
  /** 3 строки по 3 ячейки: id предмета или null («Пусто»). */
  grid: (string | null)[][]
  /** Потребность в позициях прайса — их можно хранить на складе. */
  need: Stock
  /** Предметы вне прайса (badcars/minecraft) — их склад не учитывает. */
  external: Stock
  /** Легенда: символ → id предмета. */
  legend: { key: string; itemId: string; name: string }[]
}

/* ==========================================================================
   РЕЕСТР
   ========================================================================== */

/** Версия схемы приложения. Сайт живёт на своей `dataVersion`. */
export const APP_SCHEMA_VERSION = 1

/**
 * Полный реестр. Это то, что приложение держит в памяти и в SQLite.
 *
 * `edits` / `custom` / `removed` / `autoNeed` хранятся отдельно от уже
 * разрешённого списка `resources`, потому что экспорт должен воспроизвести
 * сайт байт-в-байт: пустое наложение означает «прайс не правили», и кнопка
 * «Сброс к прайсу» на сайте остаётся осмысленной.
 */
export interface Registry {
  resources: Resource[]
  agents: Agent[]
  faction: Stock
  /** Отметки «уже есть на складе фракции» для крафта авто. */
  checked: string[]
  /** Переопределение количеств в комплекте авто (сайт: `autoNeed`). */
  autoNeed: Record<string, number>
  edits: Record<string, ResourcePatch>
  custom: SiteCustomResource[]
  removed: string[]
  schemaVersion: number
}

/** Ресурс, добавленный вручную. Живёт в сайте в `state.custom`. */
export interface SiteCustomResource {
  id: string
  name: string
  price: number
  tier: string
  cat: string
  priceLabel?: string | null
  note?: string | null
  out?: boolean
  origin?: Origin
  risk?: Risk
  supplier?: string
  verified?: boolean
  tags?: string[]
  description?: string
  unit?: string
  hidden?: boolean
}

/* ==========================================================================
   АУДИТ
   ========================================================================== */

export type AuditKind =
  | 'price'
  | 'stock'
  | 'resource'
  | 'agent'
  | 'check'
  | 'import'
  | 'reset'
  | 'role'

/** Запись аудита: кто, что, когда, старое/новое. */
export interface AuditEntry {
  id: string
  at: string
  actorId: string
  actorRole: Role
  kind: AuditKind
  /** Человекочитаемая цель: имя ресурса, агента, «каталог». */
  target: string
  targetId: string
  before: unknown
  after: unknown
  /** Уровень риска на момент записи — для «теневого журнала». */
  risk: Risk
}

/* ==========================================================================
   СИНХРОНИЗАЦИЯ
   ========================================================================== */

export type SyncStatus = 'online' | 'offline' | 'syncing' | 'error'

/** Одна операция в очереди на отправку. */
export interface OutboxOp {
  /** UUID операции — сервер дедуплицирует по нему при повторах. */
  opId: string
  at: string
  actorId: string
  actorRole: Role
  kind: AuditKind
  target: string
  targetId: string
  /** Полезная нагрузка: дельта остатка, новая цена и т.п. */
  payload: Record<string, unknown>
  /**
   * Риск операции: обычная сделка, серая или реликвия.
   *
   * Нужен серверу: реликвии может править только Глава и Хранитель, и без
   * этого поля сервер не отличит реликтовую сделку от обычной — проверка
   * прав прошла бы для всех.
   */
  risk?: Risk
  /** Сколько раз пытались отправить. */
  attempts: number
}
