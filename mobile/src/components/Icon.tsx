/**
 * Иконки интерфейса.
 *
 * Используем `lucide-react-native` — набор с единым весом линии и скруглениями,
 * который читается как системный, а не как эмодзи. Эмодзи-глифы (🔒, ⋯, ⚙)
 * выглядят по-разному на каждом телефоне и ломают сетку: у них своя ширина и
 * вертикальное выравнивание.
 *
 * Сам реестр имён лежит в `theme/icons.ts` — там только данные, поэтому его
 * можно проверять тестами без React Native. Этот файл — тонкая обёртка:
 * подставляет цвет из темы и подбирает толщину линии под кегль.
 */

import { ICONS, ICON_NAMES, type IconName } from '../theme/icons.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'

export { ICON_NAMES }
export type { IconName }

export interface IconProps {
  /** Один из семантических имён из реестра. */
  name: IconName
  size?: number
  color?: string
  /** Толщина линии. По умолчанию подбирается под размер. */
  strokeWidth?: number
}

/**
 * Толщина линии под размер.
 *
 * Крупная иконка с толщиной 2 выглядит жирной, мелкая с толщиной 1.5 —
 * бледной. Зависимость подобрана так, чтобы оптический вес был ровным.
 */
const strokeFor = (size: number): number => (size >= 28 ? 1.75 : size <= 16 ? 2.25 : 2)

export function Icon({ name, size = 22, color, strokeWidth }: IconProps) {
  const theme = useTheme()
  const Component = ICONS[name]
  return (
    <Component
      size={size}
      color={color ?? theme.colors.text}
      strokeWidth={strokeWidth ?? strokeFor(size)}
      // Скругления на концах линии — как в системных иконках.
      absoluteStrokeWidth
    />
  )
}
