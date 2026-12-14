/**
 * Провайдер темы: тёмная/светлая, акцент, масштаб шрифта.
 *
 * Тема читается из стора (настройки переживают перезапуск) и доступна любому
 * компоненту через `useTheme()`. Никаких глобальных переменных: тема меняется
 * на лету, без перезапуска приложения.
 */

import React, { createContext, useContext, useMemo } from 'react'
import { makeTheme, scaleFont, type AccentName, type Theme, type ThemeMode } from './index.ts'
import { useStore } from '../store/useStore.ts'

const ThemeContext = createContext<Theme>(makeTheme('dark'))

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const mode = useStore((s) => s.settings.theme)
  const accent = useStore((s) => s.settings.accent)
  const fontScale = useStore((s) => s.settings.fontScale)

  const theme = useMemo(() => {
    const base = makeTheme(mode as ThemeMode, accent as AccentName)
    return fontScale > 1 ? scaleFont(base, fontScale) : base
  }, [mode, accent, fontScale])

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
}

/** Текущая тема. */
export function useTheme(): Theme {
  return useContext(ThemeContext)
}
