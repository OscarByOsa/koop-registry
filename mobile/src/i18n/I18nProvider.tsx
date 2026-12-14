/**
 * Провайдер локализации.
 *
 * Язык берётся из настроек; `useT()` возвращает функцию перевода, привязанную
 * к текущему языку. Смена языка — это изменение одного поля в сторе, а не
 * перезапуск.
 */

import React, { createContext, useContext, useMemo } from 'react'
import { makeT, type Lang, type T } from './index.ts'
import { useStore } from '../store/useStore.ts'

const I18nContext = createContext<T>(makeT('ru'))

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const lang = useStore((s) => s.settings.lang)
  const t = useMemo(() => makeT(lang as Lang), [lang])
  return <I18nContext.Provider value={t}>{children}</I18nContext.Provider>
}

/** Функция перевода текущего языка. */
export function useT(): T {
  return useContext(I18nContext)
}
