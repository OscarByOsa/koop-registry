/**
 * Операции над реестром — чистые редьюсеры.
 *
 * Каждая операция возвращает не «новый стейт», а тройку
 * (реестр, запись аудита, операция в очередь). Причина: на телефоне агента
 * между «поправил цену» и «записал в очередь» не должно быть ни одного
 * кадра, в котором данные разъехались. Драйвер БД пишет все три вещи одной
 * транзакцией, поэтому здесь нет ни сети, ни БД — только данные.
 *
 * Правила, зашитые в код:
 *  - склад хранится дельтами, чтобы два агента не затирали друг друга
 *    целиком (last-write-wins по конкретной позиции, а не по складу);
 *  - цена — «последнее принятое изменение» с записью в историю;
 *  - удаление ресурса не стирает историю: аудит остаётся, склад чистится
 *    явно и об этом пишется отдельная запись.
 */

import type {
  AuditEntry,
  Actor,
  OutboxOp,
  Registry,
  Resource,
  Risk,
  SiteCustomResource,
  Stock,
} from '../model.ts'
import { can } from './permissions.ts'
import { resolveResources } from '../db/site.ts'

/** Идентификатор: crypto.randomUUID есть и в Hermes, но в тестах тоже нужен. */
export function uuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (c?.randomUUID) return c.randomUUID()
  // Fallback: достаточно уникально для локального журнала.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0
    const v = ch === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export const nowIso = (now: number = Date.now()): string => new Date(now).toISOString()

/** Результат мутации: новое состояние + журнал + очередь. */
export interface Mutation {
  registry: Registry
  audit: AuditEntry
  outbox: OutboxOp
}

/** Ошибка прав или валидации — состояние не меняется. */
export class MutationError extends Error {}

/** Собирает запись аудита и операцию очереди из одного описания. */
function makeHistory(
  actor: Actor,
  kind: AuditEntry['kind'],
  target: string,
  targetId: string,
  before: unknown,
  after: unknown,
  risk: Risk,
  payload: Record<string, unknown>,
  at: string
): { audit: AuditEntry; outbox: OutboxOp } {
  const opId = uuid()
  return {
    audit: {
      id: uuid(),
      at,
      actorId: actor.id,
      actorRole: actor.role,
      kind,
      target,
      targetId,
      before,
      after,
      risk,
    },
    outbox: {
      opId,
      at,
      actorId: actor.id,
      actorRole: actor.role,
      kind,
      target,
      targetId,
      // Риск едет вместе с операцией: сервер по нему решает, кто вправе
      // править реликвию. Без него проверка прав пропускала бы всех.
      payload: { ...payload, risk },
      risk,
      attempts: 0,
    },
  }
}

/** Гарантирует, что склад существует как объект (не мутирует вход). */
function withStock(registry: Registry, owner: 'faction' | string): Stock {
  return owner === 'faction' ? registry.faction : (registry.agents.find((a) => a.id === owner)?.stock ?? {})
}

/** Копия реестра с заменённым складом. */
function replaceStock(registry: Registry, owner: 'faction' | string, stock: Stock): Registry {
  if (owner === 'faction') return { ...registry, faction: stock }
  return {
    ...registry,
    agents: registry.agents.map((a) => (a.id === owner ? { ...a, stock } : a)),
  }
}

/** Находит ресурс по id. */
function findResource(registry: Registry, id: string): Resource | undefined {
  return registry.resources.find((r) => r.id === id)
}

/**
 * Держит запись `custom` в согласии с разрешённым ресурсом.
 *
 * У ручного ресурса запись в `custom` — это и есть его объявление, а карточка
 * в `resources` — то, что видит агент. Если править только карточку, бэкап
 * увезёт старое объявление: UI покажет «Эдем / реликвия», а файл — «неизвестно».
 * Поэтому каждая правка ручного ресурса проходит через эту функцию.
 */
