/**
 * Расчёты реестра: суммы, дефицит, доля реликвий, «что можно собрать».
 *
 * Всё здесь — чистые функции над `Stock` и `Resource[]`. Никакого React, БД или
 * сети: именно поэтому расчёты можно проверить в изоляции, а UI остаётся
 * тупым. Ошибка в сумме на складе — это спор агентов о гайках, так что
 * формулы должны быть в одном месте.
 *
 * Все функции устойчивы к неизвестным id: в реестре живут остатки ресурсов,
 * удалённых из каталога, и они не должны ломать итог (цена такого ресурса 0).
 */

import type { Resource, Stock, AutoGroup, ArmorRecipe, CraftRecipe, RecipeLine } from '../model.ts'

/** Быстрый индекс id -> ресурс. */
export type ResourceIndex = ReadonlyMap<string, Resource>

export function indexById(resources: readonly Resource[]): ResourceIndex {
  return new Map(resources.map((r) => [r.id, r]))
}

/** Цена неизвестного id — 0, а не NaN: склад не должен терять итог из-за мусора. */
export function priceOf(index: ResourceIndex, id: string): number {
  return index.get(id)?.price ?? 0
}

/** Стоимость одной позиции склада. */
export function lineValue(index: ResourceIndex, id: string, qty: number): number {
  return priceOf(index, id) * Math.max(0, qty)
}

/** Итог склада в гайках. */
export function stockValue(index: ResourceIndex, stock: Stock): number {
  let sum = 0
  for (const id of Object.keys(stock)) sum += lineValue(index, id, stock[id])
  return sum
}

/** Количество позиций с ненулевым остатком. */
export function stockPositions(stock: Stock): number {
  return Object.keys(stock).filter((id) => (stock[id] ?? 0) > 0).length
}

/**
 * Доля реликвий в складе: и по стоимости, и по позициям.
 * Отдельный учёт — требование лора, а не косметика.
 */
export function relicShare(
  index: ResourceIndex,
  stock: Stock
): { value: number; total: number; ratio: number; positions: number; relicPositions: number } {
  let value = 0
  let total = 0
  let positions = 0
  let relicPositions = 0
  for (const id of Object.keys(stock)) {
    const qty = stock[id] ?? 0
    if (qty <= 0) continue
    const res = index.get(id)
    const cost = (res?.price ?? 0) * qty
    total += cost
    positions++
    if (res?.risk === 'relic') {
      value += cost
      relicPositions++
    }
  }
  return {
    value,
    total,
    ratio: total > 0 ? value / total : 0,
    positions,
    relicPositions,
  }
}

/** Сумма остатков одного ресурса по всем складам. */
export function totalQtyAcross(stocks: readonly Stock[], id: string): number {
  let n = 0
  for (const s of stocks) n += s[id] ?? 0
  return n
}

/**
 * Дефицит: агрегирует нехватку по фракции и агентам.
 * `needs` — сколько нужно иметь (например, под сборку авто или по порогу).
 */
export function deficit(
  index: ResourceIndex,
  stocks: readonly Stock[],
  needs: Stock
): { id: string; name: string; need: number; have: number; missing: number; price: number }[] {
  const out: { id: string; name: string; need: number; have: number; missing: number; price: number }[] = []
  for (const id of Object.keys(needs)) {
    const need = Math.max(0, needs[id] ?? 0)
    if (need <= 0) continue
    const have = totalQtyAcross(stocks, id)
    const missing = Math.max(0, need - have)
    if (missing <= 0) continue
    out.push({
      id,
      name: index.get(id)?.name ?? id,
      need,
      have,
      missing,
      price: priceOf(index, id),
    })
  }
  return out.sort((a, b) => b.missing * b.price - a.missing * a.price)
}

/** Строка рецепта с подстановкой «сколько есть». */
export function recipeLine(index: ResourceIndex, faction: Stock, id: string, need: number): RecipeLine {
  return {
    id,
    name: index.get(id)?.name ?? id,
    price: priceOf(index, id),
    need,
    have: faction[id] ?? 0,
  }
}

/** Стоимость рецепта по цене ресурса. */
export function recipeCost(index: ResourceIndex, need: Stock): number {
  let sum = 0
  for (const id of Object.keys(need)) sum += priceOf(index, id) * (need[id] ?? 0)
  return sum
}

/** Хватает ли склада на рецепт целиком. */
export function recipeFeasible(
  faction: Stock,
  need: Stock
): { feasible: boolean; missing: { id: string; qty: number }[] } {
  const missing: { id: string; qty: number }[] = []
  for (const id of Object.keys(need)) {
    const req = need[id] ?? 0
    const have = faction[id] ?? 0
    if (have < req) missing.push({ id, qty: req - have })
  }
  return { feasible: missing.length === 0, missing }
}

/**
 * «Что можно собрать из имеющегося» — по рецептам брони и крафта.
 * Возвращает список рецептов, для которых склада хватает.
 */
export function craftable<T extends { id: string; name: string; need: Stock }>(
  faction: Stock,
  recipes: readonly T[]
): T[] {
  return recipes.filter((r) => recipeFeasible(faction, r.need).feasible)
}

/**
 * Сколько комплектов рецепта можно собрать — по самому дефицитному ресурсу.
 * Для крафта это обычно 0/1, для патронов — десятки.
 */
export function craftCount(faction: Stock, need: Stock): number {
  let best = Infinity
  for (const id of Object.keys(need)) {
    const req = need[id] ?? 0
    if (req <= 0) continue
    best = Math.min(best, Math.floor((faction[id] ?? 0) / req))
  }
  return best === Infinity ? 0 : best
}

/** Итоги комплекта авто: сумма, позиции, покрытие складом. */
export function autoTotals(groups: readonly AutoGroup[]): {
  sum: number
  positions: number
  covered: number
} {
  let sum = 0
  let positions = 0
  let covered = 0
  for (const g of groups) {
    for (const it of g.lines) {
      sum += it.price * it.need
      if (it.need > 0) positions++
      if (it.need > 0 && it.have >= it.need) covered++
    }
  }
  return { sum, positions, covered }
}

/** Кто владеет ресурсом — для «у кого искать». */
export function topHolders(
  agents: readonly { id: string; name: string; stock: Stock }[],
  id: string
): { agentId: string; name: string; qty: number }[] {
  return agents
    .map((a) => ({ agentId: a.id, name: a.name, qty: a.stock[id] ?? 0 }))
    .filter((x) => x.qty > 0)
    .sort((a, b) => b.qty - a.qty)
}

/** Матрица «агент × ресурс» для сравнения складов: только ненулевые ячейки. */
export function stockMatrix(
  agents: readonly { id: string; name: string; stock: Stock }[],
  ids: readonly string[]
): { agentId: string; name: string; cells: { id: string; qty: number }[]; total: number }[] {
  return agents.map((a) => {
    const cells = ids
      .map((id) => ({ id, qty: a.stock[id] ?? 0 }))
      .filter((c) => c.qty > 0)
    return {
      agentId: a.id,
      name: a.name,
      cells,
      total: cells.length,
    }
  })
}

/** Потребность крафта в ресурсах прайса (внешние предметы отбрасываются). */
export function craftNeed(recipe: CraftRecipe): Stock {
  return recipe.need
}

/** Потребность сета брони — уже в `need`. */
export const armorNeed = (set: ArmorRecipe): Stock => set.need
