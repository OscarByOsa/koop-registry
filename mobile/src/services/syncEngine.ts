/**
 * Движок синхронизации: связывает очередь из SQLite с Supabase.
 *
 * До этого модуля `flush()` и транспорт существовали, но никто их не вызывал —
 * операции копились в очереди и никогда не уезжали. Здесь появляется то, чего
 * не хватало:
 *
 *  - **Сессия** — токен в SecureStore, автообновление по refresh token;
 *  - **Цикл** — отправить очередь, забрать изменения, повторить при обрыве;
 *  - **Триггеры** — при появлении сети, при возврате в приложение, по таймеру.
 *
 * Ключевое правило: движок никогда не теряет операцию. Если сеть упала,
 * попытка засчитывается, операция остаётся в очереди и уедет в следующий раз.
 */

import { AppState, type AppStateStatus } from 'react-native'
import { flush, backoffMs, nextBatch, describeStatus } from './sync.ts'
import { createSyncLoop } from './syncLoop.ts'
import {
  createSupabaseTransport,
  projectConfig,
  refreshSession,
  signIn,
  signUp,
  fetchProfile,
  type AuthSession,
  type FetchLike,
  type SupabaseConfig,
} from './supabase.ts'
import type { OutboxOp, SyncStatus } from '../model.ts'
import { saveToken, readToken, clearToken } from './native.ts'

/* ==========================================================================
   СЕССИЯ
   ========================================================================== */

/** Сохранённая сессия в SecureStore (одна строка JSON). */
export interface StoredSession {
  accessToken: string
  refreshToken: string
  expiresAt: number
  userId: string
  email: string
}

export const toStored = (s: AuthSession): StoredSession => ({
  accessToken: s.accessToken,
  refreshToken: s.refreshToken,
  expiresAt: s.expiresAt,
  userId: s.userId,
  email: s.email,
})

/** Читает сессию из SecureStore. */
export async function loadSession(): Promise<StoredSession | null> {
  const raw = await readToken()
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as StoredSession
    if (!parsed.accessToken || !parsed.refreshToken) return null
    return parsed
  } catch {
    return null
  }
}

/** Сохраняет сессию. */
export async function saveSession(session: StoredSession): Promise<void> {
  await saveToken(JSON.stringify(session))
}

/** Удаляет сессию (выход). */
export async function dropSession(): Promise<void> {
  await clearToken()
}

/* ==========================================================================
   СОБЫТИЕ ВЫХОДА
   ========================================================================== */

type SignOutListener = () => void
const signOutListeners = new Set<SignOutListener>()

/**
 * Подписка на выход из аккаунта.
 *
 * Экран синхронизации живёт внутри навигатора и не может напрямую сказать
 * корню «покажи вход». Через это событие корень узнаёт о выходе и
 * возвращает экран входа — иначе агент остался бы в реестре без сессии
 * и не понимал, почему правки больше не уезжают.
 */
export function onSignOut(listener: SignOutListener): () => void {
  signOutListeners.add(listener)
  return () => signOutListeners.delete(listener)
}

/** Выход: удаляет сессию и сообщает корню приложения. */
export async function signOut(): Promise<void> {
  await dropSession()
  for (const listener of signOutListeners) listener()
}

/**
 * Возвращает рабочий access token: обновляет истёкший заранее.
 * Запас 60 секунд — чтобы запрос не истёк в пути.
 */
export async function ensureFreshToken(
  env: Record<string, string | undefined>,
  session: StoredSession,
  fetchImpl: FetchLike,
  now: number = Date.now()
): Promise<StoredSession> {
  if (session.expiresAt - 60_000 > now) return session

  const project = projectConfig(env)
  if (!project) return session

  const refreshed = await refreshSession(project.url, project.anonKey, session.refreshToken, fetchImpl)
  if (!refreshed) return session

  const next: StoredSession = { ...toStored(refreshed), email: session.email }
  await saveSession(next)
  return next
}

/* ==========================================================================
   ВХОД
   ========================================================================== */

