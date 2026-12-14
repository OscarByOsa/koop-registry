/**
 * Иконка из макета Figma.
 *
 * В макете иконки — это SVG-файлы (`vector-*.svg`), причём с зашитым
 * цветом #ACC1CE. Раньше приложение рисовало иконки из lucide — они
 * похожи, но НЕ те: у вкладок другой силуэт, а «Правка» была замком
 * другого начертания. Здесь используются настоящие SVG из макета.
 *
 * Рисуем через `SvgXml` из react-native-svg: строка SVG уже в реестре
 * `theme/designIcons.ts`, поэтому не нужен ни react-native-svg-transformer,
 * ни правка metro.config.
 *
 * Цвет подменяется в строке: в макете он статичный, а в приложении
 * иконка должна становиться акцентной у активной вкладки.
 */

import { SvgXml } from 'react-native-svg'
import { DESIGN_ICONS, DESIGN_ICON_COLOR, type DesignIconName } from '../theme/designIcons.ts'

export interface DesignIconProps {
  name: DesignIconName
  size?: number
  color?: string
}

/**
 * Подставляет цвет вместо макетного #ACC1CE.
 *
 * Цвет в SVG пишется один раз на группу/путь, поэтому простая замена
 * строки работает; если в макете появится другой оттенок, замена по
 * константе DESIGN_ICON_COLOR покрывает и его.
 */
function recolor(svg: string, color: string): string {
  return svg.split(DESIGN_ICON_COLOR).join(color)
}

export function DesignIcon({ name, size = 22, color = '#ACC1CE' }: DesignIconProps) {
  return (
    <SvgXml
      xml={recolor(DESIGN_ICONS[name], color)}
      width={size}
      height={size}
    />
  )
}
