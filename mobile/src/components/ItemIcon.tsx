/**
 * Иконка предмета.
 *
 * Иконки взяты из ресурсов сайта (`assets/ittems/textures/item/<id>.png`) —
 * на сайте имя файла совпадает с id ресурса, поэтому карта генерируется
 * скриптом `sync-item-icons.mjs`, а не пишется руками.
 *
 * Если иконки нет (ресурс добавлен вручную), показываем заглушку с первой
 * буквой названия: пустая дырка в списке выглядит как баг.
 */

import { Image, View, type ImageSourcePropType } from 'react-native'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { itemIcon } from '../theme/itemIcons.ts'
import { Txt } from './ui.tsx'

export interface ItemIconProps {
  /** id ресурса. */
  id: string
  /** Название — для заглушки. */
  name?: string
  size?: number
  /** Скругление в долях от размера. */
  radius?: number
}

export function ItemIcon({ id, name, size = 44, radius = 0.22 }: ItemIconProps) {
  const theme = useTheme()
  const source: ImageSourcePropType | null = itemIcon(id)
  const r = Math.round(size * radius)

  if (!source) {
    // Заглушка: первая буква названия на приглушённом фоне.
    const letter = (name ?? id).trim().charAt(0).toUpperCase()
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: r,
          backgroundColor: theme.colors.panelAlt,
          borderWidth: 1,
          borderColor: theme.colors.borderSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Txt size={size >= 40 ? 'l' : 's'} mute bold>
          {letter}
        </Txt>
      </View>
    )
  }

  return (
    <Image
      source={source}
      style={{
        width: size,
        height: size,
        borderRadius: r,
        backgroundColor: theme.colors.panelAlt,
      }}
      resizeMode="contain"
      // Иконки декоративны: название уже озвучено рядом текстом.
      accessible={false}
    />
  )
}
