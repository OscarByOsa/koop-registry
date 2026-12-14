/**
 * QR-маркировка: ящики, реликвии, склады.
 *
 * Формат кода — единственное, что связывает наклейку на ящике с реестром,
 * поэтому он версионируется и разбирается строго:
 *
 *   KOOP1:<kind>:<refId>[:<label>]
 *
 *   KOOP1:relic:plastina_stal:Эдем-партия-7
 *   KOOP1:box:agent:oscarbyosa
 *   KOOP1:stock:faction
 *
 * Префикс `KOOP1` не даёт чужому QR-коду (ссылка, платёжка) быть принятым за
 * метку Кооперата. Разбор возвращает результат-объект, а не исключение:
 * сканер в поле не должен падать из-за мусора на наклейке.
 */

/** Что маркируем. */
export type QrKind = 'resource' | 'relic' | 'box' | 'stock' | 'agent'

export const QR_KINDS: readonly QrKind[] = ['resource', 'relic', 'box', 'stock', 'agent']

export const QR_PREFIX = 'KOOP1'

export interface QrPayload {
  kind: QrKind
  refId: string
  label: string
}

export type QrParse =
  | { ok: true; payload: QrPayload }
  | { ok: false; error: string }

/** Разделитель — двоеточие. Метка может содержать пробелы, но не двоеточия. */
const SEP = ':'

/** Максимальная длина метки: QR с длинной строкой читается хуже. */
export const QR_LABEL_MAX = 64

/** Санитайзер метки: убирает разделители и переводы строк. */
export function cleanLabel(label: string): string {
  return label.replace(/[\r\n:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, QR_LABEL_MAX)
}

/** Кодирует метку. */
export function encodeQr(payload: QrPayload): string {
  const label = cleanLabel(payload.label)
  const base = `${QR_PREFIX}${SEP}${payload.kind}${SEP}${payload.refId}`
  return label ? `${base}${SEP}${label}` : base
}

/** Разбирает отсканированную строку. Никогда не бросает. */
export function decodeQr(raw: string): QrParse {
  const text = (raw ?? '').trim()
  if (!text) return { ok: false, error: 'пустой код' }
  const parts = text.split(SEP)
  if (parts[0] !== QR_PREFIX) {
    return { ok: false, error: 'это не метка Кооперата' }
  }
  if (parts.length < 3) return { ok: false, error: 'код обрезан' }

  const kind = parts[1] as QrKind
  if (!QR_KINDS.includes(kind)) return { ok: false, error: `неизвестный тип метки «${parts[1]}»` }

  const refId = parts[2].trim()
  if (!refId) return { ok: false, error: 'в метке нет идентификатора' }
  // Сканер мог добавить лишние сегменты — остальное считаем меткой.
  const label = parts.slice(3).join(SEP).trim()

  return { ok: true, payload: { kind, refId, label } }
}

/** Метка для позиции прайса. */
export const resourceQr = (id: string, label = ''): string => encodeQr({ kind: 'resource', refId: id, label })

/** Метка для реликвии: подпись обычно содержит партию и поставщика. */
export const relicQr = (id: string, label = ''): string => encodeQr({ kind: 'relic', refId: id, label })

/** Метка склада агента. */
export const agentStockQr = (agentId: string, label = ''): string => encodeQr({ kind: 'stock', refId: agentId, label })

/** Метка склада фракции. */
export const factionStockQr = (label = ''): string => encodeQr({ kind: 'stock', refId: 'faction', label })

/** Метка ящика с привязкой к владельцу (агент или фракция). */
export const boxQr = (ownerId: string, label = ''): string => encodeQr({ kind: 'box', refId: ownerId, label })

/**
 * Куда ведёт метка: экран и параметры навигации.
 * Один разбор — одно место правды для «отсканировали и перешли».
 */
export function routeForQr(payload: QrPayload): { screen: string; params: Record<string, string> } {
  switch (payload.kind) {
    case 'resource':
      return { screen: 'ResourceCard', params: { id: payload.refId } }
    case 'relic':
      return { screen: 'RelicCard', params: { id: payload.refId } }
    case 'stock':
      return payload.refId === 'faction'
        ? { screen: 'Faction', params: {} }
        : { screen: 'AgentStock', params: { agentId: payload.refId } }
    case 'box':
      return payload.refId === 'faction'
        ? { screen: 'Faction', params: {} }
        : { screen: 'AgentStock', params: { agentId: payload.refId } }
    case 'agent':
      return { screen: 'AgentStock', params: { agentId: payload.refId } }
  }
}

/**
 * Проверка «эта метка про этот ресурс».
 * Нужна при сканировании ящика: агент видит, что взял не то.
 */
export function qrMatchesResource(raw: string, resourceId: string): boolean {
  const parsed = decodeQr(raw)
  return parsed.ok && parsed.payload.refId === resourceId && (parsed.payload.kind === 'resource' || parsed.payload.kind === 'relic')
}
