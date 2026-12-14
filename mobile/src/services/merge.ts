/**
 * Слияние изменений, пришедших с сервера, в локальный реестр.
 *
 * Задача: два агента правят реестр, у каждого своя копия в SQLite. После
 * синхронизации обе копии должны сойтись. Сервер — источник правды по
 * количеству на складе и цене: он применяет дельты атомарно и знает итог.
 *
 * ## Почему не «применить операцию ещё раз»
 *
 * Операция на складе — это дельта (`delta: +5`). Если применить её к
 * локальной копии повторно, получится двойной приход. Поэтому для склада
 * берём **итоговое количество**, которое сервер посчитал, а не дельту.
 *
 * ## Порядок
 *
 * Изменения приходят по возрастанию времени. Применяем последовательно:
 * побеждает более поздняя запись. Конфликт «двое правили одну цену» решается
 * в пользу того, кто позже — сервер уже разрешил это своим `updated_at`.
 *
 * Функции чистые: возвращают новый реестр, не трогая входной. Это позволяет
 * тестировать слияние без сети и базы.
 */

import type { PulledChange } from './sync.ts'
import type { Registry } from '../model.ts'

/** Число из payload неизвестного типа. */
function num(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

/** Строка из payload. */
function str(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback
}

/** Ключ склада: `faction` или id агента. */
function ownerKey(payload: Record<string, unknown>): string {
  return str(payload.owner, 'faction')
}

/**
 * Применяет одно изменение к реестру.
 *
 * Возвращает тот же объект, если изменение не про реестр (например,
 * `import` или `reset` — их не сливаем автоматически: слишком крупно,
 * и такой случай должен решать человек).
 */
export function applyChange(registry: Registry, change: PulledChange): Registry {
  const payload = change.payload

  if (change.kind === 'stock') {
    const owner = ownerKey(payload)
    const resourceId = change.targetId

    // Итоговое количество от сервера, а не дельта: дельта при повторном
    // применении удвоила бы приход.
    const qty = num(payload.qty, NaN)
    if (!Number.isFinite(qty)) return registry

    const next = Math.max(0, Math.round(qty))

    if (owner === 'faction') {
      const faction = { ...registry.faction }
      if (next === 0) delete faction[resourceId]
      else faction[resourceId] = next
      return { ...registry, faction }
    }

    // Склад агента: правим только если такой агент есть локально.
    const agentIndex = registry.agents.findIndex((a) => a.id === owner)
    if (agentIndex === -1) return registry

    const agents = [...registry.agents]
    const stock = { ...agents[agentIndex].stock }
    if (next === 0) delete stock[resourceId]
    else stock[resourceId] = next
    agents[agentIndex] = { ...agents[agentIndex], stock }
    return { ...registry, agents }
  }

  if (change.kind === 'price') {
    const resourceId = change.targetId
    const price = num(payload.price, NaN)
    if (!Number.isFinite(price)) return registry

    const next = Math.max(0, Math.round(price))
    const index = registry.resources.findIndex((r) => r.id === resourceId)
    if (index === -1) return registry

    const resources = [...registry.resources]
    resources[index] = { ...resources[index], price: next }
    return { ...registry, resources }
  }

  if (change.kind === 'resource') {
    // Патч карточки: переносим известные поля, остальное игнорируем.
    const resourceId = change.targetId
    const index = registry.resources.findIndex((r) => r.id === resourceId)
    if (index === -1) return registry

    const patch = payload.patch
    if (!patch || typeof patch !== 'object') return registry

    const resources = [...registry.resources]
    resources[index] = { ...resources[index], ...(patch as Partial<Registry['resources'][number]>) }
    return { ...registry, resources }
  }

  // `check`, `reset`, `import`, `agent` не сливаем: они либо локальны,
  // либо слишком крупны для автоматического применения.
  return registry
}

/** Применяет пачку изменений по порядку. */
export function applyChanges(registry: Registry, changes: readonly PulledChange[]): Registry {
  return changes.reduce((acc, change) => applyChange(acc, change), registry)
}

/**
 * Оставляет только те изменения, которых нет в локальном журнале.
 *
 * Свои же операции сервер вернёт в `pull` — применить их повторно значит
 * испортить данные (особенно склад). Поэтому фильтруем по известным opId.
 */
export function excludeOwn(changes: readonly PulledChange[], knownOpIds: ReadonlySet<string>): PulledChange[] {
  return changes.filter((c) => !knownOpIds.has(c.opId))
}

/** Самая поздняя метка времени в пачке — для курсора `since`. */
export function latestAt(changes: readonly PulledChange[]): string | null {
  if (!changes.length) return null
  return changes.reduce((max, c) => (c.at > max ? c.at : max), changes[0].at)
}
