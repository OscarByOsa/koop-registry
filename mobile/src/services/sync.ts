/**
 * Синхронизация: очередь операций, повтор, разрешение конфликтов.
 *
 * Стратегия выбрана под реальный сценарий: агент в глубине Пустошей,
 * связь рвётся на часы, два агента правят один склад.
 *
 *  1. ОЧЕРЕДЬ ПЕРЕЖИВАЕТ ПЕРЕЗАПУСК. Операции лежат в SQLite, а не в памяти.
 *     Правка без записи в очередь — это потерянная правка, поэтому драйвер
 *     пишет снимок и очередь одной транзакцией.
 *
 *  2. ИДЕМПОТЕНТНОСТЬ ПО `opId`. У каждой операции UUID. Сервер применяет
 *     операцию один раз: повтор после обрыва на середине ответа не удвоит
 *     приход. Это дешевле и надёжнее, чем «ровно один раз» по сети.
 *
 *  3. ОСТАТКИ — ДЕЛЬТЫ, ЦЕНЫ — LAST-WRITE-WINS. Сложение дельт не теряет
 *     приход двух агентов: +5 и +3 дают 8, а не 5 или 3. Цена — «последнее
 *     принятое изменение», но КАЖДОЕ попадает в историю, поэтому решение
 *     всегда можно пересмотреть (в отличие от молчаливой перезаписи).
 *
 *  4. СЕРВЕРНЫЙ ВРЕМЕННОЙ РЯД. Метка `at` ставится на устройстве, поэтому
 *     сравниваем не только её: при равных метках решает `opId`, чтобы у всех
 *     устройств получился один и тот же порядок.
 */

import type { AuditKind, OutboxOp, SyncStatus } from '../model.ts'

// Тесты и транспорты импортируют тип отсюда — держим его в публичной поверхности.
export type { OutboxOp }

/** Результат попытки отправить одну операцию. */
export type PushOutcome =
  | { status: 'applied'; opId: string }
  | { status: 'duplicate'; opId: string }
  | { status: 'rejected'; opId: string; reason: string; fatal: boolean }
  | { status: 'retry'; opId: string; reason: string }

/** Транспорт. Реализуется Supabase-клиентом; в тестах — заглушка. */
export interface SyncTransport {
  push(ops: readonly OutboxOp[]): Promise<PushOutcome[]>
  /** Забрать изменения с сервера после `since` (ISO). */
  pull(since: string | null): Promise<PulledChange[]>
}

/** Изменение, пришедшее с сервера. */
export interface PulledChange {
  opId: string
  at: string
  kind: AuditKind
  targetId: string
  payload: Record<string, unknown>
}

/** Состояние синхронизации для индикатора. */
export interface SyncState {
  status: SyncStatus
  pending: number
  lastSyncAt: string | null
  lastError: string | null
}

export const initialSyncState: SyncState = {
  status: 'offline',
  pending: 0,
  lastSyncAt: null,
  lastError: null,
}

/** Сколько раз пробуем отправить операцию, прежде чем признать её «застрявшей». */
export const MAX_ATTEMPTS = 8

/**
 * Экспоненциальная задержка с потолком.
 * 2с, 4с, 8с … 5 мин. Без джиттера: устройств мало, а предсказуемость важнее.
 */
export function backoffMs(attempts: number): number {
  const base = 2000
  const cap = 5 * 60 * 1000
  return Math.min(cap, base * 2 ** Math.max(0, attempts))
}

/**
 * Следующая партия к отправке: не более `limit` операций, старые первыми.
 * Операции, исчерпавшие попытки, не отправляем — иначе одна «ядовитая»
 * операция блокирует очередь навсегда.
 */
export function nextBatch(queue: readonly OutboxOp[], limit = 20): OutboxOp[] {
  return queue
    .filter((op) => op.attempts < MAX_ATTEMPTS)
    .slice()
    .sort((a, b) => (a.at !== b.at ? a.at.localeCompare(b.at) : a.opId.localeCompare(b.opId)))
    .slice(0, limit)
}

/** Операции, которые уже не отправить автоматически. */
export function stuckOps(queue: readonly OutboxOp[]): OutboxOp[] {
  return queue.filter((op) => op.attempts >= MAX_ATTEMPTS)
}

/**
 * Применяет результаты отправки к очереди.
 *
 * `applied` и `duplicate` — операция больше не нужна.
 * `rejected` с `fatal` — тоже убираем, но сообщаем наверх (неверная роль,
 * удалённый ресурс): повторять бессмысленно.
 * `rejected` без `fatal` и `retry` — оставляем с +1 к попыткам.
 */
