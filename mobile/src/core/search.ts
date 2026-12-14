/**
 * Поиск и фильтры каталога.
 *
 * Агенты вводят названия «как слышали»: «винтовочный ствол» может стать
 * «винтовочныйствол» или «ствол винтовочный». Поэтому поиск:
 *  - нечувствителен к регистру, «ё» и пробелам;
 *  - умеет префиксы и подпоследовательности (fuzzy);
 *  - ищет по названию, id, типу, тегам и поставщику.
 *
 * Всё чистое — тестируется без UI.
 */

import type { Resource, Stock } from '../model.ts'

/** Сортировки каталога (совпадают с сайтом + добавлен риск). */
export type SortMode = 'list' | 'name' | 'priceAsc' | 'priceDesc' | 'risk'

/** Состояние фильтра каталога. */
export interface CatalogFilter {
  query: string
  cat: string
  /** Пусто = все тиры. */
  tiers: readonly string[]
  origins: readonly string[]
  risks: readonly string[]
  /** Только реликвии (отдельный чип лора). */
  relicsOnly: boolean
  sort: SortMode
}

export const emptyFilter: CatalogFilter = {
  query: '',
  cat: '',
  tiers: [],
  origins: [],
  risks: [],
  relicsOnly: false,
  sort: 'list',
}

/** Нормализация: нижний регистр, ё→е, схлопнутые пробелы. */
export function norm(s: string): string {
  return s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim()
}

/** Компактная форма без пробелов — для «винтовочныйствол». */
const squash = (s: string): string => norm(s).replace(/\s+/g, '')

/**
 * Совпадение по одному полю с «мягким» допуском.
 *
 * Подпоследовательность применяем только к НАЗВАНИЮ и ID — и только для
 * запросов от 3 символов. Иначе «ствол» находится в «Бытовой хлам»: с,т,в,о,л
 * случайно идут по порядку в склеенном тексте разных полей. Поиск, который
 * выдаёт 20 позиций на запрос из 5 букв, для агента в перчатках бесполезен.
 */
function fieldHit(value: string, query: string): boolean {
  const v = norm(value)
  const q = norm(query)
  if (!q) return true
  if (v.includes(q)) return true
  const vs = v.replace(/\s+/g, '')
  const qs = q.replace(/\s+/g, '')
  if (vs.includes(qs)) return true
  if (qs.length < 3) return false
  let i = 0
  for (const ch of vs) {
    if (ch === qs[i]) i++
    if (i === qs.length) return true
  }
  return false
}

/**
 * Единый текст для поиска по ресурсу.
 * Поля проверяются по отдельности: склейка даёт ложные срабатывания.
 */
function matchesResource(r: Resource, catLabel: string, query: string): boolean {
  return (
    fieldHit(r.name, query) ||
    fieldHit(r.id, query) ||
    fieldHit(catLabel, query) ||
    fieldHit(r.supplier, query) ||
    fieldHit(r.description, query) ||
    r.tags.some((t) => fieldHit(t, query))
  )
}

/** Применяет фильтр к списку ресурсов. Скрытые не показываем никогда. */
export function filterResources(
  resources: readonly Resource[],
  f: CatalogFilter,
  catLabel: (cat: string) => string
): Resource[] {
  const out = resources.filter((r) => {
    if (r.hidden) return false
    if (f.cat && r.cat !== f.cat) return false
    if (f.tiers.length && !f.tiers.includes(r.tier)) return false
    if (f.origins.length && !f.origins.includes(r.origin)) return false
    if (f.risks.length && !f.risks.includes(r.risk)) return false
    if (f.relicsOnly && r.risk !== 'relic') return false
    if (f.query && !matchesResource(r, catLabel(r.cat), f.query)) return false
    return true
  })
  return sortResources(out, f.sort)
}

const RISK_ORDER: Record<string, number> = { relic: 0, gray: 1, normal: 2 }

/** Сортировка. «По риску»: сначала реликвии — они важнее по лору. */
export function sortResources(list: Resource[], sort: SortMode): Resource[] {
  const copy = [...list]
  switch (sort) {
    case 'name':
      copy.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
      break
    case 'priceAsc':
      copy.sort((a, b) => a.price - b.price)
      break
    case 'priceDesc':
      copy.sort((a, b) => b.price - a.price)
      break
    case 'risk':
      copy.sort((a, b) => {
        const d = (RISK_ORDER[a.risk] ?? 9) - (RISK_ORDER[b.risk] ?? 9)
        return d !== 0 ? d : b.price - a.price
      })
      break
    case 'list':
    default:
      copy.sort((a, b) => a.order - b.order)
      break
  }
  return copy
}

/** Поиск по складу и агенту одновременно (вкладка «Склады агентов»). */
export function filterAgentBlocks<T extends { name: string; stock: Stock }>(
  agents: readonly T[],
  query: string,
  nameOf: (id: string) => string
): T[] {
  const q = query.trim()
  if (!q) return [...agents]
  return agents.filter((a) => {
    if (fieldHit(a.name, q)) return true
    // Или в складе есть подходящий ресурс.
    return Object.keys(a.stock).some((id) => (a.stock[id] ?? 0) > 0 && fieldHit(nameOf(id), q))
  })
}

/** Инкрементальный поиск для больших списков: ранжируем по «качеству» совпадения. */
export function rankSearch(resources: readonly Resource[], query: string): Resource[] {
  const q = norm(query)
  if (!q) return []
  const scored: { r: Resource; score: number }[] = []
  for (const r of resources) {
    const name = norm(r.name)
    let score = -1
    if (name === q) score = 0
    else if (name.startsWith(q)) score = 1
    else if (name.includes(q)) score = 2
    else if (squash(r.name).includes(squash(query))) score = 3
    else if (fieldHit(r.name, query)) score = 4
    else if (fieldHit(r.id, query)) score = 5
    if (score >= 0) scored.push({ r, score })
  }
  scored.sort((a, b) => (a.score !== b.score ? a.score - b.score : a.r.order - b.r.order))
  return scored.map((s) => s.r)
}
