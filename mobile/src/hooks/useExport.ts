/**
 * Хук экспорта: собирает документ, отдаёт файл и показывает статус.
 *
 * Одна точка для всех экранов: кнопки PDF/PNG/Excel ведут себя одинаково,
 * ошибки не «глотаются», а показываются в баннере.
 */

import { useCallback, useState } from 'react'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useStore } from '../store/useStore.ts'
import type { ExportDoc } from '../services/export.ts'
import { exportAndShare, exportRegistryJson, shareFile, mimeFor } from '../services/export/index.ts'
import { hasContent } from '../services/export.ts'
import { haptic } from '../services/native.ts'
import type { RefObject } from 'react'
import type { View } from 'react-native'

/** Загрузчик печати Кооперата в PNG data-URI. */
export type SealLoader = () => Promise<string | null>

/**
 * Заглушка печати.
 *
 * Настоящая растеризация SVG → PNG требует `react-native-view-shot` на
 * смонтированном `<Svg>`; вынесено в отдельный загрузчик, чтобы экраны не
 * зависели от деталей. Возвращает null — документ печатается без штампа,
 * что не ломает выгрузку.
 */
export const sealLoader: SealLoader = async () => null

export function useExport() {
  const setBanner = useStore((s) => s.setBanner)
  const theme = useTheme()
  const [busy, setBusy] = useState<string | null>(null)

  const run = useCallback(
    async (
      format: 'pdf' | 'png' | 'xlsx',
      doc: ExportDoc,
      kind: string,
      viewRef?: RefObject<View | null>
    ) => {
      if (!hasContent(doc)) {
        haptic.warn()
        setBanner({ text: 'Нечего экспортировать: документ пуст', tone: 'warn' })
        return
      }
      setBusy(format)
      try {
        await exportAndShare(format, doc, kind, { sealLoader, ...(viewRef ? { viewRef } : {}) })
        haptic.success()
        setBanner({ text: `${format.toUpperCase()} готов`, tone: 'success' })
      } catch (e) {
        haptic.error()
        setBanner({
          text: `Не удалось выгрузить ${format.toUpperCase()}: ${e instanceof Error ? e.message : 'ошибка'}`,
          tone: 'error',
        })
      } finally {
        setBusy(null)
      }
    },
    [setBanner]
  )

  /** Экспорт JSON-копии реестра. */
  const exportJson = useCallback(async () => {
    const registry = useStore.getState().registry
    setBusy('json')
    try {
      const uri = await exportRegistryJson(registry)
      await shareFile(uri, mimeFor('json'), 'Резервная копия реестра')
      haptic.success()
      setBanner({ text: 'Резервная копия JSON готова', tone: 'success' })
    } catch (e) {
      haptic.error()
      setBanner({
        text: `Ошибка выгрузки JSON: ${e instanceof Error ? e.message : 'ошибка'}`,
        tone: 'error',
      })
    } finally {
      setBusy(null)
    }
  }, [setBanner])

  return { run, exportJson, busy, theme }
}
