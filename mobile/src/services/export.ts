/**
 * Содержимое экспортов — чистые данные, без React Native.
 *
 * PDF (expo-print), PNG (view-shot) и Excel (SheetJS) рисуют одно и то же,
 * поэтому описание документа строится здесь один раз:
 *
 *   ExportDoc = { title, subtitle, sections: Section[] }
 *
 * Драйверы (`src/services/export/*.ts`) только переводят это в HTML, картинку
 * или книгу. Так экспорт проверяется тестами, а не глазами на телефоне, и
 * PDF с Excel не расходятся по составу колонок.
 */

import type { Resource, Stock, Registry, Agent, AuditEntry } from '../model.ts'
import { gaykaText, fmt, priceText } from '../core/format.ts'
import {
  indexById,
  stockValue,
  relicShare,
  stockPositions,
  autoTotals,
  deficit,
  type ResourceIndex,
} from '../core/calc.ts'
import { percent } from '../core/format.ts'
import { TIERS, CATS } from '../db/seed.ts'
import { autoFor, armorFor } from '../db/site.ts'

/** Колонка таблицы. */
export interface Column {
  key: string
  title: string
  /** Числовая колонка — выравнивается вправо и суммируется в Excel. */
  numeric?: boolean
  /** Ширина в символах для Excel. */
  width?: number
}

export type Cell = string | number

export interface TableSection {
  kind: 'table'
  title: string
  subtitle?: string
  columns: Column[]
  rows: Cell[][]
  /** Строка итога (например, «Итого: 12 345 гаек»). */
  footer?: Cell[]
}

export interface StatsSection {
  kind: 'stats'
  title: string
  items: { label: string; value: string; hint?: string }[]
}

export type Section = TableSection | StatsSection

export interface ExportDoc {
  title: string
  subtitle: string
  sections: Section[]
  /** Подпись печатью Кооперата (SVG → PNG). */
  seal: boolean
  /** Дата формирования — одна на весь документ. */
  generatedAt: string
}

const catName = (id: string): string => CATS[id as keyof typeof CATS] ?? '—'

/** Подпись документа: единый стиль печати Кооперата. */
export function docSubtitle(extra: string, at: string = new Date().toISOString()): string {
  const d = new Date(at)
  const stamp = Number.isNaN(d.getTime()) ? at : d.toLocaleString('ru-RU')
  return `${extra} · обновлено ${stamp}`
}

/* ==========================================================================
   КАТАЛОГ
   ========================================================================== */

/**
 * Каталог: по разделам редкости, как на сайте.
 * В мобильной версии добавлены происхождение и риск — их и печатаем.
 */
export function catalogDoc(resources: readonly Resource[], at: string = new Date().toISOString()): ExportDoc {
  const byTier = new Map<string, Resource[]>()
  for (const t of TIERS) byTier.set(t.id, [])
  for (const r of resources) {
    const key = byTier.has(r.tier) ? r.tier : 'other'
    byTier.get(key)!.push(r)
  }

  const sections: Section[] = []
  for (const t of TIERS) {
    const items = byTier.get(t.id) ?? []
    if (!items.length) continue
    const sum = items.reduce((s, r) => s + r.price, 0)
    sections.push({
      kind: 'table',
      title: `${t.name} — ${items.length} поз. (${gaykaText(sum)})`,
      subtitle: t.hint,
      columns: [
        { key: 'name', title: 'Ресурс', width: 34 },
        { key: 'cat', title: 'Тип', width: 16 },
        { key: 'price', title: 'Цена, гайки', numeric: true, width: 14 },
        { key: 'origin', title: 'Происхождение', width: 14 },
        { key: 'risk', title: 'Риск', width: 12 },
        { key: 'supplier', title: 'Поставщик', width: 20 },
        { key: 'note', title: 'Комментарий', width: 30 },
      ],
      rows: items.map((r) => [
        r.name,
        catName(r.cat),
        priceText(r),
        originLabel(r.origin),
        riskLabel(r.risk),
        r.supplier || '',
        r.note || '',
      ]),
    })
  }

  return {
    title: 'Кооперат — Каталог ресурсов',
    subtitle: docSubtitle(`Прайс-лист в гайках · ${resources.length} позиций`, at),
    sections,
    seal: true,
    generatedAt: at,
  }
}