function syncCustom(registry: Registry, resource: Resource): SiteCustomResource[] {
  const i = registry.custom.findIndex((c) => c.id === resource.id)
  if (i === -1) return registry.custom
  const next = [...registry.custom]
  next[i] = {
    ...next[i],
    name: resource.name,
    price: resource.price,
    tier: resource.tier,
    cat: resource.cat,
    priceLabel: resource.priceLabel,
    note: resource.note,
    out: true,
    origin: resource.origin,
    risk: resource.risk,
    supplier: resource.supplier,
    verified: resource.verified,
    tags: resource.tags,
    description: resource.description,
    unit: resource.unit,
    hidden: resource.hidden,
  }
  return next
}

/* ==========================================================================
   СКЛАД
   ========================================================================== */

/**
 * Устанавливает остаток позиции на складе.
 * Склад в очереди передаётся ДЕЛЬТОЙ, а не итогом: при слиянии двух агентов
 * итоговое число проиграло бы гонку, дельта — складывается.
 */
export function setStock(
  registry: Registry,
  actor: Actor,
  owner: 'faction' | string,
  resourceId: string,
  qty: number,
  at: string = nowIso()
): Mutation {
  const res = findResource(registry, resourceId)
  if (!res) throw new MutationError(`ресурс «${resourceId}» не найден в каталоге`)

  // Права проверяем С учётом риска ресурса: у Хранителя есть доступ к складу
  // фракции только для реликвий и «серого» товара, а не для всего рынка.
  const rights = owner === 'faction' ? 'stock.faction.write' : 'stock.own.write'
  if (!can(actor.role, rights, res.risk)) {
    throw new MutationError(`роль ${actor.role} не может править склад «${owner}»`)
  }
  if (owner !== 'faction' && can(actor.role, 'stock.own.write') && actor.agentId !== owner && !can(actor.role, 'stock.agent.write')) {
    throw new MutationError('агент может править только свой склад')
  }
  if (res.risk === 'relic' && !can(actor.role, 'relic.write')) {
    throw new MutationError('реликвии учитывает только Хранитель реликвий')
  }
  if (!Number.isFinite(qty) || qty < 0) throw new MutationError('количество должно быть числом ≥ 0')

  const next = Math.trunc(qty)
  const stock = withStock(registry, owner)
  const prev = stock[resourceId] ?? 0
  if (prev === next) throw new MutationError('количество не изменилось')

  const updated: Stock = { ...stock, [resourceId]: next }
  const registry2 = replaceStock(registry, owner, updated)

  const ownerLabel = owner === 'faction' ? 'Склад фракции' : `Склад ${registry.agents.find((a) => a.id === owner)?.name ?? owner}`
  const { audit, outbox } = makeHistory(
    actor,
    'stock',
    `${ownerLabel} · ${res.name}`,
    resourceId,
    prev,
    next,
    res.risk,
    { owner, resourceId, delta: next - prev, qty: next },
    at
  )
  return { registry: registry2, audit, outbox }
}

/** Добавляет к остатку (приход) — дельта в очередь. */
export function addStock(
  registry: Registry,
  actor: Actor,
  owner: 'faction' | string,
  resourceId: string,
  delta: number,
  at: string = nowIso()
): Mutation {
  const stock = withStock(registry, owner)
  const next = Math.max(0, (stock[resourceId] ?? 0) + Math.trunc(delta))
  return setStock(registry, actor, owner, resourceId, next, at)
}

/** Убирает позицию со склада. */
export function removeStockLine(
  registry: Registry,
  actor: Actor,
  owner: 'faction' | string,
  resourceId: string,
  at: string = nowIso()
): Mutation {
  const stock = withStock(registry, owner)
  if (!(resourceId in stock)) throw new MutationError('позиции нет на складе')
  const res = findResource(registry, resourceId)
  if (res?.risk === 'relic' && !can(actor.role, 'relic.write')) {
    throw new MutationError('реликвии учитывает только Хранитель реликвий')
  }
  const updated: Stock = { ...stock }
  const prev = updated[resourceId] ?? 0
  delete updated[resourceId]

  const rights = owner === 'faction' ? 'stock.faction.write' : 'stock.own.write'
  if (!can(actor.role, rights)) throw new MutationError('недостаточно прав')

  const registry2 = replaceStock(registry, owner, updated)
  const ownerLabel = owner === 'faction' ? 'Склад фракции' : `Склад ${registry.agents.find((a) => a.id === owner)?.name ?? owner}`
  const { audit, outbox } = makeHistory(
    actor,
    'stock',
    `${ownerLabel} · ${res?.name ?? resourceId}`,
    resourceId,
    prev,
    0,
    res?.risk ?? 'normal',
    { owner, resourceId, delta: -prev, qty: 0 },
    at
  )
  return { registry: registry2, audit, outbox }
}

