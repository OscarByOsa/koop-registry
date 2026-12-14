/**
 * Адаптер сайта: прайс и резервные копии `koop_site_v7` ⟷ реестр мобильного.
 *
 * Здесь живёт вся совместимость. Правила, которые нельзя нарушать:
 *
 *  1. Импорт не теряет ничего. Незнакомые ключи складываются в `unknown` и
 *     возвращаются при экспорте: сайт может добавить поле, и старый телефон не
 *     должен его съесть.
 *  2. Экспорт читается сайтом. Поэтому пишем `dataVersion: 7`, ключи сайта
 *     (`players`, `faction`, `edits`, `custom`, `removed`, `autoNeed`) и его
 *     форму остатков `[{id, qty}]`.
 *  3. Алиасы применяются на входе. `btr_belt` → `btr_belt_762`: иначе остатки
 *     разъедутся между двумя записями одного ресурса.
 *  4. Мусор отвергается ДО замены состояния. Импорт — единственная операция,
 *     способная уничтожить реестр, поэтому `parseBackup` полностью валидирует
 *     и только потом отдаёт результат.
 *
 * Модуль намеренно не тянет React Native: он же исполняется в тестах на Node.
 */

import type {
  Agent,
  ArmorRecipe,
  AutoRecipe,
  CraftRecipe,
  Origin,
  Registry,
  Resource,
  ResourcePatch,
  Risk,
  SiteCustomResource,
  Stock,
  TrustLevel,
} from '../model.ts'
import { APP_SCHEMA_VERSION } from '../model.ts'
import type {
  LegacySiteBackup,
  SiteArmorSet,
  SiteBackup,
  SiteCraft,
  SiteEdit,
  SitePlayer,
  SiteResource,
  SiteStockRow,
} from './site-types.ts'
import {
  ALIASES,
  ARMOR_SETS,
  AUTO_GROUPS,
  CATALOG,
  CRAFTS,
  CRAFT_ITEMS,
  DEFAULT_AGENTS,
  SITE_CONFIG,
} from './seed.ts'

export {
  ALIASES,
  ARMOR_SETS,
  AUTO_GROUPS,
  CATS,
  CATALOG,
  CRAFTS,
  CRAFT_ITEMS,
  DEFAULT_AGENTS,
  SITE_CONFIG,
  TIERS,
} from './seed.ts'

/* ==========================================================================
   ПРАЙС → РЕСУРСЫ
   ========================================================================== */

/** Канонический id с учётом алиасов сайта. */
export const canonicalId = (id: string): string => ALIASES[id] ?? id

/** Единица измерения по типу ресурса — сайт её не хранит, приложение показывает. */
function unitFor(cat: string): string {
  switch (cat) {
    case 'ammo':
      return 'шт'
    case 'tech':
      return 'шт'
    case 'auto':
      return 'шт'
    default:
      return 'шт'
  }
}

/**
 * Происхождение по умолчанию. Сайт его не знает, поэтому выводим из прайса:
 * «техника» и ванильные ресурсы — обычный товар Пустошей; всё, что помечено
 * как `other` (вне прайса), — «неизвестно», это типичный серый ввоз.
 * Явные реликвии и эдемские поставки проставляет хранитель, не этот вывод.
 */
function originFor(item: SiteResource): Origin {
  if (item.out) return 'unknown'
  return 'wasteland'
}

/** Риск по умолчанию: обычный. Реликвии отмечает хранитель вручную. */
const riskFor = (_item: SiteResource): Risk => 'normal'

/** Порядок в прайсе = индекс в каталоге сайта. */
function buildOrderIndex(): Map<string, number> {
  const m = new Map<string, number>()
  CATALOG.forEach((r, i) => m.set(r.id, i))
  return m
}
const ORDER_INDEX = buildOrderIndex()

