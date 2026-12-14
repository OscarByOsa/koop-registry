/**
 * Стекло — основной приём нового макета.
 *
 * В Figma панели, кнопки, чипы и строки каталога заданы одинаково:
 * полупрозрачная заливка плюс `backdrop-filter: blur(100px)`. Это и есть
 * «стекло»: сквозь элемент видно размытый фон, а собственный слой лишь
 * слегка подкрашивает его.
 *
 * В React Native размытие фона даёт `expo-blur` (BlurView). Важные детали:
 *
 *  - `experimentalBlurMethod="dimezisBlurView"` — на Android без этого
 *    размытия нет вовсе, элемент просто станет полупрозрачным;
 *  - радиус и обрезка должны быть на ВНЕШНЕМ контейнере: BlurView сам
 *    не обрезает содержимое по скруглению;
 *  - заливка кладётся поверх размытия отдельным слоем — так проще
 *    менять её прозрачность, не пересоздавая BlurView.
 */

import { BlurView } from 'expo-blur'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { useTheme } from '../theme/ThemeProvider.tsx'

export interface GlassProps {
  children?: React.ReactNode
  style?: StyleProp<ViewStyle>
  /** Радиус скругления. */
  radius?: number
  /** Цвет заливки поверх размытия. По умолчанию — сине-серая из макета. */
  tint?: string
  /** Интенсивность размытия, 1..100. */
  intensity?: number
  /** Обводка (как у полей ввода в макете). */
  stroke?: string
  strokeWidth?: number
  /**
   * Настоящее размытие фона (BlurView). По умолчанию ВЫКЛЮЧЕНО.
   *
   * Причина: на Android каждый BlurView перерисовывает то, что за ним.
   * В списке каталога таких строк десятки — устройство начинает тормозить.
   * Там, где фон и так ровный градиент, размытие не видно, поэтому
   * включаем его только на крупных одиночных поверхностях.
   */
  blur?: boolean
}

/** Цвет стекла из макета: rgba(61,84,110,0.09). */
export const GLASS_TINT = 'rgba(61,84,110,0.14)'
/** Тёмное стекло чипов и строк: rgba(0,0,0,0.48). */
export const GLASS_DARK = 'rgba(0,0,0,0.48)'

export function Glass({
  children,
  style,
  radius = 15,
  tint = GLASS_TINT,
  intensity = 40,
  stroke,
  strokeWidth = 1,
  blur = false,
}: GlassProps) {
  const theme = useTheme()
  return (
    <View
      style={[
        { borderRadius: radius, overflow: 'hidden' },
        stroke ? { borderWidth: strokeWidth, borderColor: stroke } : null,
        style,
      ]}
    >
      {blur ? (
        <BlurView
          // На Android размытие включается только этим свойством.
          experimentalBlurMethod="dimezisBlurView"
          intensity={intensity}
          tint={theme.mode === 'dark' ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
      {children}
    </View>
  )
}