export type LoginResult =
  | { ok: true; session: StoredSession; role: string }
  | { ok: false; error: string; needsConfirm?: boolean }

/** Вход по email и паролю + чтение роли с сервера. */
export async function login(
  env: Record<string, string | undefined>,
  email: string,
  password: string,
  fetchImpl: FetchLike
): Promise<LoginResult> {
  const project = projectConfig(env)
  if (!project) {
    return { ok: false, error: 'Синхронизация не настроена: нет URL и ключа Supabase' }
  }

  const res = await signIn(project.url, project.anonKey, email, password, fetchImpl)
  if (!res.ok) return { ok: false, error: res.error }

  const session = toStored(res.session)
  await saveSession(session)

  const config: SupabaseConfig = { ...project, accessToken: session.accessToken }
  const profile = await fetchProfile(config, session.userId, fetchImpl)
  return { ok: true, session, role: profile?.role ?? 'observer' }
}

/** Регистрация. Может потребовать подтверждения email. */
export async function register(
  env: Record<string, string | undefined>,
  email: string,
  password: string,
  fetchImpl: FetchLike
): Promise<LoginResult> {
  const project = projectConfig(env)
  if (!project) {
    return { ok: false, error: 'Синхронизация не настроена: нет URL и ключа Supabase' }
  }

  const res = await signUp(project.url, project.anonKey, email, password, fetchImpl)
  if (!res.ok) return { ok: false, error: res.error }

  if (!res.session) {
    return {
      ok: false,
      error: 'Аккаунт создан. Подтвердите email по ссылке из письма, затем войдите',
      needsConfirm: true,
    }
  }

  const session = toStored(res.session)
  await saveSession(session)
  return { ok: true, session, role: 'observer' }
}

/* ==========================================================================
   ЦИКЛ
   ========================================================================== */

export interface SyncOutcome {
  status: SyncStatus
  pending: number
  lastSyncAt: string | null
  lastError: string | null
  /** Сколько операций уехало за этот проход. */
  pushed: number
  /** Сколько изменений пришло с сервера. */
  pulled: number
  /** Операции, которые сервер отверг навсегда (нет прав, плохие данные). */
  rejected: { opId: string; reason: string }[]
}

export interface SyncDeps {
  env: Record<string, string | undefined>
  session: StoredSession
  /** Очередь из SQLite. */
  loadQueue: () => Promise<OutboxOp[]>
  /** Убрать применённые операции. */
  dropOps: (opIds: string[]) => Promise<void>
  /** Увеличить счётчик попыток у застрявшей операции. */
  bump: (opId: string) => Promise<void>
  /** Применить изменения, пришедшие с сервера. */
  applyRemote: (changes: Awaited<ReturnType<ReturnType<typeof createSupabaseTransport>['pull']>>) => Promise<void>
  fetchImpl: FetchLike
  /** Метка последней успешной синхронизации (для `since`). */
  since: string | null
}

/**
 * Один проход синхронизации.
 *
 * Порядок важен: сначала отправляем СВОЁ, потом забираем чужое. Иначе можно
 * применить чужую цену, а затем перезаписать её своей устаревшей — хотя
 * на сервере уже лежит наша.
 */