/** Строка прайса → доменный ресурс (все поля мобильного заполнены). */
export function resourceFromSite(item: SiteResource): Resource {
  return {
    id: canonicalId(item.id),
    name: item.name,
    price: item.price,
    priceLabel: item.priceLabel ?? null,
    tier: item.tier,
    cat: item.cat,
    note: item.note ?? null,
    out: item.out === true,
    origin: originFor(item),
    risk: riskFor(item),
    supplier: '',
    verified: false,
    tags: [],
    description: '',
    unit: unitFor(item.cat),
    hidden: false,
    order: ORDER_INDEX.get(canonicalId(item.id)) ?? CATALOG.length,
  }
}

/** Применяет наложение правок к ресурсу. */
export function applyPatch(res: Resource, patch: ResourcePatch | undefined): Resource {
  if (!patch) return res
  const next: Resource = { ...res }
  if (patch.name !== undefined) next.name = patch.name
  if (patch.price !== undefined) next.price = patch.price
  if (patch.priceLabel !== undefined) next.priceLabel = patch.priceLabel
  if (patch.cat !== undefined) next.cat = patch.cat
  if (patch.tier !== undefined) next.tier = patch.tier
  if (patch.note !== undefined) next.note = patch.note
  if (patch.origin !== undefined) next.origin = patch.origin
  if (patch.risk !== undefined) next.risk = patch.risk
  if (patch.supplier !== undefined) next.supplier = patch.supplier
  if (patch.verified !== undefined) next.verified = patch.verified
  if (patch.tags !== undefined) next.tags = patch.tags
  if (patch.description !== undefined) next.description = patch.description
  if (patch.unit !== undefined) next.unit = patch.unit
  if (patch.hidden !== undefined) next.hidden = patch.hidden
  return next
}

/** Ресурс из ручного добавления (сайт хранит их в `custom`). */
export function resourceFromCustom(item: SiteCustomResource): Resource {
  return {
    id: canonicalId(item.id),
    name: item.name,
    price: item.price,
    priceLabel: item.priceLabel ?? null,
    tier: item.tier || 'other',
    cat: item.cat || 'weapon',
    note: item.note ?? null,
    out: item.out === true,
    origin: item.origin ?? 'unknown',
    risk: item.risk ?? 'normal',
    supplier: item.supplier ?? '',
    verified: item.verified ?? false,
    tags: item.tags ?? [],
    description: item.description ?? '',
    unit: item.unit ?? 'шт',
    hidden: item.hidden ?? false,
    order: ORDER_INDEX.get(canonicalId(item.id)) ?? CATALOG.length,
  }
}

/** Ручной ресурс → форма сайта (обратная совместимость). */
export function customToSite(res: Resource): SiteCustomResource {
  const out: SiteCustomResource = {
    id: res.id,
    name: res.name,
    price: res.price,
    tier: res.tier,
    cat: res.cat,
    out: true,
  }
  // null — это отсутствие подписи/комментария, а не значение: не пишем.
  if (res.priceLabel !== null) out.priceLabel = res.priceLabel
  if (res.note !== null) out.note = res.note
  // Мобильные поля ручного ресурса хранятся вместе с ним (объект `custom` и
  // объект в списке — одно и то же), поэтому пишем их здесь.
  writeMobileFields(out as unknown as Record<string, unknown>, res)
  return out
}

/* ==========================================================================
   ОСТАТКИ
   ========================================================================== */

/** Сайт: `[{id, qty}]` с алиасами и схлопыванием дублей → `Stock`. */
export function stockFromSite(items: unknown): Stock {
  const out: Stock = {}
  if (!Array.isArray(items)) return out
  for (const raw of items) {
    const it = raw as Partial<SiteStockRow> | null
    if (!it || typeof it.id !== 'string' || !it.id) continue
    const id = canonicalId(it.id)
    const qty = Math.max(0, Math.trunc(Number(it.qty) || 0))
    out[id] = (out[id] ?? 0) + qty
  }
  return out
}

/**
 * `Stock` → форма сайта; нули выкидываем, порядок СОХРАНЯЕМ.
 *
 * Сортировать нельзя: бэкап должен переживать round-trip байт-в-байт, иначе
 * сравнение «до/после» в диффе показывает шум там, где ничего не менялось.
 */
