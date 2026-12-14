/**
 * Точка входа приложения.
 *
 * Порядок важен: сначала гидрируем состояние из SQLite (иначе первый кадр
 * покажет пустой прайс и мигнёт), затем провайдеры, затем навигация.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, StatusBar, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider.tsx'
import { I18nProvider } from './src/i18n/I18nProvider.tsx'
import { RootNavigator } from './src/navigation/RootNavigator.tsx'
import { useStore } from './src/store/useStore.ts'
import { Txt } from './src/components/ui.tsx'
import {
  ensureNotificationPermission,
  setupAndroidChannels,
  isLocalMode,
  setLocalMode,
} from './src/services/native.ts'
import { startSync, loadSession, onSignOut } from './src/services/syncEngine.ts'
import { openDatabase, loadOutbox, clearOutbox, bumpAttempts, saveRegistry } from './src/db/client.ts'
import { applyChanges } from './src/services/merge.ts'
import { AuthScreen } from './src/screens/AuthScreen.tsx'
import { ScreenBg } from './src/components/ScreenBg.tsx'

/** Экран загрузки: реестр читается с диска. */
function Splash() {
  const theme = useTheme()
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing(4),
      }}
    >
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 16,
          backgroundColor: theme.colors.accent,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Txt size="xxl" bold color={theme.colors.onAccent}>
          К
        </Txt>
      </View>
      <Txt size="s" mute>
        Загружаем прайс Кооперата…
      </Txt>
      <ActivityIndicator color={theme.colors.accent} />
    </View>
  )
}

