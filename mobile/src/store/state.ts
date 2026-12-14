/**
 * Стор приложения: реестр, аудит, очередь, настройки.
 *
 * Разделение обязанностей:
 *  - `reducer` — чистые переходы (тестируются без React);
 *  - `useStore` — тонкая обёртка Zustand, которая зовёт reducer и БД;
 *  - БД (`src/db/client.ts`) пишет снимок + аудит + outbox одной транзакцией.
 *
 * Так UI не знает про SQLite, а бизнес-логика не знает про React.
 */

import type {
  AuditEntry,
  Actor,
  OutboxOp,
  Registry,
  Role,
  SyncStatus,
} from '../model.ts'
import { seed } from '../db/site.ts'
import type { Mutation } from '../core/registry.ts'
import type { Lang } from '../i18n/index.ts'
import type { AccentName, ThemeMode } from '../theme/index.ts'

/** Настройки, которые переживают перезапуск. */
export interface Settings {
  role: Role
  lang: Lang
  theme: ThemeMode
  accent: AccentName
  fontScale: number
  /** Режим редактирования — как на сайте, но под права роли. */
  editMode: boolean
  agentId?: string
}

export interface AppState {
  registry: Registry
  audit: AuditEntry[]
  outbox: OutboxOp[]
  settings: Settings
  syncStatus: SyncStatus
  lastSyncAt: string | null
  lastError: string | null
  /** Сообщение статус-баннера. */
  banner: { text: string; tone: 'info' | 'success' | 'warn' | 'error' } | null
  /** Загружено ли состояние из БД. */
  hydrated: boolean
}

/** Действия стора. */
export type Action =
  | { type: 'hydrate'; state: Partial<AppState> }
  | { type: 'apply'; mutation: Mutation }
  | { type: 'setSettings'; patch: Partial<Settings> }
  | { type: 'setBanner'; banner: AppState['banner'] }
  | { type: 'setSync'; status: SyncStatus; lastSyncAt?: string | null; lastError?: string | null; pending?: number }
  | { type: 'setOutbox'; outbox: OutboxOp[] }
  | { type: 'replaceRegistry'; registry: Registry }

export const defaultSettings: Settings = {
  role: 'observer',
  lang: 'ru',
  theme: 'dark',
  accent: 'gayka',
  fontScale: 1,
  editMode: false,
}

export const initialState: AppState = {
  registry: seed,
  audit: [],
  outbox: [],
  settings: defaultSettings,
  syncStatus: 'offline',
  lastSyncAt: null,
  lastError: null,
  banner: null,
  hydrated: false,
}

/** Сколько записей аудита держим в памяти (в БД — все). */
export const AUDIT_MEMORY_LIMIT = 500

/** Чистый редьюсер. Не мутирует вход. */
export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'hydrate':
      return { ...state, ...action.state, hydrated: true }

    case 'apply': {
      const m = action.mutation
      const audit = [m.audit, ...state.audit].slice(0, AUDIT_MEMORY_LIMIT)
      return {
        ...state,
        registry: m.registry,
        audit,
        outbox: [...state.outbox, m.outbox],
        // Любая правка делает очередь непустой — индикатор это покажет.
        syncStatus: state.syncStatus === 'online' ? 'online' : state.syncStatus,
      }
    }

    case 'setSettings':
      return { ...state, settings: { ...state.settings, ...action.patch } }

    case 'setBanner':
      return { ...state, banner: action.banner }

    case 'setSync':
      return {
        ...state,
        syncStatus: action.status,
        lastSyncAt: action.lastSyncAt !== undefined ? action.lastSyncAt : state.lastSyncAt,
        lastError: action.lastError !== undefined ? action.lastError : state.lastError,
      }

    case 'setOutbox':
      return { ...state, outbox: action.outbox }

    case 'replaceRegistry':
      return { ...state, registry: action.registry }

    default:
      return state
  }
}

/** Актор из настроек: то, что уходит в аудит. */
export function actorOf(settings: Settings, deviceId = 'local-device'): Actor {
  return {
    id: deviceId,
    role: settings.role,
    ...(settings.agentId ? { agentId: settings.agentId } : {}),
  }
}

/** Сколько операций ещё не ушло. */
export const pendingCount = (state: AppState): number => state.outbox.length

/**
 * Видимость вкладки для роли. «Наблюдатель» видит всё, но только на чтение;
 * «Агент» не видит реликвии и чужой аудит.
 */
export function visibleTabs(role: Role): string[] {
  const all = ['catalog', 'auto', 'craft', 'armor', 'faction', 'agents']
  if (role === 'agent') return all.filter((t) => t !== 'agents')
  return all
}

/** Может ли роль открыть экран. */
export function canOpenScreen(role: Role, screen: string): boolean {
  switch (screen) {
    case 'shadow':
      return role === 'chief' || role === 'keeper'
    case 'relics':
      return role === 'chief' || role === 'keeper'
    case 'audit':
      return role !== 'observer'
    case 'settings':
      return role !== 'observer'
    default:
      return true
  }
}

/** Отфильтрованный аудит: по агенту, типу и дате. */
export function filterAudit(
  entries: readonly AuditEntry[],
  filter: { actorId?: string; kind?: string; from?: string; to?: string; risk?: string }
): AuditEntry[] {
  return entries.filter((e) => {
    if (filter.actorId && e.actorId !== filter.actorId) return false
    if (filter.kind && e.kind !== filter.kind) return false
    if (filter.risk && e.risk !== filter.risk) return false
    if (filter.from && e.at < filter.from) return false
    if (filter.to && e.at > filter.to) return false
    return true
  })
}

/** Теневой журнал: только серые и реликтовые операции. */
export function shadowEntries(entries: readonly AuditEntry[]): AuditEntry[] {
  return entries.filter((e) => e.risk !== 'normal')
}
