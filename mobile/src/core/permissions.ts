/**
 * Роли и права Кооперата.
 *
 * Право — чистая функция от (роль, действие, контекст). Она же выполняется в
 * UI (что показать), в сторе (что применить) и на сервере (RLS-политика
 * повторяет эту же таблицу). Одна таблица — три места, поэтому она здесь.
 */

import type { Actor, Role } from '../model.ts'

/** Действия, которые вообще существуют в реестре. */
export type Action =
  | 'catalog.read'
  | 'catalog.write'
  | 'price.write'
  | 'resource.create'
  | 'resource.delete'
  | 'stock.faction.write'
  | 'stock.own.write'
  | 'stock.agent.write'
  | 'agent.create'
  | 'agent.delete'
  | 'agent.trust.write'
  | 'relic.read'
  | 'relic.write'
  | 'relic.verify'
  | 'audit.read'
  | 'settings.write'
  | 'prices.reset'
  | 'shadow.read'

/** Что каждая роль вправе делать. Явно, без «магии moderator». */
const MATRIX: Record<Role, readonly Action[]> = {
  // Глава Кооперата: всё, включая сброс прайса и теневое влияние.
  chief: [
    'catalog.read',
    'catalog.write',
    'price.write',
    'resource.create',
    'resource.delete',
    'stock.faction.write',
    'stock.own.write',
    'stock.agent.write',
    'agent.create',
    'agent.delete',
    'agent.trust.write',
    'relic.read',
    'relic.write',
    'relic.verify',
    'audit.read',
    'settings.write',
    'prices.reset',
    'shadow.read',
  ],
  // Офицер: склады и цены, но не удаление ресурсов и не сброс прайса.
  officer: [
    'catalog.read',
    'catalog.write',
    'price.write',
    'resource.create',
    'stock.faction.write',
    'stock.own.write',
    'stock.agent.write',
    'agent.create',
    'agent.trust.write',
    'audit.read',
  ],
  // Агент: видит каталог, правит только свой склад.
  agent: ['catalog.read', 'stock.own.write', 'audit.read'],
  // Наблюдатель: только чтение.
  observer: ['catalog.read'],
  // Хранитель реликвий: реликвии, проверка, «теневой журнал».
  // Права на цены и склад фракции есть, но именно и только для реликвий —
  // это ограничивает `relicOnly` ниже, а не отсутствие действия в матрице.
  keeper: [
    'catalog.read',
    'stock.own.write',
    'price.write',
    'stock.faction.write',
    'relic.read',
    'relic.write',
    'relic.verify',
    'audit.read',
    'shadow.read',
  ],
}

/**
 * Роли, для которых денежные действия открыты ТОЛЬКО на реликвиях.
 * Хранитель реликвий ведёт реликвии, а не рынок хлама: иначе он превращается
 * во второго офицера с правом на всё.
 */
const RELIC_ONLY_ROLES: readonly Role[] = ['keeper']

/** Действия, на которые распространяется ограничение «только реликвии». */
const MONEY_ACTIONS: readonly Action[] = ['price.write', 'stock.faction.write']

/** Может ли роль выполнить действие. Реликвии дополнительно ограничены. */
export function can(role: Role, action: Action, risk: 'normal' | 'gray' | 'relic' = 'normal'): boolean {
  const allowed = MATRIX[role]
  if (!allowed || !allowed.includes(action)) return false

  const isMoney = MONEY_ACTIONS.includes(action)
  if (!isMoney) return true

  // Реликвия и «серый» товар — не для всех, у кого есть право на прайс.
  if (risk !== 'normal') return role === 'chief' || role === 'keeper'

  // Хранитель не трогает обычный рынок.
  if (RELIC_ONLY_ROLES.includes(role)) return false
  return true
}

/**
 * Права актора. `relic.read` — единственное, что решает видимость реликвий,
 * поэтому проверяем именно его, а не производный флаг.
 */
export const actorCan = (actor: Actor, action: Action, risk: 'normal' | 'gray' | 'relic' = 'normal'): boolean =>
  can(actor.role, action, risk)

/**
 * Может ли актор править конкретный склад.
 *  - склад фракции — по общему праву;
 *  - свой склад — по праву «свой склад», но только если это действительно он;
 *  - чужой склад — только с правом на склады агентов.
 */
export function canEditStock(actor: Actor, owner: 'faction' | string): boolean {
  if (owner === 'faction') return can(actor.role, 'stock.faction.write')
  if (can(actor.role, 'stock.agent.write')) return true
  return can(actor.role, 'stock.own.write') && actor.agentId === owner
}

/** Видит ли актор реликвии и «теневой журнал». */
export const canSeeRelics = (actor: Actor): boolean => can(actor.role, 'relic.read')

/**
 * Рискованная сделка требует обоснования в аудите — «обычная» нет.
 * Иначе «теневой журнал» теряет смысл.
 */
export const needsJustification = (risk: 'normal' | 'gray' | 'relic'): boolean => risk !== 'normal'

export const ROLE_LABEL: Record<Role, string> = {
  chief: 'Глава Кооперата',
  officer: 'Офицер',
  agent: 'Агент',
  observer: 'Наблюдатель',
  keeper: 'Хранитель реликвий',
}

/** Короткая подпись для тесного таб-бара и бейджей. */
export const ROLE_SHORT: Record<Role, string> = {
  chief: 'Глава',
  officer: 'Офицер',
  agent: 'Агент',
  observer: 'Наблюдатель',
  keeper: 'Хранитель',
}