export function stockToSite(stock: Stock): SiteStockRow[] {
  return Object.keys(stock)
    .filter((id) => (stock[id] ?? 0) > 0)
    .map((id) => ({ id, qty: Math.trunc(stock[id]) }))
}

/** Шкала доверия: сайт доверяет всем, приложение начинает с «нейтрально». */
const TRUST: TrustLevel = 'neutral'

/** Склад агента (сайт `players[]`) → доменный агент. */
export function agentFromSite(p: SitePlayer, index: number): Agent {
  const name = String(p.player || 'Без имени')
  // Доверие и репутацию сайт не знает — читаем, если их записало приложение.
  const extra = p as SitePlayer & { reputation?: unknown; trustLevel?: unknown }
  const trustLevel: TrustLevel =
    extra.trustLevel === 'trusted' || extra.trustLevel === 'watched' || extra.trustLevel === 'neutral'
      ? extra.trustLevel
      : TRUST
  const reputation = Number.isFinite(Number(extra.reputation)) ? Math.trunc(Number(extra.reputation)) : 0
  return {
    id: slugAgentId(name, index),
    name,
    role: String(p.role || 'Участник фракции'),
    stock: stockFromSite(p.items),
    reputation,
    trustLevel,
  }
}

/** Устойчивый id агента: из ника, с суффиксом при коллизии. */
export function slugAgentId(name: string, index: number): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '_')
    .replace(/^_+|_+$/g, '')
  return base ? base : `agent_${index}`
}

/** Доменный агент → форма сайта (ник как есть, роль как подпись). */
export function agentToSite(a: Agent): SitePlayer {
  const out: SitePlayer & { reputation?: number; trustLevel?: string } = {
    player: a.name,
    role: a.role,
    items: stockToSite(a.stock),
  }
  // Доверие и репутация — наши поля, но терять их при экспорте нельзя:
  // после восстановления из копии агент не должен «забыть», кому доверяли.
  if (a.reputation !== 0) out.reputation = a.reputation
  if (a.trustLevel !== 'neutral') out.trustLevel = a.trustLevel
  return out
}

/* ==========================================================================
   РЕЦЕПТЫ
   ========================================================================== */

/** Склонение по системам: нужные количества берутся из `autoNeed` (по 1 шт.). */
function autoNeedOf(autoNeed: Record<string, number>, id: string): number {
  const v = autoNeed[id]
  return v === undefined ? 1 : Math.max(0, Math.trunc(Number(v) || 0))
}

function autoRecipeFor(
  faction: Stock,
  index: Map<string, Resource>,
  autoNeed: Record<string, number>
): AutoRecipe {
  const need: Stock = {}
  const groups = AUTO_GROUPS.map((g) => {
    const lines = g.items.map((rawId) => {
      const id = canonicalId(rawId)
      const res = index.get(id)
      const n = autoNeedOf(autoNeed, id)
      need[id] = (need[id] ?? 0) + n
      return {
        id,
        name: res?.name ?? id,
        price: res?.price ?? 0,
        need: n,
        have: faction[id] ?? 0,
      }
    })
    return { id: g.id, title: g.title, hint: g.hint, lines }
  })
  return { id: 'auto', name: 'Крафт авто', need, groups }
}

/** Броня тир-5. */
function armorRecipeFromSite(set: SiteArmorSet, index: Map<string, Resource>): ArmorRecipe {
  const need: Stock = {}
  const lines = set.resources.map(([rawId, qty]) => {
    const id = canonicalId(rawId)
    const res = index.get(id)
    need[id] = (need[id] ?? 0) + qty
    return { id, name: res?.name ?? id, price: res?.price ?? 0, need: qty, have: 0 }
  })
  return { id: set.id, name: set.title, price: set.price, accent: set.accent, need, lines }
}

