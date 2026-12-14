/**
 * Цикл синхронизации без React Native.
 *
 * Здесь только логика: когда запускать проход, как схлопывать параллельные
 * вызовы, как отступать при ошибках. Подписка на `AppState` (возврат
 * приложения на передний план) живёт в `syncEngine.ts` — иначе этот модуль
 * нельзя было бы проверить в тестах, а именно в нём больше всего условий.
 */

/** Что делает один проход. Возвращает признак успеха для расчёта паузы. */
export type Pass = () => Promise<{ ok: boolean }>

export interface LoopOptions {
  /** Пауза между проходами в норме. */
  intervalMs?: number
  /** Пауза после неудачи: растёт по экспоненте, но не больше потолка. */
  backoff?: (failures: number) => number
  /** Планировщик. Вынесен, чтобы тесты шли без таймеров. */
  setTimeoutImpl?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>
  clearTimeoutImpl?: (id: ReturnType<typeof setTimeout>) => void
}

export interface SyncLoop {
  /** Внеочередной проход. Параллельные вызовы схлопываются в один. */
  runNow: () => Promise<void>
  /** Остановить цикл. */
  stop: () => void
  /** Идёт ли проход прямо сейчас. */
  isRunning: () => boolean
}

/**
 * Создаёт цикл и сразу запускает первый проход.
 *
 * Ключевое правило: два параллельных прохода недопустимы. Они отправили бы
 * одну и ту же очередь дважды, сервер ответил бы `duplicate` на второй —
 * не потеря данных, но лишний трафик в поле. Поэтому `runNow` во время
 * работы возвращает текущий проход, а не начинает новый.
 */
export function createSyncLoop(pass: Pass, options: LoopOptions = {}): SyncLoop {
  const intervalMs = options.intervalMs ?? 60_000
  const backoff = options.backoff ?? ((n: number) => Math.min(300_000, 2000 * 2 ** (n - 1)))
  const setT = options.setTimeoutImpl ?? setTimeout
  const clearT = options.clearTimeoutImpl ?? clearTimeout

  let stopped = false
  let failures = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let running: Promise<void> | null = null

  const schedule = () => {
    if (stopped) return
    const delay = failures > 0 ? backoff(failures) : intervalMs
    timer = setT(() => void tick(), delay)
  }

  const tick = async (): Promise<void> => {
    if (stopped) return
    try {
      const result = await pass()
      failures = result.ok ? 0 : failures + 1
    } catch {
      failures++
    }
    schedule()
  }

  const runNow = async (): Promise<void> => {
    if (stopped) return
    if (running) return running
    if (timer) {
      clearT(timer)
      timer = null
    }
    running = tick().finally(() => {
      running = null
    })
    return running
  }

  void runNow()

  return {
    runNow,
    stop: () => {
      stopped = true
      if (timer) clearT(timer)
      timer = null
    },
    isRunning: () => running !== null,
  }
}