export const originLabel = (o: string): string =>
  o === 'eden' ? 'Эдем' : o === 'unknown' ? 'неизвестно' : 'Пустоши'

export const riskLabel = (r: string): string => (r === 'relic' ? 'реликвия' : r === 'gray' ? 'серый' : 'обычный')

/* ==========================================================================
   СКЛАДЫ
   ========================================================================== */

/** Один склад: строки ресурс/кол-во/цена/сумма + доля реликвий. */
export function stockDoc(
  index: ResourceIndex,
  title: string,
  stock: Stock,
  at: string = new Date().toISOString()
): ExportDoc {
  const ids = Object.keys(stock).filter((id) => (stock[id] ?? 0) > 0)
  const rows = ids
    .map((id) => ({ id, qty: stock[id], res: index.get(id) }))
    .sort((a, b) => {
      const ca = catName(a.res?.cat ?? '')
      const cb = catName(b.res?.cat ?? '')
      if (ca !== cb) return ca.localeCompare(cb, 'ru')
      return (a.res?.name ?? a.id).localeCompare(b.res?.name ?? b.id, 'ru')
    })

  const total = stockValue(index, stock)
  const relics = relicShare(index, stock)

  return {
    title,
    subtitle: docSubtitle(`${stockPositions(stock)} позиций · ${gaykaText(total)}`, at),
    sections: [
      {
        kind: 'stats',
        title: 'Итоги',
        items: [
          { label: 'Стоимость склада', value: gaykaText(total) },
          { label: 'Позиций', value: fmt(stockPositions(stock)) },
          { label: 'Доля реликвий', value: percent(relics.value, relics.total), hint: gaykaText(relics.value) },
        ],
      },
      {
        kind: 'table',
        title: 'Содержимое',
        columns: [
          { key: 'name', title: 'Ресурс', width: 34 },
          { key: 'cat', title: 'Тип', width: 16 },
          { key: 'price', title: 'Цена', numeric: true, width: 12 },
          { key: 'qty', title: 'Кол-во', numeric: true, width: 10 },
          { key: 'sum', title: 'Стоимость', numeric: true, width: 14 },
          { key: 'risk', title: 'Риск', width: 12 },
        ],
        rows: rows.map((row) => [
          row.res?.name ?? row.id,
          catName(row.res?.cat ?? ''),
          priceText(row.res ?? null),
          row.qty,
          (row.res?.price ?? 0) * row.qty,
          riskLabel(row.res?.risk ?? 'normal'),
        ]),
        footer: ['Итого', '', '', '', total, ''],
      },
    ],
    seal: true,
    generatedAt: at,
  }
}

/** Все склады одним документом: фракция + агенты. */
export function allStocksDoc(registry: Registry, at: string = new Date().toISOString()): ExportDoc {
  const index = indexById(registry.resources)
  const docs = [
    stockDoc(index, 'Склад фракции', registry.faction, at),
    ...registry.agents.map((a) => stockDoc(index, `${a.name} (${a.role})`, a.stock, at)),
  ]

  const sections: Section[] = []
  for (const d of docs) sections.push(...d.sections)

  return {
    title: 'Кооперат — Склады',
    subtitle: docSubtitle('Склад фракции и склады агентов', at),
    sections,
    seal: true,
    generatedAt: at,
  }
}

/* ==========================================================================
   КРАФТ АВТО
   ========================================================================== */

export function autoDoc(registry: Registry, at: string = new Date().toISOString()): ExportDoc {
  const recipe = autoFor(registry)
  const totals = autoTotals(recipe.groups)

  const sections: Section[] = [
    {
      kind: 'stats',
      title: 'Комплект целиком',
      items: [
        { label: 'Стоимость', value: gaykaText(totals.sum), hint: 'по ценам прайса' },
        { label: 'Позиций', value: fmt(totals.positions), hint: `${recipe.groups.length} систем` },
        { label: 'Есть на складе', value: `${fmt(totals.covered)} из ${fmt(totals.positions)}` },
      ],
    },
  ]

  for (const g of recipe.groups) {
    const sum = g.lines.reduce((s, l) => s + l.price * l.need, 0)
    sections.push({
      kind: 'table',
      title: `${g.title} — ${gaykaText(sum)}`,
      subtitle: g.hint,
      columns: [
        { key: 'name', title: 'Позиция', width: 34 },
        { key: 'need', title: 'Нужно', numeric: true, width: 10 },
        { key: 'have', title: 'На складе', numeric: true, width: 12 },
        { key: 'covered', title: 'Статус', width: 16 },
        { key: 'sum', title: 'Сумма', numeric: true, width: 12 },
      ],
      rows: g.lines.map((l) => [
        l.name,
        l.need,
        l.have,
        l.need > 0 && l.have >= l.need ? '✓ на складе' : l.have > 0 ? `не хватает ${l.need - l.have}` : '',
        l.price * l.need,
      ]),
    })
  }

  return {
    title: 'Кооперат — Крафт авто',
    subtitle: docSubtitle('Отмечается только то, что уже есть на складе фракции', at),
    sections,
    seal: true,
    generatedAt: at,
  }
}