export function applyOutcomes(
  queue: readonly OutboxOp[],
  outcomes: readonly PushOutcome[]
): { queue: OutboxOp[]; dropped: { opId: string; reason: string }[] } {
  const byId = new Map(outcomes.map((o) => [o.opId, o]))
  const dropped: { opId: string; reason: string }[] = []
  const next: OutboxOp[] = []

  for (const op of queue) {
    const res = byId.get(op.opId)
    if (!res) {
      next.push(op)
      continue
    }
    switch (res.status) {
      case 'applied':
      case 'duplicate':
        dropped.push({ opId: op.opId, reason: res.status })
        break
      case 'rejected':
        if (res.fatal) {
          dropped.push({ opId: op.opId, reason: res.reason })
        } else {
          next.push({ ...op, attempts: op.attempts + 1 })
        }
        break
      case 'retry':
        next.push({ ...op, attempts: op.attempts + 1 })
        break
    }
  }
  return { queue: next, dropped }
}

/**
 * Слияние дельты остатка.
 *
 * Приход складывается, но не уходит в минус: два устройства могли списать
 * одно и то же, и «-5» с «-5» при остатке 6 не должны дать -4.
 */
export function mergeStockDelta(current: number, delta: number): number {
  return Math.max(0, Math.trunc(current) + Math.trunc(delta))
}

/**
 * Разрешение конфликта цены: побеждает более поздняя метка.
 *
 * При равных метках — лексикографически больший `opId`, чтобы порядок был
 * одинаковым на всех устройствах (иначе расхождение навсегда).
 *
 * `winner` указывает, какой из ДВУХ АРГУМЕНТОВ победил: `'local'` — первый,
 * `'remote'` — второй. Функция коммутативна по результату: цена победителя
 * не зависит от порядка аргументов, меняется только метка.
 */
export function resolvePrice(
  local: { price: number; at: string; opId: string },
  remote: { price: number; at: string; opId: string }
): { price: number; at: string; opId: string; winner: 'local' | 'remote' } {
  const cmp = local.at !== remote.at ? local.at.localeCompare(remote.at) : local.opId.localeCompare(remote.opId)
  return cmp >= 0 ? { ...local, winner: 'local' } : { ...remote, winner: 'remote' }
}

/**
 * Сводит счётчик для индикатора сети.
 * Лор: «связь с Эдемом» (онлайн), «тишина в эфире» (офлайн),
 * «караван в пути» (синхронизация), «помехи» (ошибка).
 */
export function describeStatus(state: SyncState): { label: string; tone: 'good' | 'warn' | 'bad' | 'idle' } {
  switch (state.status) {
    case 'online':
      return { label: state.pending > 0 ? `в сети · в очереди ${state.pending}` : 'связь с Эдемом', tone: 'good' }
    case 'syncing':
      return { label: `караван в пути · ${state.pending}`, tone: 'warn' }
    case 'error':
      return { label: state.lastError ? `помехи: ${state.lastError}` : 'помехи в эфире', tone: 'bad' }
    case 'offline':
    default:
      return { label: state.pending > 0 ? `тишина в эфире · ${state.pending} в очереди` : 'тишина в эфире', tone: 'idle' }
  }
}

/**
 * Полный цикл: отправить партию, применить результаты, обновить состояние.
 * Чистая функция от (очередь, транспорт) — поэтому тестируется без сети.
 */
export async function flush(
  queue: readonly OutboxOp[],
  transport: SyncTransport
): Promise<{ queue: OutboxOp[]; state: SyncState; dropped: { opId: string; reason: string }[] }> {
  const batch = nextBatch(queue)
  if (!batch.length) {
    return {
      queue: [...queue],
      state: { status: 'online', pending: queue.length, lastSyncAt: new Date().toISOString(), lastError: null },
      dropped: [],
    }
  }

  let outcomes: PushOutcome[]
  try {
    outcomes = await transport.push(batch)
  } catch (e) {
    const reason = e instanceof Error ? e.message : 'сеть недоступна'
    // Сеть упала: увеличиваем попытки у всей партии, но не теряем её.
    const bumped = queue.map((op) =>
      batch.some((b) => b.opId === op.opId) ? { ...op, attempts: op.attempts + 1 } : op
    )
    return {
      queue: bumped,
      state: { status: 'offline', pending: bumped.length, lastSyncAt: null, lastError: reason },
      dropped: [],
    }
  }

  const { queue: next, dropped } = applyOutcomes(queue, outcomes)
  const fatal = outcomes.find((o) => o.status === 'rejected' && o.fatal)
  const retriable = outcomes.some((o) => o.status === 'retry' || (o.status === 'rejected' && !o.fatal))

  return {
    queue: next,
    state: {
      status: fatal ? 'error' : retriable ? 'online' : 'online',
      pending: next.length,
      lastSyncAt: new Date().toISOString(),
      lastError: fatal && fatal.status === 'rejected' ? fatal.reason : null,
    },
    dropped,
  }
}