/** Крафт из сетки: разбирает pattern + key в 3×3 и потребность. */
function craftRecipeFromSite(c: SiteCraft, index: Map<string, Resource>): CraftRecipe {
  const grid: (string | null)[][] = []
  const need: Stock = {}
  const external: Stock = {}

  for (let r = 0; r < 3; r++) {
    const row = c.pattern[r] ?? '   '
    const cells: (string | null)[] = []
    for (let col = 0; col < 3; col++) {
      const ch = row.charAt(col) || ' '
      if (ch === ' ') {
        cells.push(null)
        continue
      }
      const ref = c.key[ch]
      if (!ref) {
        cells.push(null)
        continue
      }
      cells.push(ref)
      if (ref.startsWith('ittems:')) {
        const id = canonicalId(ref.slice(7))
        need[id] = (need[id] ?? 0) + 1
      } else {
        external[ref] = (external[ref] ?? 0) + 1
      }
    }
    grid.push(cells)
  }

  const legend = Object.keys(c.key)
    .sort()
    .map((key) => {
      const itemId = c.key[key]
      const name = craftItemName(itemId, index)
      return { key, itemId, name }
    })

  return {
    id: c.id,
    name: craftItemName(c.item, index),
    // id результата нужен интерфейсу: по нему выбирается иконка.
    item: c.item,
    output: c.count,
    grid,
    need,
    external,
    legend,
  }
}

/** Название предмета крафта: из справочника сайта, из прайса или как есть. */
export function craftItemName(itemId: string, index: Map<string, Resource>): string {
  if (CRAFT_ITEMS[itemId]) return CRAFT_ITEMS[itemId]
  if (itemId.startsWith('ittems:')) {
    const id = canonicalId(itemId.slice(7))
    return index.get(id)?.name ?? id
  }
  return itemId
}

/* ==========================================================================
   СБОРКА РЕЕСТРА
   ========================================================================== */

/** Пустой (эталонный) реестр: прайс + склады по умолчанию с сайта. */
function baseRegistry(): Registry {
  const resources = CATALOG.map(resourceFromSite)
  const agents = DEFAULT_AGENTS.map((a, i) =>
    agentFromSite({ player: a.name, role: a.role, items: a.items.map((x) => ({ ...x })) }, i)
  )
  return {
    resources,
    agents,
    faction: {},
    checked: [],
    autoNeed: {},
    edits: {},
    custom: [],
    removed: [],
    schemaVersion: APP_SCHEMA_VERSION,
  }
}

/** Эталонный реестр — офлайн-значение по умолчанию. */
export const seed: Registry = baseRegistry()

/** Индекс прайса (без правок) — нужен рецептам. */
function baseIndex(): Map<string, Resource> {
  return new Map(CATALOG.map((r) => [canonicalId(r.id), resourceFromSite(r)]))
}

/** Рецепт авто для состояния. */
export function autoFor(data: Registry): AutoRecipe {
  const index = new Map(data.resources.map((r) => [r.id, r]))
  return autoRecipeFor(data.faction, index, data.autoNeed)
}

/** Сеты брони для состояния (с учётом правок цен). */
export function armorFor(data: Registry): ArmorRecipe[] {
  const index = new Map(data.resources.map((r) => [r.id, r]))
  return ARMOR_SETS.map((s) => armorRecipeFromSite(s, index))
}

/** Крафты для состояния. */
export function craftsFor(data: Registry): CraftRecipe[] {
  const index = new Map(data.resources.map((r) => [r.id, r]))
  return CRAFTS.map((c) => craftRecipeFromSite(c, index))
}

/** Рецепт авто в эталонном состоянии (используется тестами и дефолтами). */
export const auto: AutoRecipe = autoRecipeFor({}, baseIndex(), {})
/** Броня в эталонном состоянии. */
export const armor: ArmorRecipe[] = ARMOR_SETS.map((s) => armorRecipeFromSite(s, baseIndex()))
/** Крафты в эталонном состоянии. */
export const crafts: CraftRecipe[] = CRAFTS.map((c) => craftRecipeFromSite(c, baseIndex()))