/* ==========================================================================
   ЦЕНЫ И РЕСУРСЫ
   ========================================================================== */

/** Меняет цену ресурса: правка в `edits` + история цен. */
export function setPrice(
  registry: Registry,
  actor: Actor,
  resourceId: string,
  price: number,
  at: string = nowIso()
): Mutation {
  const res = findResource(registry, resourceId)
  if (!res) throw new MutationError(`ресурс «${resourceId}» не найден`)
  if (!can(actor.role, 'price.write', res.risk)) throw new MutationError('недостаточно прав для правки цены')
  if (!Number.isFinite(price) || price < 0) throw new MutationError('цена должна быть числом ≥ 0')

  const next = Math.trunc(price)
  const prev = res.price
  if (prev === next) throw new MutationError('цена не изменилась')

  const updated: Resource = { ...res, price: next }
  const registry2: Registry = {
    ...registry,
    resources: registry.resources.map((r) => (r.id === resourceId ? updated : r)),
    edits: { ...registry.edits, [resourceId]: { ...(registry.edits[resourceId] ?? {}), price: next } },
    custom: syncCustom(registry, updated),
  }

  const { audit, outbox } = makeHistory(
    actor,
    'price',
    res.name,
    resourceId,
    prev,
    next,
    res.risk,
    { resourceId, price: next, prev },
    at
  )
  return { registry: registry2, audit, outbox }
}

/** Применяет частичную правку карточки (название, риск, происхождение, теги…). */
export function patchResource(
  registry: Registry,
  actor: Actor,
  resourceId: string,
  patch: Partial<Pick<Resource, 'name' | 'tier' | 'cat' | 'origin' | 'risk' | 'supplier' | 'verified' | 'tags' | 'description' | 'hidden' | 'note' | 'priceLabel'>>,
  at: string = nowIso()
): Mutation {
  const res = findResource(registry, resourceId)
  if (!res) throw new MutationError(`ресурс «${resourceId}» не найден`)

  // Права: обычную карточку правит тот, кто ведёт каталог; карточку реликвии —
  // хранитель. Это ДВА разных основания, поэтому проверяем их по отдельности,
  // а не требуем оба: у Хранителя нет `catalog.write`, у Офицера — `relic.write`.
  const relicWork =
    patch.risk === 'relic' ||
    res.risk === 'relic' ||
    patch.verified !== undefined ||
    patch.origin === 'eden'
  if (patch.verified !== undefined && !can(actor.role, 'relic.verify')) {
    throw new MutationError('отметку «проверено» ставит только Хранитель реликвий')
  }
  const allowed = relicWork ? can(actor.role, 'relic.write') : can(actor.role, 'catalog.write')
  if (!allowed) throw new MutationError('недостаточно прав для правки карточки')

  const before: Record<string, unknown> = {}
  const after: Record<string, unknown> = {}
  for (const key of Object.keys(patch) as (keyof typeof patch)[]) {
    const v = patch[key]
    if (v === undefined) continue
    if ((res as unknown as Record<string, unknown>)[key] === v) continue
    before[key] = (res as unknown as Record<string, unknown>)[key]
    after[key] = v
  }
  if (!Object.keys(after).length) throw new MutationError('изменений нет')

  const updated: Resource = { ...res, ...patch }
  const registry2: Registry = {
    ...registry,
    resources: registry.resources.map((r) => (r.id === resourceId ? updated : r)),
    edits: { ...registry.edits, [resourceId]: { ...(registry.edits[resourceId] ?? {}), ...patch } },
    // Ручной ресурс объявлен в `custom` — правим и объявление, иначе экспорт
    // увезёт старое значение, а UI покажет новое.
    custom: syncCustom(registry, updated),
  }

  const { audit, outbox } = makeHistory(
    actor,
    'resource',
    updated.name,
    resourceId,
    before,
    after,
    updated.risk,
    { resourceId, patch },
    at
  )
  return { registry: registry2, audit, outbox }
}

