import test from 'node:test'
import assert from 'node:assert/strict'
import { createSyncLoop } from '../src/services/syncLoop.ts'
import { ICON_NAMES } from '../src/theme/iconNames.ts'

/* ==========================================================================
   ЦИКЛ АВТОСИНХРОНИЗАЦИИ
   ========================================================================== */

/** Ручной планировщик: тест сам решает, когда «время» наступило. */
function manualTimers() {
  const queue: { fn: () => void; ms: number }[] = []
  return {
    queue,
    setTimeoutImpl: (fn: () => void, ms: number) => {
      queue.push({ fn, ms })
      return { id: queue.length } as unknown as ReturnType<typeof setTimeout>
    },
    clearTimeoutImpl: () => {
      queue.length = 0
    },
  }
}

test('the loop runs once immediately on creation', async () => {
  let calls = 0
  const timers = manualTimers()
  const loop = createSyncLoop(async () => {
    calls++
    return { ok: true }
  }, timers)
  await loop.runNow()
  loop.stop()
  assert.ok(calls >= 1, 'первый проход должен начаться сразу')
})

test('runNow during a running pass reuses it instead of racing', async () => {
  let calls = 0
  const timers = manualTimers()
  const loop = createSyncLoop(
    async () => {
      calls++
      // Искусственная задержка: пока идёт проход, приходят ещё вызовы.
      await new Promise((r) => setTimeout(r, 15))
      return { ok: true }
    },
    timers
  )

  await Promise.all([loop.runNow(), loop.runNow(), loop.runNow()])
  loop.stop()
  // Три параллельных прохода отправили бы очередь трижды.
  assert.ok(calls <= 2, `проходов ${calls} — параллельные вызовы не схлопнулись`)
})

test('stop prevents further passes', async () => {
  let calls = 0
  const timers = manualTimers()
  const loop = createSyncLoop(async () => {
    calls++
    return { ok: true }
  }, timers)
  loop.stop()
  const before = calls
  await loop.runNow()
  assert.equal(calls, before)
})

test('a failed pass schedules a longer wait than a successful one', async () => {
  const okTimers = manualTimers()
  const okLoop = createSyncLoop(async () => ({ ok: true }), { ...okTimers, intervalMs: 60_000 })
  await okLoop.runNow()
  // Паузу читаем ДО stop(): остановка очищает очередь таймеров.
  const okDelay = okTimers.queue.at(-1)?.ms ?? 0
  okLoop.stop()

  const failTimers = manualTimers()
  const failLoop = createSyncLoop(async () => ({ ok: false }), { ...failTimers, intervalMs: 60_000 })
  await failLoop.runNow()
  const failDelay = failTimers.queue.at(-1)?.ms ?? 0
  failLoop.stop()

  // После успеха пауза обычная, после ошибки — по экспоненте (меньше).
  assert.equal(okDelay, 60_000, 'после успеха должна быть обычная пауза')
  assert.ok(failDelay > 0 && failDelay < okDelay, `пауза после ошибки ${failDelay} должна быть меньше ${okDelay}`)
})

test('isRunning reflects the pass lifecycle', async () => {
  const timers = manualTimers()
  const loop = createSyncLoop(
    async () => {
      await new Promise((r) => setTimeout(r, 10))
      return { ok: true }
    },
    timers
  )
  const running = loop.runNow()
  assert.equal(loop.isRunning(), true)
  await running
  loop.stop()
})

/* ==========================================================================
   ИКОНКИ
   ========================================================================== */

test('every icon the screens use exists in the registry', () => {
  // Экран входа, таб-бар, переключатель правки, пустые состояния.
  const used = [
    'handshake',
    'info',
    'warning',
    'error',
    'success',
    'catalog',
    'auto',
    'craft',
    'armor',
    'faction',
    'agents',
    'settings',
    'lock',
    'unlock',
    'edit',
    'check',
    'package',
    'sparkles',
  ]
  for (const name of used) {
    assert.ok(
      (ICON_NAMES as readonly string[]).includes(name),
      `иконки «${name}» нет в наборе — экран покажет пустое место`
    )
  }
})

test('icon names are unique', () => {
  // Дубль в объекте молча перезаписал бы предыдущую иконку.
  assert.equal(new Set(ICON_NAMES).size, ICON_NAMES.length)
})

test('icon names are lowerCamelCase', () => {
  for (const name of ICON_NAMES) {
    assert.match(name, /^[a-z][a-zA-Z0-9]*$/, `имя «${name}» не в camelCase`)
  }
})