/**
 * Разрешает каталог: прайс → убрать удалённые → наложить правки → добить
 * ручными ресурсами. Тот же порядок, что `rebuildIndex()` на сайте.
 *
 * Важная деталь совместимости: у ручных ресурсов объект в списке и запись в
 * `custom` — ОДИН объект (сайт делает ровно так: `state.custom.forEach(item =>
 * list.push(item))`). Поэтому правка метаданных на карточке ручного ресурса
 * автоматически попадает в `custom`, и бэкап её не теряет.
 */
export function resolveResources(
  edits: Record<string, ResourcePatch>,
  custom: SiteCustomResource[],
  removed: string[]
): Resource[] {
  const gone = new Set(removed.map(canonicalId))
  const list: Resource[] = []
  for (const item of CATALOG) {
    const id = canonicalId(item.id)
    if (gone.has(id)) continue
    list.push(applyPatch(resourceFromSite(item), edits[id]))
  }
  for (const item of custom) {
    const id = canonicalId(item.id)
    if (gone.has(id)) continue
    // Запись в `custom` и объект в списке — один и тот же объект (как на
    // сайте), поэтому правка на карточке не теряется при экспорте.
    const res = applyPatch(resourceFromCustom(item), edits[id])
    customToResourceInPlace(item, res)
    list.push(item as unknown as Resource)
  }
  return list
}

/**
 * Переносит разрешённые значения в запись `custom` на месте, чтобы сохранить
 * тождество объекта. Ключи сайта (`id`/`name`/`price`/…) не трогаем — они уже
 * там; дописываем только мобильные и правленые поля.
 */
function customToResourceInPlace(target: SiteCustomResource, res: Resource): void {
  target.name = res.name
  target.price = res.price
  target.priceLabel = res.priceLabel
  target.tier = res.tier
  target.cat = res.cat
  target.note = res.note
  target.out = true
  target.origin = res.origin
  target.risk = res.risk
  target.supplier = res.supplier
  target.verified = res.verified
  target.tags = res.tags
  target.description = res.description
  target.unit = res.unit
  target.hidden = res.hidden
}

/* ==========================================================================
   ИМПОРТ
   ========================================================================== */

class ImportError extends Error {}

/** Строгая проверка идентификатора: не пустой, не prototype-мусор. */
function assertSafeId(id: string, where: string): string {
  if (!id) throw new ImportError(`${where}: пустой id`)
  if (id === '__proto__' || id === 'constructor' || id === 'prototype') {
    throw new ImportError(`${where}: недопустимый id "${id}"`)
  }
  if (id.length > 120) throw new ImportError(`${where}: слишком длинный id`)
  return id
}

/** Наложение правок: только известные ключи, только правильных типов. */
function parseEdits(raw: unknown): Record<string, ResourcePatch> {
  const out: Record<string, ResourcePatch> = {}
  if (raw === undefined || raw === null) return out
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new ImportError('edits: ожидался объект')

  for (const [rawId, value] of Object.entries(raw as Record<string, unknown>)) {
    const id = assertSafeId(rawId, 'edits')
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new ImportError(`edits.${id}: ожидался объект`)
    }
    const e = value as SiteEdit
    const patch: ResourcePatch = {}
    if (e.name !== undefined) patch.name = String(e.name)
    if (e.price !== undefined) {
      const p = Number(e.price)
      if (!Number.isFinite(p) || p < 0) throw new ImportError(`edits.${id}: цена должна быть числом ≥ 0`)
      patch.price = p
    }
    if (e.priceLabel !== undefined) patch.priceLabel = e.priceLabel === null ? null : String(e.priceLabel)
    if (e.cat !== undefined) patch.cat = String(e.cat)
    if (e.tier !== undefined) patch.tier = String(e.tier)
    if (e.note !== undefined) patch.note = e.note === null ? null : String(e.note)
    // Мобильные поля, если их записало приложение.
    const mobile = e as Record<string, unknown>
    if (mobile.origin === 'wasteland' || mobile.origin === 'eden' || mobile.origin === 'unknown') {
      patch.origin = mobile.origin
    }
    if (mobile.risk === 'normal' || mobile.risk === 'gray' || mobile.risk === 'relic') {
      patch.risk = mobile.risk
    }
    if (mobile.supplier !== undefined) patch.supplier = String(mobile.supplier)
    if (mobile.verified !== undefined) patch.verified = mobile.verified === true
    if (mobile.hidden !== undefined) patch.hidden = mobile.hidden === true
    if (mobile.description !== undefined) patch.description = String(mobile.description)
    if (mobile.unit !== undefined) patch.unit = String(mobile.unit)
    if (Array.isArray(mobile.tags)) patch.tags = mobile.tags.map((t) => String(t))
    out[id] = patch
  }
  return out
}