/** Внутренности: тема уже доступна. */
function Shell() {
  const theme = useTheme()
  const hydrate = useStore((s) => s.hydrate)
  const hydrated = useStore((s) => s.hydrated)
  const [failed, setFailed] = useState<string | null>(null)

  /**
   * Состояние входа.
   *   checking — читаем SecureStore, показываем заставку;
   *   required — сессии нет, нужен экран входа;
   *   ready    — можно показывать приложение.
   */
  const [auth, setAuth] = useState<'checking' | 'required' | 'ready'>('checking')
  const [session, setSession] = useState<Awaited<ReturnType<typeof loadSession>>>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const syncRef = useRef<{ syncNow: () => Promise<void>; stop: () => void } | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        await hydrate()
        // Уведомления — не критичный путь: отказ не должен блокировать вход.
        await setupAndroidChannels().catch(() => undefined)
        await ensureNotificationPermission().catch(() => false)
      } catch (e) {
        if (!cancelled) setFailed(e instanceof Error ? e.message : 'не удалось открыть реестр')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [hydrate])

  /**
   * Решаем при запуске: пускать сразу или спросить вход.
   *
   * Правило: сессии нет и локальный режим не выбран — показываем вход.
   * Если агент сознательно нажал «работать без аккаунта», не мешаем ему
   * при каждом холодном старте.
   */
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const saved = await loadSession().catch(() => null)
      const local = await isLocalMode().catch(() => false)
      if (cancelled) return
      setSession(saved)
      if (saved) setAuth('ready')
      else if (local) setAuth('ready')
      else setAuth('required')
    })()
    return () => {
      cancelled = true
    }
  }, [])

  /** Вход выполнен: включаем синхронизацию и открываем реестр. */
  const handleSignedIn = useCallback(async (role: string) => {
    await setLocalMode(false)
    const saved = await loadSession()
    setSession(saved)
    if (role) await useStore.getState().setSettings({ role: role as never })
    setAuth('ready')
  }, [])

  /**
   * Выход из аккаунта возвращает экран входа.
   *
   * Без этого агент оставался в реестре без сессии: правки копились в
   * очереди, а синхронизация молчала.
   */
  useEffect(() => {
    return onSignOut(() => {
      setSession(null)
      setNotice('Вы вышли из аккаунта. Войдите снова, чтобы правки уезжали в Кооперат')
      setAuth('required')
    })
  }, [])

  /** Локальный режим: реестр работает, синхронизации нет. */
  const handleSkip = useCallback(async () => {
    await setLocalMode(true)
    setAuth('ready')
  }, [])

  /**
   * Автосинхронизация.
   *
   * Запускается, как только есть сессия и реестр прочитан. Движок сам
   * отправляет очередь и забирает чужие изменения:
   *  - сразу при старте;
   *  - при возврате приложения на передний план;
   *  - каждые 60 секунд;
   *  - после каждой правки (см. подписку на store ниже).
   *
   * Ручная кнопка в настройках остаётся, но нужна только для «сейчас же».
   */
  useEffect(() => {
    if (!hydrated || auth !== 'ready' || !session) return

    const env = {
      EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
      EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    }
    const db = openDatabase()

    const stop = startSync(
      {
        env,
        session,
        loadQueue: async () => loadOutbox(db),
        // Убираем только то, что сервер реально принял.
        dropOps: async (opIds) => {
          clearOutbox(db, opIds)
          useStore.getState().setOutbox(loadOutbox(db))
        },
        bump: async (opId) => bumpAttempts(db, opId),
        // Чужие изменения вливаем в локальный реестр и сохраняем снимок.
        applyRemote: async (changes) => {
          const current = useStore.getState().registry
          const merged = applyChanges(current, changes)
          if (merged !== current) {
            saveRegistry(db, merged, new Date().toISOString())
            await useStore.getState().replaceRegistry(merged)
          }
        },
        fetchImpl: fetch,
        since: useStore.getState().lastSyncAt,
      },
      (outcome) => {
        const store = useStore.getState()
        store.setSync(outcome.status, {
          lastSyncAt: outcome.lastSyncAt,
          lastError: outcome.lastError,
        })
        store.setOutbox(loadOutbox(db))
      }
    )

    syncRef.current = stop
    return () => {
      stop.stop()
      syncRef.current = null
    }
  }, [hydrated, auth, session])

  /**
   * Синхронизация после правки.
   *
   * Ждём паузу 1.5 секунды: агент часто меняет количество несколько раз
   * подряд, и отправлять на каждое нажатие «+» — лишний трафик в поле.
   */
  useEffect(() => {
    if (auth !== 'ready' || !session) return
    let timer: ReturnType<typeof setTimeout> | null = null
    const unsubscribe = useStore.subscribe((state, prev) => {
      if (state.outbox.length === prev.outbox.length) return
      // Новая операция появилась — отправляем вскоре.
      if (state.outbox.length > prev.outbox.length) {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          // Толкаем движок вне очереди: агент только что сохранил правку.
          void syncRef.current?.syncNow()
        }, 1500)
      }
    })
    return () => {
      unsubscribe()
      if (timer) clearTimeout(timer)
    }
  }, [auth, session])

  if (failed) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing(6), justifyContent: 'center' }}>
        <Txt size="l" bold>
          Реестр не открылся
        </Txt>
        <Txt size="s" mute style={{ marginTop: theme.spacing(2) }}>
          {failed}
        </Txt>
      </View>
    )
  }

  if (!hydrated) return <Splash />

  // Экран входа: показываем, пока нет сессии и не выбран локальный режим.
  if (auth === 'checking') return <Splash />
  if (auth === 'required') {
    return (
      <>
        <StatusBar
          barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
          backgroundColor={theme.colors.bg}
        />
        <AuthScreen
          notice={notice}
          onSignedIn={(role) => void handleSignedIn(role)}
          onSkip={() => void handleSkip()}
        />
      </>
    )
  }

  return (
    <>
      <StatusBar
        barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.bg}
      />
      {/* Градиентный фон из макета — один слой под всем приложением.
          Экраны прозрачные, поэтому он виден сквозь них. */}
      <ScreenBg>
        <RootNavigator />
      </ScreenBg>
    </>
  )
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <I18nProvider>
            <Shell />
          </I18nProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
