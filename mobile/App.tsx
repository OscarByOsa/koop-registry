/**
 * Точка входа приложения.
 *
 * Порядок важен: сначала гидрируем состояние из SQLite (иначе первый кадр
 * покажет пустой прайс и мигнёт), затем провайдеры, затем навигация.
 */

import { useEffect, useState } from 'react'
import { ActivityIndicator, StatusBar, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider.tsx'
import { I18nProvider } from './src/i18n/I18nProvider.tsx'
import { RootNavigator } from './src/navigation/RootNavigator.tsx'
import { useStore } from './src/store/useStore.ts'
import { Txt } from './src/components/ui.tsx'
import { ensureNotificationPermission, setupAndroidChannels } from './src/services/native.ts'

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

  return (
    <>
      <StatusBar
        barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.bg}
      />
      <RootNavigator />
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