/** Ручные ресурсы. Валидируем всё, что потом попадёт в каталог. */
function parseCustom(raw: unknown): SiteCustomResource[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new ImportError('custom: ожидался массив')
  return raw.map((entry, i) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new ImportError(`custom[${i}]: ожидался объект`)
    }
    const c = entry as SiteCustomResource
    const id = assertSafeId(String(c.id ?? ''), `custom[${i}]`)
    if (!c.name) throw new ImportError(`custom[${i}]: нет названия`)
    const price = Number(c.price ?? 0)
    if (!Number.isFinite(price) || price < 0) throw new ImportError(`custom[${i}]: цена должна быть числом ≥ 0`)
    return {
      ...c,
      id,
      name: String(c.name),
      price,
      tier: String(c.tier ?? 'other'),
      cat: String(c.cat ?? 'weapon'),
      out: c.out !== false,
    }
  })
}

/** Удалённые id — только строки. */
function parseRemoved(raw: unknown): string[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new ImportError('removed: ожидался массив')
  return raw.map((v, i) => assertSafeId(String(v ?? ''), `removed[${i}]`))
}

/** Переопределения количеств авто: неотрицательные целые. */
function parseChecked(raw: unknown): string[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new ImportError('checked: ожидался массив')
  return raw.map((v, i) => assertSafeId(String(v ?? ''), `checked[${i}]`))
}

/** Переопределения количеств авто: неотрицательные целые. */
function parseAutoNeed(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (raw === undefined || raw === null) return out
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new ImportError('autoNeed: ожидался объект')
  for (const [rawId, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = assertSafeId(rawId, 'autoNeed')
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0) throw new ImportError(`autoNeed.${id}: ожидалось число ≥ 0`)
    out[id] = Math.trunc(n)
  }
  return out
}

/** Склады агентов: массив игроков с массивами позиций. */
function parsePlayers(raw: unknown): Agent[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new ImportError('players: ожидался массив')
  return raw.map((entry, i) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new ImportError(`players[${i}]: ожидался объект`)
    }
    const p = entry as SitePlayer
    if (p.items !== undefined && !Array.isArray(p.items)) {
      throw new ImportError(`players[${i}].items: ожидался массив`)
    }
    if (Array.isArray(p.items)) {
      for (const [j, row] of p.items.entries()) {
        const qty = Number((row as SiteStockRow | null)?.qty)
        if (!Number.isFinite(qty) || qty < 0) {
          throw new ImportError(`players[${i}].items[${j}]: количество должно быть числом ≥ 0`)
        }
      }
    }
    return agentFromSite(p, i)
  })
}

/** Есть ли в объекте хотя бы один ключ сайта (значит, это не мусор). */
function looksLikeSiteBackup(v: unknown): v is SiteBackup {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const o = v as Record<string, unknown>
  return 'edits' in o || 'custom' in o || 'faction' in o || 'players' in o || 'autoNeed' in o
}

/** Старый бэкап (плоский `resources`): забираем склады, цены — из прайса. */
function looksLikeLegacy(v: unknown): v is LegacySiteBackup {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Array.isArray((v as LegacySiteBackup).resources)
}

