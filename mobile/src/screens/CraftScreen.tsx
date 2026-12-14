/**
 * Рецепты: сетка крафтов 3×3, «Пусто» — незанятая ячейка.
 *
 * Предметы берутся из прайса (ittems:<id>), внешние (badcars/minecraft) идут
 * без иконки склада — их нельзя посчитать в остатках, и это явно показано.
 */

import { useMemo } from 'react'
import { ScrollView, View } from 'react-native'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { Panel, ScreenHeader, Txt } from '../components/ui.tsx'
import { ItemIcon } from '../components/ItemIcon.tsx'
import { craftsFor } from '../db/site.ts'
import { recipeFeasible } from '../core/calc.ts'
import type { CraftRecipe } from '../model.ts'

export function CraftScreen() {
  const theme = useTheme()
  const registry = useStore((s) => s.registry)
  const crafts = useMemo(() => craftsFor(registry), [registry])

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader
        title="Рецепты"
        subtitle="Предметы в сетке — из прайса; «Пусто» — ячейка не используется"
      />
      <ScrollView contentContainerStyle={{ padding: theme.spacing(4), gap: theme.spacing(3) }}>
        {crafts.map((craft) => (
          <CraftCard key={craft.id} craft={craft} faction={registry.faction} />
        ))}
      </ScrollView>
    </View>
  )
}

function CraftCard({ craft, faction }: { craft: CraftRecipe; faction: Record<string, number> }) {
  const theme = useTheme()
  const { feasible, missing } = recipeFeasible(faction, craft.need)

  return (
    <Panel>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing(2) }}>
        <Txt size="l" bold style={{ flex: 1 }}>
          {craft.name}
        </Txt>
        {craft.output > 1 ? (
          <Txt size="s" mute>
            ×{craft.output}
          </Txt>
        ) : null}
      </View>

      {/* Сетка 3×3 */}
      <View style={{ marginVertical: theme.spacing(3), gap: 4 }}>
        {craft.grid.map((row, ri) => (
          <View key={ri} style={{ flexDirection: 'row', gap: 4 }}>
            {row.map((cell, ci) => (
              <View
                key={ci}
                style={{
                  flex: 1,
                  aspectRatio: 1,
                  maxWidth: 78,
                  borderRadius: theme.radius.s,
                  borderWidth: 1,
                  borderColor: cell ? theme.colors.border : theme.colors.borderSoft,
                  backgroundColor: cell ? theme.colors.panelAlt : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 4,
                  gap: 2,
                }}
              >
                {cell ? (
                  <ItemIcon id={resourceIdOf(cell)} name={nameFor(cell, craft)} size={36} radius={0.18} />
                ) : null}
                <Txt
                  size="xs"
                  mute={!cell}
                  numberOfLines={1}
                  style={{ textAlign: 'center', fontSize: 8.5, lineHeight: 10 }}
                >
                  {cell ? nameFor(cell, craft) : 'Пусто'}
                </Txt>
              </View>
            ))}
          </View>
        ))}
      </View>

      {/* Легенда + потребность */}
      <View style={{ gap: 2 }}>
        {craft.legend.map((l) => (
          <View key={l.key} style={{ flexDirection: 'row', gap: theme.spacing(2) }}>
            <Txt size="xs" bold mono color={theme.colors.accent} style={{ width: 16 }}>
              {l.key}
            </Txt>
            <ItemIcon id={resourceIdOf(l.itemId)} name={l.name} size={22} radius={0.2} />
            <Txt size="xs" dim style={{ flex: 1 }} numberOfLines={1}>
              {l.name}
            </Txt>
            <Txt size="xs" mute mono>
              {l.itemId}
            </Txt>
          </View>
        ))}
      </View>

      <View
        style={{
          marginTop: theme.spacing(2),
          paddingTop: theme.spacing(2),
          borderTopWidth: 1,
          borderTopColor: theme.colors.borderSoft,
        }}
      >
        {Object.keys(craft.need).length === 0 ? (
          <Txt size="xs" mute>
            Все компоненты вне прайса — склад их не учитывает
          </Txt>
        ) : feasible ? (
          <Txt size="s" color={theme.colors.good} bold>
            ✓ Можно собрать со склада фракции
          </Txt>
        ) : (
          <Txt size="xs" color={theme.colors.warn}>
            Не хватает: {missing.map((m) => `${nameOf(craft, m.id)} ×${m.qty}`).join(', ')}
          </Txt>
        )}
      </View>
    </Panel>
  )
}

/**
 * id ресурса для иконки.
 *
 * В сетке крафта предметы хранятся как `ittems:<id>` (позиция прайса) или
 * `minecraft:...` / `badcars:...` (внешние, иконок в наших ресурсах нет).
 * Для внешних ItemIcon покажет заглушку с первой буквой.
 */
function resourceIdOf(itemId: string): string {
  return itemId.startsWith('ittems:') ? itemId.slice(7) : itemId
}

/**
 * Название предмета для ячейки сетки.
 *
 * Показываем настоящее название из легенды рецепта (не сырой id).
 * В две строки по 9px помещается ~20 символов. Длинные названия сокращаем
 * по СЛОВАМ, а не по символам: «Металлический шлак» → «Шлак метал.»
 * (обрыв посреди слова «Металл|ический» выглядел как ошибка).
 */
function nameFor(itemId: string, craft: CraftRecipe): string {
  const legend = craft.legend.find((l) => l.itemId === itemId)
  if (!legend) {
    const id = itemId.startsWith('ittems:') ? itemId.slice(7) : itemId
    return id.replace(/[_:]/g, ' ').slice(0, 20)
  }

  const name = legend.name
  if (name.length <= 18) return name

  const words = name.split(/\s+/)
  // Короткое название предмета — последнее слово («шлак», «гильзы»).
  const core = words[words.length - 1]
  const head = words[0]

  // «Металлический шлак» → «Шлак метал.»
  if (core.length <= 7 && head.length > 6) {
    return `${core} ${head.slice(0, 6)}.`
  }
  if (core.length <= 18) return core
  return `${core.slice(0, 15)}.`
}

function nameOf(craft: CraftRecipe, id: string): string {
  return craft.legend.find((l) => l.itemId === `ittems:${id}`)?.name ?? id
}
