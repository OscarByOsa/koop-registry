/**
 * Форматирование чисел и «гайки».
 *
 * Вынесено из UI, потому что те же строки нужны в PDF/PNG-экспорте и в тестах.
 * Логика повторяет сайт байт-в-байт: `toLocaleString('ru-RU')` и склонение
 * «гайка / гайки / гаек».
 */

const RU = 'ru-RU'

/** 12345 -> "12 345". */
export const fmt = (n: number | null | undefined): string =>
  Number(n || 0).toLocaleString(RU)

/** Склонение валюты Кооперата. */
export function pluralGayka(n: number): string {
  const abs = Math.abs(n) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return 'гаек'
  if (last === 1) return 'гайка'
  if (last >= 2 && last <= 4) return 'гайки'
  return 'гаек'
}

/** "1 200 гаек" — готовая подпись суммы. */
export const gaykaText = (n: number): string => `${fmt(n)} ${pluralGayka(n)}`

/**
 * Цена как её показывает прайс: подпись диапазона («3–4») важнее числа,
 * потому что в прайсе «3–4» — не среднее, а именно диапазон.
 */
export function priceText(item: { price: number; priceLabel?: string | null } | null | undefined): string {
  if (!item) return '—'
  if (item.priceLabel) return item.priceLabel
  return fmt(item.price)
}

/** Цена за 1 шт. с единицей измерения: "12 / шт". */
export function unitPriceText(item: { price: number; priceLabel?: string | null; unit?: string }): string {
  const unit = item.unit && item.unit !== 'шт' ? item.unit : 'шт'
  return `${priceText(item)} / ${unit}`
}

/** Процент с одним знаком, но без хвостового ".0". */
export function percent(part: number, total: number): string {
  if (!total) return '0%'
  const v = (part / total) * 100
  const s = v >= 10 || v === 0 ? v.toFixed(0) : v.toFixed(1)
  return `${s.replace(/\.0$/, '')}%`
}

/** Короткая дата/время для журнала и подписей экспорта. */
export function stampDate(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10)
}

export function humanDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(RU, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** «3 ч назад» — для «тишины от агента». */
export function humanAgo(iso: string, now: number = Date.now()): string {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return '—'
  const sec = Math.max(0, Math.round((now - t) / 1000))
  if (sec < 60) return 'только что'
  const min = Math.round(sec / 60)
  if (min < 60) return `${min} мин назад`
  const hours = Math.round(min / 60)
  if (hours < 24) return `${hours} ч назад`
  const days = Math.round(hours / 24)
  return `${days} дн назад`
}