/** Удаляет ресурс из каталога и со всех складов. */
export function deleteResource(
  registry: Registry,
  actor: Actor,
  resourceId: string,
  at: string = nowIso()
): Mutation {
  const res = findResource(registry, resourceId)
  if (!res) throw new MutationError(`ресурс «${resourceId}» не найден`)
  if (!can(actor.role, 'resource.delete')) throw new MutationError('удалять ресурсы может только Глава Кооперата')

  const isCustom = registry.custom.some((c) => c.id === resourceId)
  const edits = { ...registry.edits }
  delete edits[resourceId]

  const faction: Stock = { ...registry.faction }
  delete faction[resourceId]

  const agents = registry.agents.map((a) => {
    if (!(resourceId in a.stock)) return a
    const stock: Stock = { ...a.stock }
    delete stock[resourceId]
    return { ...a, stock }
  })

  const registry2: Registry = {
    ...registry,
    resources: registry.resources.filter((r) => r.id !== resourceId),
    custom: isCustom ? registry.custom.filter((c) => c.id !== resourceId) : registry.custom,
    removed: isCustom ? registry.removed : [...registry.removed, resourceId],
    edits,
    faction,
    agents,
  }

  const { audit, outbox } = makeHistory(
    actor,
    'resource',
    res.name,
    resourceId,
    res,
    null,
    res.risk,
    { resourceId, deleted: true },
    at
  )
  return { registry: registry2, audit, outbox }
}

/** Возвращает цены и каталог к эталонному прайсу, сохраняя склады. */
export function resetToPrice(registry: Registry, actor: Actor, at: string = nowIso()): Mutation {
  if (!can(actor.role, 'prices.reset')) throw new MutationError('сброс к прайсу доступен только Главе Кооперата')

  const before = {
    edits: Object.keys(registry.edits).length,
    custom: registry.custom.length,
    removed: registry.removed.length,
  }
  const registry2: Registry = {
    ...registry,
    // Список ресурсов пересобираем из прайса: очистить одно наложение мало,
    // иначе в памяти остаются карточки со старыми ценами, и «сброс» врёт.
    resources: resolveResources({}, [], []),
    edits: {},
    custom: [],
    removed: [],
  }

  const { audit, outbox } = makeHistory(
    actor,
    'reset',
    'Каталог',
    'catalog',
    before,
    { edits: 0, custom: 0, removed: 0 },
    'normal',
    { reset: true },
    at
  )
  return { registry: registry2, audit, outbox }
}

/* ==========================================================================
   АГЕНТЫ
   ========================================================================== */

/** Добавляет агента Кооперата. */
export function addAgent(
  registry: Registry,
  actor: Actor,
  name: string,
  role: string,
  at: string = nowIso()
): Mutation {
  if (!can(actor.role, 'agent.create')) throw new MutationError('добавлять агентов может Глава или Офицер')
  const trimmed = name.trim()
  if (!trimmed) throw new MutationError('имя агента обязательно')
  const lower = trimmed.toLowerCase()
  if (registry.agents.some((a) => a.name.toLowerCase() === lower)) {
    throw new MutationError('агент с таким именем уже есть в реестре')
  }

  const id = agentId(trimmed, registry.agents.length)
  const agent = { id, name: trimmed, role: role.trim() || 'Агент Кооперата', stock: {}, reputation: 0, trustLevel: 'neutral' as const }
  const registry2: Registry = { ...registry, agents: [...registry.agents, agent] }

  const { audit, outbox } = makeHistory(actor, 'agent', trimmed, id, null, agent, 'normal', { id, name: trimmed, role: agent.role }, at)
  return { registry: registry2, audit, outbox }
}

function agentId(name: string, index: number): string {
  const base = name.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '_').replace(/^_+|_+$/g, '')
  return base || `agent_${index}`
}