export async function syncOnce(deps: SyncDeps): Promise<SyncOutcome> {
  const project = projectConfig(deps.env)
  if (!project) {
    return {
      status: 'offline',
      pending: 0,
      lastSyncAt: null,
      lastError: 'Синхронизация не настроена',
      pushed: 0,
      pulled: 0,
      rejected: [],
    }
  }

  const session = await ensureFreshToken(deps.env, deps.session, deps.fetchImpl)
  const config: SupabaseConfig = { ...project, accessToken: session.accessToken }
  const transport = createSupabaseTransport(config, deps.fetchImpl)

  const queue = await deps.loadQueue()
  const result = await flush(queue, transport)

  // Убираем из очереди только то, что сервер действительно принял.
  //
  // Раньше удалялось всё, чего нет в `result.queue`, — включая операции,
  // отвергнутые навсегда (401/403). Они исчезали молча, и правка терялась
  // без следа: агент видел «очередь 0», а на сервере ничего не появлялось.
  // Теперь удаляем ровно применённые и дубликаты.
  const accepted = new Set(
    result.dropped.filter((d) => d.reason === 'applied' || d.reason === 'duplicate').map((d) => d.opId)
  )
  const done = queue.filter((op) => accepted.has(op.opId)).map((op) => op.opId)
  if (done.length) await deps.dropOps(done)

  // Отвергнутые навсегда — отдельный список для показа агенту.
  const rejected = result.dropped.filter((d) => !accepted.has(d.opId))

  const bumped = result.queue.filter((op) => {
    const before = queue.find((q) => q.opId === op.opId)
    return before && op.attempts > before.attempts
  })
  for (const op of bumped) await deps.bump(op.opId)

  // Забираем чужие изменения.
  let pulled = 0
  try {
    const changes = await transport.pull(deps.since)
    if (changes.length) {
      await deps.applyRemote(changes)
      pulled = changes.length
    }
  } catch (e) {
    // Не смогли забрать — это не повод считать отправку неудачной.
    return {
      status: 'error',
      pending: result.queue.length,
      lastSyncAt: null,
      lastError: e instanceof Error ? e.message : 'не удалось забрать изменения',
      pushed: done.length,
      pulled: 0,
      rejected,
    }
  }

  return {
    status: result.state.status,
    pending: result.queue.length,
    lastSyncAt: result.state.lastSyncAt,
    // Отвергнутая операция — важнее прочих ошибок: агент должен узнать,
    // что его правка не дошла, а не гадать, почему на сервере пусто.
    lastError: rejected.length
      ? `сервер отклонил ${rejected.length}: ${rejected[0].reason}`
      : result.state.lastError,
    pushed: done.length,
    pulled,
    rejected,
  }
}

/**
 * Запускает фоновую синхронизацию.
 *
 * Триггеры:
 *  - при старте;
 *  - при возврате приложения на передний план;
 *  - по таймеру с экспоненциальной паузой при ошибках.
 *
 * Возвращает ручку управления: `syncNow` — отправить прямо сейчас (её зовут
 * после правки), `stop` — выключить движок при выходе из аккаунта.
 */
export interface SyncHandle {
  /** Внеочередная синхронизация: после правки или по кнопке. */
  syncNow: () => Promise<void>
  /** Остановить движок и снять подписку на AppState. */
  stop: () => void
}

export function startSync(
  deps: SyncDeps,
  onOutcome: (outcome: SyncOutcome) => void,
  intervalMs = 60_000
): SyncHandle {
  // Сам цикл — в syncLoop.ts (без React Native, поэтому проверяется тестами).
  const loop = createSyncLoop(
    async () => {
      try {
        const outcome = await syncOnce(deps)
        onOutcome(outcome)
        return { ok: outcome.status !== 'error' && outcome.status !== 'offline' }
      } catch (e) {
        onOutcome({
          status: 'error',
          pending: 0,
          lastSyncAt: null,
          lastError: e instanceof Error ? e.message : 'сбой синхронизации',
          pushed: 0,
          pulled: 0,
          rejected: [],
        })
        return { ok: false }
      }
    },
    { intervalMs, backoff: backoffMs }
  )

  // Возврат приложения на передний план — повод отправить очередь сразу.
  const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
    if (state === 'active') void loop.runNow()
  })

  return {
    syncNow: loop.runNow,
    stop: () => {
      loop.stop()
      sub.remove()
    },
  }
}

/** Сколько операций ждёт отправки. */
export const pendingCount = (queue: readonly OutboxOp[]): number => queue.length

/** Есть ли что отправлять. */
export const hasPending = (queue: readonly OutboxOp[]): boolean => nextBatch(queue).length > 0

/** Подпись статуса для интерфейса (лор). */
export const statusLabel = describeStatus

export type { SyncStatus }
