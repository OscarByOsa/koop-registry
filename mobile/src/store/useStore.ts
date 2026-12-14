/**
 * Zustand-обёртка над чистым редьюсером.
 *
 * Здесь только связка: редьюсер (`state.ts`) решает, БД (`db/client.ts`)
 * сохраняет, этот файл их соединяет и держит React-подписки.
 */

import { create } from 'zustand'
import type { Mutation } from '../core/registry.ts'
import type { AuditEntry, OutboxOp, Registry, SyncStatus } from '../model.ts'
import { seed } from '../db/site.ts'
import {
  reducer,
  initialState,
  actorOf,
  type AppState,
  type Settings,
} from './state.ts'
import {
  applyMutation,
  loadAudit,
  loadOutbox,
  loadRegistry,
  loadSettings,
  openDatabase,
  saveSettings,
} from '../db/client.ts'
import { authenticate, deviceId } from '../services/native.ts'

export interface StoreActions {
  /** Загружает состояние из SQLite (или эталонный прайс на чистой установке). */
  hydrate: () => Promise<void>
  /** Применяет мутацию и пишет её в БД одной транзакцией. */
  apply: (mutation: Mutation) => Promise<void>
  setSettings: (patch: Partial<Settings>) => Promise<void>
  setBanner: (banner: AppState['banner']) => void
  setSync: (status: SyncStatus, extra?: { lastSyncAt?: string | null; lastError?: string | null }) => void
  setOutbox: (outbox: OutboxOp[]) => void
  replaceRegistry: (registry: Registry) => Promise<void>
  /** Требует биометрии перед правками — «перчатки не мешают». */
  unlockWithBiometry: () => Promise<boolean>
  /** Идентификатор устройства для аудита. */
  ensureDevice: () => Promise<string>
}

export type Store = AppState & StoreActions

/** Открытая БД и id устройства кэшируются на процесс. */
let dbHandle: ReturnType<typeof openDatabase> | null = null
let cachedDeviceId = 'local-device'

function db() {
  if (!dbHandle) dbHandle = openDatabase()
  return dbHandle
}

export const useStore = create<Store>((set, get) => ({
  ...initialState,

  async hydrate() {
    const handle = db()
    cachedDeviceId = await deviceId()
    const registry = loadRegistry(handle)
    const audit = loadAudit(handle)
    const outbox = loadOutbox(handle)
    const saved = loadSettings(handle)

    const settings: Settings = {
      ...get().settings,
      ...(typeof saved.role === 'string' ? { role: saved.role as Settings['role'] } : {}),
      ...(typeof saved.lang === 'string' ? { lang: saved.lang as Settings['lang'] } : {}),
      ...(typeof saved.theme === 'string' ? { theme: saved.theme as Settings['theme'] } : {}),
      ...(typeof saved.accent === 'string' ? { accent: saved.accent as Settings['accent'] } : {}),
      ...(typeof saved.fontScale === 'number' ? { fontScale: saved.fontScale } : {}),
      ...(typeof saved.agentId === 'string' ? { agentId: saved.agentId } : {}),
    }

    set((s) =>
      reducer(s as unknown as AppState, {
        type: 'hydrate',
        state: { registry, audit, outbox, settings, syncStatus: 'offline' },
      }) as Store
    )
  },

  async apply(mutation) {
    // Пишем в БД ДО обновления React-состояния: если запись упадёт, UI не
    // покажет правку, которой нет на диске.
    applyMutation(db(), mutation)
    set((s) => reducer(s as unknown as AppState, { type: 'apply', mutation }) as Store)
  },

  async setSettings(patch) {
    set((s) => reducer(s as unknown as AppState, { type: 'setSettings', patch }) as Store)
    const settings = get().settings
    saveSettings(db(), {
      role: settings.role,
      lang: settings.lang,
      theme: settings.theme,
      accent: settings.accent,
      fontScale: settings.fontScale,
      agentId: settings.agentId ?? null,
    })
  },

  setBanner(banner) {
    set((s) => reducer(s as unknown as AppState, { type: 'setBanner', banner }) as Store)
  },

  setSync(status, extra) {
    set((s) =>
      reducer(s as unknown as AppState, {
        type: 'setSync',
        status,
        lastSyncAt: extra?.lastSyncAt,
        lastError: extra?.lastError,
      }) as Store
    )
  },

  setOutbox(outbox) {
    set((s) => reducer(s as unknown as AppState, { type: 'setOutbox', outbox }) as Store)
  },

  async replaceRegistry(registry) {
    set((s) => reducer(s as unknown as AppState, { type: 'replaceRegistry', registry }) as Store)
  },

  async unlockWithBiometry() {
    return authenticate('Правки реестра Кооперата')
  },

  async ensureDevice() {
    return cachedDeviceId
  },
}))

/** Актор текущей сессии — для аудита. */
export const currentActor = () => actorOf(useStore.getState().settings, cachedDeviceId)

/** Сброс кэша БД (выход из аккаунта, тесты). */
export function resetDbHandle(): void {
  dbHandle = null
}

/** Эталонный реестр — для экрана «первый запуск». */
export const initialRegistry = seed

export type { AuditEntry }