/* ==========================================================================
   БРОНЯ ТИР-5
   ========================================================================== */

export function armorDoc(registry: Registry, at: string = new Date().toISOString()): ExportDoc {
  const sets = armorFor(registry)
  const index = indexById(registry.resources)
  const sections: Section[] = sets.map((s) => {
    const resCost = s.lines.reduce((sum, l) => sum + l.price * l.need, 0)
    return {
      kind: 'table' as const,
      title: `${s.name} — ${gaykaText(s.price)}`,
      subtitle: `В цену включена 15% надбавка за сборку · ресурсы по прайсу: ${gaykaText(resCost)}`,
      columns: [
        { key: 'name', title: 'Ресурс', width: 34 },
        { key: 'need', title: 'Кол-во', numeric: true, width: 10 },
        { key: 'have', title: 'На складе', numeric: true, width: 12 },
        { key: 'cost', title: 'Стоимость', numeric: true, width: 14 },
      ],
      rows: s.lines.map((l) => [
        l.name,
        l.need,
        registry.faction[l.id] ?? 0,
        l.price * l.need,
      ]),
      footer: ['Итого', '', '', resCost] as Cell[],
    }
  })

  return {
    title: 'Кооперат — Броня тир-5',
    subtitle: docSubtitle(`${sets.length} сета · ${index.size} ресурсов в прайсе`, at),
    sections,
    seal: true,
    generatedAt: at,
  }
}

/* ==========================================================================
   РЕЛИКВИИ
   ========================================================================== */

/** Реестр реликвий: отдельный учёт, происхождение, проверка. */
export function relicsDoc(registry: Registry, at: string = new Date().toISOString()): ExportDoc {
  const relics = registry.resources.filter((r) => r.risk === 'relic')

  const holders = (id: string): number => {
    let n = registry.faction[id] ?? 0
    for (const a of registry.agents) n += a.stock[id] ?? 0
    return n
  }

  const totalValue = relics.reduce((s, r) => s + r.price * holders(r.id), 0)

  return {
    title: 'Кооперат — Реестр реликвий',
    subtitle: docSubtitle(`${relics.length} позиций · ${gaykaText(totalValue)} на складах`, at),
    sections: [
      {
        kind: 'stats',
        title: 'Теневая часть рынка',
        items: [
          { label: 'Позиций', value: fmt(relics.length) },
          { label: 'Стоимость', value: gaykaText(totalValue) },
          { label: 'Проверено', value: `${relics.filter((r) => r.verified).length} из ${relics.length}` },
        ],
      },
      {
        kind: 'table',
        title: 'Реликвии',
        columns: [
          { key: 'name', title: 'Реликвия', width: 30 },
          { key: 'price', title: 'Цена', numeric: true, width: 12 },
          { key: 'origin', title: 'Происхождение', width: 14 },
          { key: 'supplier', title: 'Поставщик', width: 22 },
          { key: 'qty', title: 'На складах', numeric: true, width: 12 },
          { key: 'verified', title: 'Проверено', width: 12 },
        ],
        rows: relics.map((r) => [
          r.name,
          priceText(r),
          originLabel(r.origin),
          r.supplier || '—',
          holders(r.id),
          r.verified ? 'да' : 'нет',
        ]),
      },
    ],
    seal: true,
    generatedAt: at,
  }
}

/* ==========================================================================
   ДЕФИЦИТ
   ========================================================================== */