/** Меняет уровень доверия к агенту. */
export function setTrust(
  registry: Registry,
  actor: Actor,
  agentId: string,
  trustLevel: 'trusted' | 'neutral' | 'watched',
  at: string = nowIso()
): Mutation {
  if (!can(actor.role, 'agent.trust.write')) throw new MutationError('отметки доверия ставит Глава или Офицер')
  const agent = registry.agents.find((a) => a.id === agentId)
  if (!agent) throw new MutationError('агент не найден')
  if (agent.trustLevel === trustLevel) throw new MutationError('отметка не изменилась')

  const registry2: Registry = {
    ...registry,
    agents: registry.agents.map((a) => (a.id === agentId ? { ...a, trustLevel } : a)),
  }
  const { audit, outbox } = makeHistory(
    actor,
    'agent',
    agent.name,
    agentId,
    agent.trustLevel,
    trustLevel,
    'normal',
    { agentId, trustLevel },
    at
  )
  return { registry: registry2, audit, outbox }
}

/** Удаляет агента вместе с его складом. Только Глава. */
export function deleteAgent(registry: Registry, actor: Actor, agentId: string, at: string = nowIso()): Mutation {
  if (!can(actor.role, 'agent.delete')) throw new MutationError('удалять агентов может только Глава Кооперата')
  const agent = registry.agents.find((a) => a.id === agentId)
  if (!agent) throw new MutationError('агент не найден')

  const registry2: Registry = { ...registry, agents: registry.agents.filter((a) => a.id !== agentId) }
  const { audit, outbox } = makeHistory(actor, 'agent', agent.name, agentId, agent, null, 'normal', { agentId, deleted: true }, at)
  return { registry: registry2, audit, outbox }
}

/* ==========================================================================
   КРАФТ АВТО
   ========================================================================== */

/** Отметка «уже есть на складе фракции» для позиции комплекта авто. */
export function toggleChecked(registry: Registry, actor: Actor, resourceId: string, at: string = nowIso()): Mutation {
  if (!can(actor.role, 'stock.faction.write')) throw new MutationError('отметки ставит тот, кто ведёт склад фракции')
  const has = registry.checked.includes(resourceId)
  const checked = has ? registry.checked.filter((id) => id !== resourceId) : [...registry.checked, resourceId]
  const registry2: Registry = { ...registry, checked }

  const res = findResource(registry, resourceId)
  const { audit, outbox } = makeHistory(
    actor,
    'check',
    res?.name ?? resourceId,
    resourceId,
    has,
    !has,
    res?.risk ?? 'normal',
    { resourceId, checked: !has },
    at
  )
  return { registry: registry2, audit, outbox }
}

/** Переопределяет количество позиции в комплекте авто. */
export function setAutoNeed(
  registry: Registry,
  actor: Actor,
  resourceId: string,
  qty: number,
  at: string = nowIso()
): Mutation {
  if (!can(actor.role, 'stock.faction.write')) throw new MutationError('комплект авто правит тот, кто ведёт склад фракции')
  if (!Number.isFinite(qty) || qty < 0) throw new MutationError('количество должно быть числом ≥ 0')
  const next = Math.trunc(qty)
  const prev = registry.autoNeed[resourceId] ?? 1
  if (prev === next) throw new MutationError('количество не изменилось')

  const registry2: Registry = { ...registry, autoNeed: { ...registry.autoNeed, [resourceId]: next } }
  const res = findResource(registry, resourceId)
  const { audit, outbox } = makeHistory(
    actor,
    'check',
    `${res?.name ?? resourceId} · комплект авто`,
    resourceId,
    prev,
    next,
    res?.risk ?? 'normal',
    { resourceId, qty: next },
    at
  )
  return { registry: registry2, audit, outbox }
}

/* ==========================================================================
   ИМПОРТ
   ========================================================================== */

/** Заменяет реестр импортированным. Отдельная запись аудита. */
export function importRegistry(
  registry: Registry,
  actor: Actor,
  next: Registry,
  source: string,
  at: string = nowIso()
): Mutation {
  if (!can(actor.role, 'settings.write')) throw new MutationError('импорт резервной копии доступен только Главе Кооперата')

  const before = {
    resources: registry.resources.length,
    agents: registry.agents.length,
    faction: Object.keys(registry.faction).length,
  }
  const after = {
    resources: next.resources.length,
    agents: next.agents.length,
    faction: Object.keys(next.faction).length,
  }
  const { audit, outbox } = makeHistory(actor, 'import', source, 'registry', before, after, 'normal', { source, after }, at)
  return { registry: next, audit, outbox }
}
