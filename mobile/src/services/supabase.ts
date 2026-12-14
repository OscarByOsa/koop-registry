/**
 * Supabase: авторизация и транспорт синхронизации.
 *
 * ## Почему Supabase, а не Firebase
 *
 * Сценарий: агент в глубине Пустошей, связь рвётся на часы, два агента правят
 * один склад.
 *
 *  1. **Права — это SQL, а не правила клиента.** Роли Кооперата выражаются
 *     RLS-политикой в Postgres. В Firebase нет внешних ключей и многострочных
 *     транзакций, а склад — именно многострочная транзакция.
 *  2. **Идемпотентность через `UNIQUE(op_id)`.** Повтор после обрыва на
 *     середине ответа не удваивает приход.
 *  3. **Дельты остатков атомарны.** `qty = qty + delta` одним UPDATE.
 *  4. **Realtime как «будильник», не источник правды.** Событие говорит
 *     «перечитай», приложение забирает изменения запросом. Пропущенное
 *     событие не теряет данные.
 *
 * ## Запись только через RPC
 *
 * Прямой INSERT в `registry_ops` запрещён политикой: иначе клиент мог бы
 * подделать `actor_id` и роль. Операции идут через `apply_op`, которая берёт
 * автора из `auth.uid()` и роль из `profiles`.
 *
 * ## Секреты
 *
 * URL и anon key — публичные (они и так в бандле). Токен пользователя —
 * только в SecureStore, никогда в AsyncStorage и никогда в git.
 */

import type { OutboxOp } from '../model.ts'
import type { PulledChange, PushOutcome, SyncTransport } from './sync.ts'

/** Минимальный интерфейс fetch, чтобы модуль не зависел от RN. */
export type FetchLike = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
) => Promise<{ ok: boolean; status: number; text(): Promise<string>; json(): Promise<unknown> }>

export interface SupabaseConfig {
  url: string
  anonKey: string
  /** JWT текущего пользователя (из SecureStore). */
  accessToken: string
}

/** Заголовки: `apikey` — anon key проекта, `Authorization` — токен пользователя. */
export function headers(config: SupabaseConfig): Record<string, string> {
  return {
    apikey: config.anonKey,
    Authorization: `Bearer ${config.accessToken}`,
    'Content-Type': 'application/json',
  }
}

/** Конфиг из окружения. Пустые значения — «синхронизация не настроена». */
export function configFromEnv(
  env: Record<string, string | undefined>,
  accessToken: string
): SupabaseConfig | null {
  const url = env.EXPO_PUBLIC_SUPABASE_URL ?? ''
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''
  if (!url || !anonKey || !accessToken) return null
  return { url: url.replace(/\/$/, ''), anonKey, accessToken }
}

/* ==========================================================================
   АВТОРИЗАЦИЯ
   ========================================================================== */

/** Ответ GoTrue на успешный вход. */
export interface AuthSession {
  accessToken: string
  refreshToken: string
  /** Unix-время истечения access token, секунды. */
  expiresAt: number
  userId: string
  email: string
}

interface GoTrueResponse {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  user?: { id?: string; email?: string }
  error?: string
  error_description?: string
  msg?: string
}

/** Разбирает ответ GoTrue в сессию. null — если вход не удался. */
export function parseAuthResponse(status: number, body: string, now: number = Date.now()): AuthSession | null {
  if (status < 200 || status >= 300) return null
  let data: GoTrueResponse
  try {
    data = JSON.parse(body) as GoTrueResponse
  } catch {
    return null
  }
  const access = data.access_token
  const refresh = data.refresh_token
  const userId = data.user?.id
  if (!access || !refresh || !userId) return null
  return {
    accessToken: access,
    refreshToken: refresh,
    expiresAt: now + (data.expires_in ?? 3600) * 1000,
    userId,
    email: data.user?.email ?? '',
  }
}