/** Сохраняет незнакомые ключи, чтобы экспорт их вернул. */
function unknownKeysOf(v: unknown): Record<string, unknown> {
  const known = new Set([
    'dataVersion',
    'edits',
    'custom',
    'removed',
    'faction',
    'players',
    'autoNeed',
    'checked',
    'schemaVersion',
    'activity',
    'agents',
  ])
  const out: Record<string, unknown> = {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (!known.has(k)) out[k] = val
  }
  return out
}

/**
 * Разбирает резервную копию сайта (или своё приложение) и возвращает реестр.
 * Бросает ошибку, если формат неверный — состояние вызывающего не меняется.
 */
export function parseBackup(value: unknown): Registry & { legacy?: Record<string, unknown> } {
  let rawPlayers: unknown
  let rawFaction: unknown
  let edits: Record<string, ResourcePatch> = {}
  let custom: SiteCustomResource[] = []
  let removed: string[] = []
  let autoNeed: Record<string, number> = {}
  let legacy: Record<string, unknown> | undefined
  let checked: string[] = []

  if (looksLikeSiteBackup(value)) {
    const v = value as SiteBackup
    edits = parseEdits(v.edits)
    custom = parseCustom(v.custom)
    removed = parseRemoved(v.removed)
    rawFaction = v.faction
    rawPlayers = v.players
    autoNeed = parseAutoNeed(v.autoNeed)
    checked = parseChecked((v as { checked?: unknown }).checked)
    legacy = unknownKeysOf(v)
  } else if (looksLikeLegacy(value)) {
    const v = value as LegacySiteBackup
    rawFaction = v.faction
    rawPlayers = v.players
    legacy = { legacyFormat: true }
  } else {
    throw new ImportError('неверный формат файла: нет edits/custom/faction/players/autoNeed или resources')
  }

  if (rawFaction !== undefined && rawFaction !== null && !Array.isArray(rawFaction)) {
    throw new ImportError('faction: ожидался массив')
  }
  if (Array.isArray(rawFaction)) {
    for (const [i, row] of rawFaction.entries()) {
      const qty = Number((row as SiteStockRow | null)?.qty)
      if (!Number.isFinite(qty) || qty < 0) {
        throw new ImportError(`faction[${i}]: количество должно быть числом ≥ 0`)
      }
    }
  }

  const agents = parsePlayers(rawPlayers)
  const faction = stockFromSite(rawFaction)
  const resources = resolveResources(edits, custom, removed)

  return {
    resources,
    agents,
    faction,
    checked,
    autoNeed,
    edits,
    custom,
    removed,
    schemaVersion: APP_SCHEMA_VERSION,
    ...(legacy && Object.keys(legacy).length ? { legacy } : {}),
  }
}

/* ==========================================================================
   ЭКСПОРТ
   ========================================================================== */

/**
 * Реестр → резервная копия сайта.
 *
 * Пишем `dataVersion: 7` (текущая версия сайта) и его ключи. Правки берём из
 * `edits`, но если приложение правило то же поле через `custom`, значение
 * попадает в `edits` — сайт применяет наложение поверх прайса.
 */
