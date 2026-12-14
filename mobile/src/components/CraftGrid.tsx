/**
 * Верстак: сетка 3×3 → стрелка → результат.
 *
 * Повторяет интерфейс крафта из Minecraft: слева сетка слотов, справа
 * стрелка и слот результата. Это не украшение: агент, знакомый с игрой,
 * читает рецепт с одного взгляда, без легенды символов.
 *
 * Ключевые детали внешнего вида:
 *  - слоты светлее фона и с внутренней тенью, как в игровом инвентаре;
 *  - пустой слот не подписан «Пусто» — он просто пустой;
 *  - сетка не тянется по ширине: фиксированный размер ячейки, чтобы
 *    пропорции верстака сохранялись на любом экране;
 *  - стрелка рисуется из блоков, а не шрифтом: символ «→» в системном
 *    шрифте выглядит тонко и не по-игровому.
 */

import { View } from 'react-native'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { ItemIcon } from './ItemIcon.tsx'
import { Txt } from './ui.tsx'

/** Размер одного слота верстака. */
const SLOT = 52
/** Зазор между слотами. */
const GAP = 4

export interface CraftGridProps {
  /** 3 строки по 3 id предмета или null. */
  grid: (string | null)[][]
  /** Название предмета по id — для подсказки и заглушки иконки. */
  nameOf: (itemId: string) => string
  /** id для иконки. */
  iconIdOf: (itemId: string) => string
  /** Результат крафта. */
  result: { name: string; iconId: string | null; count?: number }
}

/** Один слот инвентаря. */
function Slot({ itemId, name, iconId }: { itemId: string | null; name: string; iconId: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: SLOT,
        height: SLOT,
        borderRadius: 4,
        backgroundColor: itemId ? theme.colors.panelAlt : theme.colors.panel,
        borderWidth: 2,
        // Светлая грань сверху-слева и тёмная снизу-справа — объём слота.
        borderTopColor: itemId ? theme.colors.border : theme.colors.borderSoft,
        borderLeftColor: itemId ? theme.colors.border : theme.colors.borderSoft,
        borderRightColor: theme.colors.bg,
        borderBottomColor: theme.colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {itemId ? <ItemIcon id={iconId} name={name} size={SLOT - 14} radius={0.1} /> : null}
    </View>
  )
}

/** Стрелка «верстак → результат», собранная из прямоугольников. */
function CraftArrow() {
  const theme = useTheme()
  const color = theme.colors.textMute
  return (
    <View style={{ width: 34, height: 20, justifyContent: 'center', alignItems: 'center' }}>
      {/* Древко */}
      <View style={{ position: 'absolute', width: 26, height: 4, backgroundColor: color, left: 0 }} />
      {/* Наконечник: два бруска под углом */}
      <View
        style={{
          position: 'absolute',
          width: 12,
          height: 4,
          backgroundColor: color,
          right: 0,
          top: 4,
          transform: [{ rotate: '45deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          width: 12,
          height: 4,
          backgroundColor: color,
          right: 0,
          bottom: 4,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  )
}

export function CraftGrid({ grid, nameOf, iconIdOf, result }: CraftGridProps) {
  const theme = useTheme()

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing(3),
        paddingVertical: theme.spacing(2),
        flexWrap: 'wrap',
      }}
    >
      {/* Сетка 3×3 */}
      <View style={{ gap: GAP }}>
        {grid.map((row, ri) => (
          <View key={ri} style={{ flexDirection: 'row', gap: GAP }}>
            {row.map((cell, ci) => (
              <Slot
                key={ci}
                itemId={cell}
                name={cell ? nameOf(cell) : ''}
                iconId={cell ? iconIdOf(cell) : ''}
              />
            ))}
          </View>
        ))}
      </View>

      <CraftArrow />

      {/* Результат */}
      <View style={{ alignItems: 'center', gap: 4 }}>
        <View
          style={{
            width: SLOT + 8,
            height: SLOT + 8,
            borderRadius: 4,
            backgroundColor: theme.colors.panelAlt,
            borderWidth: 2,
            borderTopColor: theme.colors.accent,
            borderLeftColor: theme.colors.accent,
            borderRightColor: theme.colors.bg,
            borderBottomColor: theme.colors.bg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {result.iconId ? (
            <ItemIcon id={result.iconId} name={result.name} size={SLOT - 8} radius={0.1} />
          ) : (
            <Txt size="xs" mute numberOfLines={2} style={{ textAlign: 'center', padding: 2 }}>
              {result.name}
            </Txt>
          )}
        </View>
        <Txt size="xs" mute numberOfLines={1} style={{ maxWidth: SLOT + 8, textAlign: 'center' }}>
          {result.name}
          {result.count && result.count > 1 ? ` ×${result.count}` : ''}
        </Txt>
      </View>
    </View>
  )
}