/** Текст ошибки авторизации для показа агенту. */
export function authError(status: number, body: string): string {
  try {
    const data = JSON.parse(body) as GoTrueResponse
    const msg = data.error_description ?? data.msg ?? data.error
    if (msg) return msg
  } catch {
    /* не JSON — покажем общий текст */
  }
  if (status === 400) return 'неверный email или пароль'
  if (status === 429) return 'слишком много попыток, подождите'
  return `сервер ответил ${status}`
}

/** Вход по email и паролю. */
export async function signIn(
  url: string,
  anonKey: string,
  email: string,
  password: string,
  fetchImpl: FetchLike
): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  const res = await fetchImpl(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const text = await res.text()
  const session = parseAuthResponse(res.status, text)
  if (!session) return { ok: false, error: authError(res.status, text) }
  return { ok: true, session }
}

/** Регистрация по email и паролю. */
export async function signUp(
  url: string,
  anonKey: string,
  email: string,
  password: string,
  fetchImpl: FetchLike
): Promise<{ ok: true; session: AuthSession | null; needsConfirm: boolean } | { ok: false; error: string }> {
  const res = await fetchImpl(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const text = await res.text()
  if (res.status < 200 || res.status >= 300) {
    return { ok: false, error: authError(res.status, text) }
  }
  const session = parseAuthResponse(res.status, text)
  // Если подтверждение email включено, сессии нет — пользователь должен
  // перейти по ссылке из письма.
  return { ok: true, session, needsConfirm: session === null }
}

/** Обновляет истёкший токен по refresh token. */
export async function refreshSession(
  url: string,
  anonKey: string,
  refreshToken: string,
  fetchImpl: FetchLike
): Promise<AuthSession | null> {
  const res = await fetchImpl(`${url}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  })
  const text = await res.text()
  return parseAuthResponse(res.status, text)
}

/** Профиль пользователя на сервере. */
export interface RemoteProfile {
  id: string
  role: 'chief' | 'officer' | 'agent' | 'observer' | 'keeper'
  agentId: string | null
  displayName: string | null
}

/**
 * Читает профиль ТЕКУЩЕГО пользователя (роль выдаёт сервер, не клиент).
 *
 * Обязательно фильтруем по `id=eq.<userId>`. Политика `read_profile`
 * разрешает читать ВСЕ профили Кооперата, поэтому запрос без фильтра
 * возвращает первую попавшуюся строку — и Глава получал чужую роль
 * «Наблюдатель». Это была причина, по которой синхронизация «не работала».
 */
export async function fetchProfile(
  config: SupabaseConfig,
  userId: string,
  fetchImpl: FetchLike
): Promise<RemoteProfile | null> {
  if (!userId) return null
  const query = `select=id,role,agent_id,display_name&id=eq.${encodeURIComponent(userId)}&limit=1`
  const res = await fetchImpl(`${config.url}/rest/v1/profiles?${query}`, {
    headers: headers(config),
  })
  if (!res.ok) return null
  const rows = (await res.json()) as {
    id: string
    role: RemoteProfile['role']
    agent_id: string | null
    display_name: string | null
  }[]
  const row = rows[0]
  if (!row) return null
  return { id: row.id, role: row.role, agentId: row.agent_id, displayName: row.display_name }
}

/* ==========================================================================
   ТРАНСПОРТ
   ========================================================================== */

/** Строка журнала операций на сервере. */
interface RemoteOp {
  op_id: string
  at: string
  kind: string
  target_id: string
  payload: Record<string, unknown>
}

/**
 * Разбирает ответ `apply_op`.
 *
 * `applied` и `duplicate` — операция на сервере есть, её можно убрать из
 * очереди. `forbidden` — прав нет, повторять бессмысленно (роль не та).
 */
export function interpretRpc(opId: string, status: number, body: string): PushOutcome {
  // 401 — истёк токен. Это ВРЕМЕННО, а не «нет прав»: сессию можно обновить.
  // Помечать операцию fatal здесь нельзя — она будет удалена из очереди и
  // потеряна навсегда. Повторяем после обновления токена.
  if (status === 401) {
    return { status: 'retry', opId, reason: 'сессия истекла, нужен повторный вход' }
  }
  // 403 — ключ не тот или доступ закрыт на уровне проекта. Повтор не поможет.
  if (status === 403) {
    return { status: 'rejected', opId, reason: 'нет доступа к проекту', fatal: true }
  }
  if (status < 200 || status >= 300) {
    return { status: 'retry', opId, reason: `сервер ответил ${status}` }
  }

  // PostgREST возвращает скаляр как JSON: "applied" (с кавычками) или applied.
  const result = body.trim().replace(/^"|"$/g, '')
  if (result === 'applied') return { status: 'applied', opId }
  if (result === 'duplicate') return { status: 'duplicate', opId }
  if (result === 'forbidden') {
    return { status: 'rejected', opId, reason: 'роль не позволяет эту операцию', fatal: true }
  }
  // Незнакомый ответ — не рискуем терять операцию.
  return { status: 'retry', opId, reason: `неожиданный ответ: ${result.slice(0, 80)}` }
}

/**
 * Транспорт поверх Supabase REST.
 *
 * Отправляем по одной операции: так отказ одной не отменяет остальные, а
 * `duplicate` виден точечно.
 */
export function createSupabaseTransport(config: SupabaseConfig, fetchImpl: FetchLike): SyncTransport {
  return {
    async push(ops) {
      const outcomes: PushOutcome[] = []
      for (const op of ops) {
        try {
          const res = await fetchImpl(`${config.url}/rest/v1/rpc/apply_op`, {
            method: 'POST',
            headers: headers(config),
            body: JSON.stringify({
              p_op_id: op.opId,
              p_at: op.at,
              p_kind: op.kind,
              p_target: op.target,
              p_target_id: op.targetId,
              p_payload: op.payload,
              p_risk: riskOf(op),
            }),
          })
          const text = await res.text()
          outcomes.push(interpretRpc(op.opId, res.status, text))
        } catch (e) {
          outcomes.push({ status: 'retry', opId: op.opId, reason: e instanceof Error ? e.message : 'сеть' })
        }
      }
      return outcomes
    },

    async pull(since) {
      const query = since
        ? `select=op_id,at,kind,target_id,payload&at=gt.${encodeURIComponent(since)}&order=at.asc&limit=500`
        : `select=op_id,at,kind,target_id,payload&order=at.desc&limit=500`
      const res = await fetchImpl(`${config.url}/rest/v1/registry_ops?${query}`, {
        headers: headers(config),
      })
      if (!res.ok) throw new Error(`не удалось забрать изменения: ${res.status}`)
      const rows = (await res.json()) as RemoteOp[]
      return rows.map(
        (r): PulledChange => ({
          opId: r.op_id,
          at: r.at,
          kind: r.kind as PulledChange['kind'],
          targetId: r.target_id,
          payload: r.payload,
        })
      )
    },
  }
}

/**
 * Риск операции для серверной проверки прав.
 * Реликвии и «серый» товар требуют другой роли, поэтому риск едет вместе
 * с операцией — иначе сервер не отличит обычную сделку от реликтовой.
 */
export function riskOf(op: OutboxOp): 'normal' | 'gray' | 'relic' {
  // Сначала явное поле операции, затем payload (для совместимости с
  // очередями, записанными до появления поля risk).
  if (op.risk === 'relic' || op.risk === 'gray' || op.risk === 'normal') return op.risk
  const risk = op.payload.risk
  if (risk === 'relic' || risk === 'gray' || risk === 'normal') return risk
  return 'normal'
}

/** Публичный URL проекта и anon key из `app.json` (extra) или окружения. */
export function projectConfig(env: Record<string, string | undefined>): { url: string; anonKey: string } | null {
  const url = env.EXPO_PUBLIC_SUPABASE_URL ?? ''
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''
  if (!url || !anonKey) return null
  return { url: url.replace(/\/$/, ''), anonKey }
}

/** Настроена ли синхронизация (без попытки входа). */
export const isConfigured = (env: Record<string, string | undefined>): boolean => projectConfig(env) !== null