export function deficitDoc(registry: Registry, at: string = new Date().toISOString()): ExportDoc {
  const index = indexById(registry.resources)
  const recipe = autoFor(registry)
  const stocks = [registry.faction, ...registry.agents.map((a) => a.stock)]
  const rows = deficit(index, stocks, recipe.need)

  return {
    title: 'Кооперат — Список дефицита',
    subtitle: docSubtitle('Агрегация нехватки по фракции и агентам', at),
    sections: [
      {
        kind: 'table',
        title: `Не хватает ${rows.length} позиций`,
        columns: [
          { key: 'name', title: 'Ресурс', width: 34 },
          { key: 'need', title: 'Нужно', numeric: true, width: 10 },
          { key: 'have', title: 'Есть', numeric: true, width: 10 },
          { key: 'missing', title: 'Не хватает', numeric: true, width: 12 },
          { key: 'cost', title: 'Докупить, гаек', numeric: true, width: 16 },
        ],
        rows: rows.map((d) => [d.name, d.need, d.have, d.missing, d.missing * d.price]),
      },
    ],
    seal: true,
    generatedAt: at,
  }
}

/* ==========================================================================
   АУДИТ
   ========================================================================== */

export function auditDoc(entries: readonly AuditEntry[], at: string = new Date().toISOString()): ExportDoc {
  const rows = entries.map((e) => [
    new Date(e.at).toLocaleString('ru-RU'),
    e.actorId,
    e.kind,
    e.target,
    String(e.before ?? '—'),
    String(e.after ?? '—'),
    riskLabel(e.risk),
  ])

  return {
    title: 'Кооперат — История изменений',
    subtitle: docSubtitle(`${entries.length} записей`, at),
    sections: [
      {
        kind: 'table',
        title: 'Журнал',
        columns: [
          { key: 'at', title: 'Когда', width: 20 },
          { key: 'who', title: 'Кто', width: 16 },
          { key: 'kind', title: 'Операция', width: 12 },
          { key: 'target', title: 'Объект', width: 30 },
          { key: 'before', title: 'Было', width: 16 },
          { key: 'after', title: 'Стало', width: 16 },
          { key: 'risk', title: 'Риск', width: 10 },
        ],
        rows,
      },
    ],
    seal: true,
    generatedAt: at,
  }
}

/* ==========================================================================
   EXCEL
   ========================================================================== */

/** Лист Excel из секции-таблицы. */
export interface SheetSpec {
  name: string
  header: Cell[]
  rows: Cell[][]
  cols: { wch: number }[]
  footer?: Cell[]
}

/** Имя листа Excel: не длиннее 31 символа и без запрещённых знаков. */
export function sheetName(title: string): string {
  return title
    .replace(/[[\]:*?/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31) || 'Лист'
}

/** Документ → набор листов (по одному на таблицу). */
export function toSheets(doc: ExportDoc): SheetSpec[] {
  const sheets: SheetSpec[] = []
  const used = new Set<string>()
  for (const s of doc.sections) {
    if (s.kind !== 'table') continue
    let name = sheetName(s.title)
    // Excel не допускает одинаковых имён листов.
    let n = 2
    const base = name
    while (used.has(name)) {
      name = sheetName(`${base} ${n}`)
      n++
    }
    used.add(name)
    sheets.push({
      name,
      header: s.columns.map((c) => c.title),
      rows: s.rows,
      cols: s.columns.map((c) => ({ wch: c.width ?? 18 })),
      ...(s.footer ? { footer: s.footer } : {}),
    })
  }
  return sheets
}

/* ==========================================================================
   ОБЩЕЕ
   ========================================================================== */

/** Есть ли в документе что печатать. */
export function hasContent(doc: ExportDoc): boolean {
  return doc.sections.some((s) => (s.kind === 'table' ? s.rows.length > 0 : s.items.length > 0))
}

/** Имя файла экспорта: единая схема для всех форматов. */
export function exportFilename(kind: string, ext: string, at: string = new Date().toISOString()): string {
  const stamp = at.slice(0, 10)
  return `koop-${kind}-${stamp}.${ext}`
}

/** Итоговая строка под документом. */
export function footerNote(): string {
  return 'Кооперат · валюта: гайка · экспорт с печатью Кооперата'
}

export type { Agent }
