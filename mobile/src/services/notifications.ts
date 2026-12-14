/**
 * Уведомления: что, когда и почему показываем агенту.
 *
 * Триггеры взяты из задач Кооперата, а не из «best practices»:
 *  - изменение цены на позицию, которую держат на складе;
 *  - низкий запас относительно потребности комплекта/рецепта;
 *  - движение реликвии;
 *  - изменение склада фракции;
 *  - «тишина от агента N часов» — караван мог не дойти.
 *
 * Модуль чистый: `planNotifications()` решает, ЧТО показать, а
 * `src/services/notifications.ts` вызывает expo-notifications. Так решения
 * проверяются тестами, а не «пуш пришёл или нет».
 */

import type { Registry, Resource, Stock } from '../model.ts'
import { gaykaText, humanAgo } from '../core/format.ts'
import { indexById, stockValue } from '../core/calc.ts'

export type NotificationKind = 'price' | 'lowStock' | 'relic' | 'factionStock' | 'agentSilent'

export interface PlannedNotification {
  /** Стабильный ключ: одинаковые уведомления не дублируются. */
  key: string
  kind: NotificationKind
  title: string
  body: string
  /** Важность: реликвии и дефицит — выше. */
  priority: 'default' | 'high'
  data: Record<string, string>
}

/** Порог «низкого запаса» относительно потребности. */
export const LOW_STOCK_RATIO = 0.5

/** «Тишина от агента» — сколько часов молчания считаем тревогой. */
export const AGENT_SILENCE_HOURS = 24

export interface PlanInput {
  registry: Registry
  /** Потребность (комплект авто + рецепты), по которой считается дефицит. */
  needs: Stock
  /** Последняя активность агента: `agentId -> ISO`. */
  presence: Record<string, string>
  now?: number
}

/** Собирает все уведомления, которые имеет смысл показать сейчас. */
export function planNotifications(input: PlanInput): PlannedNotification[] {
  const { registry, needs, presence } = input
  const now = input.now ?? Date.now()
  const index = indexById(registry.resources)
  const out: PlannedNotification[] = []

  // 1. Низкий запас: считаем по фракции + агентам.
  const stocks: Stock[] = [registry.faction, ...registry.agents.map((a) => a.stock)]
  for (const id of Object.keys(needs)) {
    const need = needs[id] ?? 0
    if (need <= 0) continue
    const have = stocks.reduce((s, st) => s + (st[id] ?? 0), 0)
    if (have >= need * LOW_STOCK_RATIO && have >= 1) continue
    const res = index.get(id)
    if (!res) continue
    out.push({
      key: `lowStock:${id}`,
      kind: 'lowStock',
      title: `Запас на исходе: ${res.name}`,
      body: `Нужно ${need}, есть ${have}. Докупить: ${gaykaText((need - have) * res.price)}`,
      priority: res.risk === 'relic' ? 'high' : 'default',
      data: { resourceId: id, have: String(have), need: String(need) },
    })
  }

  // 2. Движение реликвий: показываем то, что реально на складах.
  for (const res of registry.resources) {
    if (res.risk !== 'relic') continue
    const qty = stocks.reduce((s, st) => s + (st[res.id] ?? 0), 0)
    if (qty <= 0) continue
    out.push({
      key: `relic:${res.id}`,
      kind: 'relic',
      title: `Реликвия на складах: ${res.name}`,
      body: `${qty} шт · ${res.supplier || 'поставщик не указан'} · ${res.verified ? 'проверено' : 'не проверено'}`,
      priority: 'high',
      data: { resourceId: res.id, qty: String(qty) },
    })
  }

  // 3. «Тишина от агента»: молчание дольше порога.
  for (const agent of registry.agents) {
    const last = presence[agent.id]
    if (!last) continue
    const hours = (now - new Date(last).getTime()) / 3_600_000
    if (!(hours >= AGENT_SILENCE_HOURS)) continue
    out.push({
      key: `agentSilent:${agent.id}`,
      kind: 'agentSilent',
      title: `Молчание агента: ${agent.name}`,
      body: `Последний сигнал ${humanAgo(last, now)}. Караван мог не дойти`,
      priority: agent.trustLevel === 'trusted' ? 'high' : 'default',
      data: { agentId: agent.id, lastSeen: last },
    })
  }

  return out.sort((a, b) => (a.priority === b.priority ? a.key.localeCompare(b.key) : a.priority === 'high' ? -1 : 1))
}

/** Уведомление об изменении цены — вызывается из мутации, не из плана. */
export function priceChangeNotification(resource: Resource, before: number, after: number): PlannedNotification {
  const dir = after > before ? 'подорожал' : 'подешевел'
  const pct = before > 0 ? Math.round(((after - before) / before) * 100) : 0
  return {
    key: `price:${resource.id}:${after}`,
    kind: 'price',
    title: `${resource.name} ${dir}`,
    body: `${gaykaText(before)} → ${gaykaText(after)} (${pct > 0 ? '+' : ''}${pct}%)`,
    priority: resource.risk === 'relic' ? 'high' : 'default',
    data: { resourceId: resource.id, before: String(before), after: String(after) },
  }
}

/** Уведомление об изменении склада фракции. */
export function factionStockNotification(resource: Resource, before: number, after: number): PlannedNotification {
  return {
    key: `faction:${resource.id}:${after}`,
    kind: 'factionStock',
    title: `Склад фракции: ${resource.name}`,
    body: `${before} → ${after} (${after > before ? '+' : ''}${after - before})`,
    priority: 'default',
    data: { resourceId: resource.id, before: String(before), after: String(after) },
  }
}

/**
 * Убирает уже показанные уведомления.
 * Ключ включает состояние (например, новую цену), поэтому повтор не нужен.
 */
export function dedupe(planned: readonly PlannedNotification[], seen: readonly string[]): PlannedNotification[] {
  const set = new Set(seen)
  return planned.filter((n) => !set.has(n.key))
}

/** Краткая сводка для виджета «эфир Эдема». */
export function digest(registry: Registry): { positions: number; value: number; relics: number } {
  const index = indexById(registry.resources)
  const stocks: Stock[] = [registry.faction, ...registry.agents.map((a) => a.stock)]
  let positions = 0
  let value = 0
  let relics = 0
  for (const st of stocks) {
    value += stockValue(index, st)
    for (const id of Object.keys(st)) {
      if ((st[id] ?? 0) <= 0) continue
      positions++
      if (index.get(id)?.risk === 'relic') relics++
    }
  }
  return { positions, value, relics }
}