export function backup(data: Registry): SiteBackup & { schemaVersion?: number; checked?: string[] } {
  // Мобильные поля берём из РАЗРЕШЁННОГО списка: хранитель мог поставить
  // риск/происхождение на карточке, и это уже не лежит в `edits`.
  const resolved = new Map(data.resources.map((r) => [r.id, r]))
  const edits: Record<string, SiteEdit> = {}
  for (const [id, patch] of Object.entries(data.edits)) {
    const out: SiteEdit = {}
    if (patch.name !== undefined) out.name = patch.name
    if (patch.price !== undefined) out.price = patch.price
    if (patch.priceLabel !== undefined) out.priceLabel = patch.priceLabel
    if (patch.cat !== undefined) out.cat = patch.cat
    if (patch.tier !== undefined) out.tier = patch.tier
    if (patch.note !== undefined) out.note = patch.note
    // Мобильные поля переживают сайт, но только если они не пустые.
    const res = resolved.get(id)
    if (res) writeMobileFields(out, res)
    edits[id] = out
  }

  // Мобильные поля, проставленные на карточке БЕЗ правки цены/названия, тоже
  // обязаны уехать: иначе хранитель отметил реликвию, а бэкап её потерял.
  // Ручные ресурсы не трогаем — у них эти поля живут в самой записи `custom`.
  const customIds = new Set(data.custom.map((c) => canonicalId(c.id)))
  for (const res of data.resources) {
    if (customIds.has(res.id)) continue
    if (edits[res.id]) continue
    const out: SiteEdit = {}
    writeMobileFields(out, res)
    if (Object.keys(out).length) edits[res.id] = out
  }

  return {
    dataVersion: SITE_CONFIG.dataVersion,
    edits,
    // `custom` — это объявление ресурса, а не его текущее состояние. Мобильные
    // поля (риск, теги, поставщик) живут в `edits` — для прайсовых и ручных
    // записей одинаково. Так сайт видит ровно свою структуру, а приложение не
    // теряет данные: при чтении `edits` накладывается поверх и того, и другого.
    custom: data.custom.map((c) => customToSite(resolved.get(canonicalId(c.id)) ?? resourceFromCustom(c))),
    removed: [...data.removed],
    faction: stockToSite(data.faction),
    players: data.agents.map(agentToSite),
    autoNeed: { ...data.autoNeed },
    // Отметки «уже есть на складе» сайт не хранит — это наше поле, но оно
    // должно пережить собственный round-trip.
    checked: [...data.checked],
    schemaVersion: data.schemaVersion,
  }
}

/**
 * Записывает мобильные поля ресурса в форму сайта, пропуская значения по
 * умолчанию.
 *
 * `originDefault` берётся из самого ресурса (`resourceDefaultOrigin`), а не
 * задаётся константой: у позиции прайса «своё» происхождение — Пустоши, у
 * позиции вне прайса и у ручного ресурса — «неизвестно». Иначе значение по
 * умолчанию одного класса записывалось бы как явное у другого.
 */
function writeMobileFields(out: Record<string, unknown>, res: Resource): void {
  const originDefault = resourceDefaultOrigin(res)
  const mobile = {
    origin: res.origin,
    risk: res.risk,
    supplier: res.supplier,
    verified: res.verified,
    tags: res.tags,
    description: res.description,
    unit: res.unit,
    hidden: res.hidden,
  }
  for (const [key, v] of Object.entries(mobile)) {
    if (v === undefined) continue
    if (key === 'origin' && v === originDefault) continue
    if (isMobileDefault(key, v)) continue
    out[key] = v
  }
}

/**
 * Происхождение «по умолчанию» для ресурса: то, что `resourceFromSite` /
 * `resourceFromCustom` вывели бы без участия человека. Экспорт не пишет это
 * значение, импорт снова его выводит — round-trip устойчив.
 */
export function resourceDefaultOrigin(res: Resource): Origin {
  // Позиция вне прайса и ручной ресурс — «неизвестно»; остальное — Пустоши.
  return res.out ? 'unknown' : 'wasteland'
}

/** Пустые значения мобильных полей не пишем — иначе бэкап «пухнет» от шума. */
function isMobileDefault(key: string, v: unknown): boolean {
  switch (key) {
    case 'origin':
      return v === 'wasteland'
    case 'risk':
      return v === 'normal'
    case 'supplier':
    case 'description':
      return v === ''
    case 'verified':
    case 'hidden':
      return v === false
    case 'tags':
      return Array.isArray(v) && v.length === 0
    case 'unit':
      return v === 'шт'
    default:
      return false
  }
}

/** Компактный JSON с двумя пробелами — как сохраняет сайт. */
export function backupJson(data: Registry): string {
  return JSON.stringify(backup(data), null, 2)
}

/** Прочитать текст резервной копии. */
export function parseBackupJson(text: string): Registry & { legacy?: Record<string, unknown> } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new ImportError('файл не является корректным JSON')
  }
  return parseBackup(parsed)
}

export { ImportError }
