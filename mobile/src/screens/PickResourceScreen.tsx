/**
 * Выбор ресурса для добавления на склад.
 *
 * Список с иконками и поиском: агент в поле ищет «как слышал», поэтому поиск
 * тот же, что в каталоге. Уже лежащие на складе позиции помечены — чтобы не
 * добавлять вслепую.
 */

import { useMemo, useState } from 'react'
import { FlatList, Pressable, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useStore, currentActor } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { Empty, ScreenHeader, SearchBox, Txt } from '../components/ui.tsx'
import { ItemIcon } from '../components/ItemIcon.tsx'
import { filterResources, emptyFilter } from '../core/search.ts'
import { priceText, fmt } from '../core/format.ts'
import { addStock } from '../core/registry.ts'
import { CATS } from '../db/seed.ts'
import { haptic } from '../services/native.ts'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'

type Nav = NativeStackNavigationProp<RootStackParamList>

export function PickResourceScreen() {
  const theme = useTheme()
  const nav = useNavigation<Nav>()
  const route = useRoute<RouteProp<RootStackParamList, 'PickResource'>>()
  const owner = route.params.owner

  const registry = useStore((s) => s.registry)
  const apply = useStore((s) => s.apply)
  const setBanner = useStore((s) => s.setBanner)

  const [query, setQuery] = useState('')

  const stock = owner === 'faction' ? registry.faction : (registry.agents.find((a) => a.id === owner)?.stock ?? {})
  const catLabel = (cat: string) => CATS[cat as keyof typeof CATS] ?? '—'

  const list = useMemo(
    () => filterResources(registry.resources, { ...emptyFilter, query, sort: 'name' }, catLabel),
    [registry.resources, query]
  )

  const add = async (id: string) => {
    try {
      await apply(addStock(registry, currentActor(), owner, id, 1))
      haptic.tap()
      setBanner({ text: 'Добавлено на склад', tone: 'success' })
      nav.goBack()
    } catch (e) {
      haptic.warn()
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось добавить', tone: 'warn' })
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader
        title="Добавить на склад"
        subtitle={owner === 'faction' ? 'Склад фракции' : 'Склад агента'}
      />

      <SearchBox value={query} onChange={setQuery} placeholder="Поиск ресурса…" />

      {list.length === 0 ? (
        <Empty text="Ничего не найдено" />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingBottom: theme.spacing(8) }}
          renderItem={({ item }) => {
            const have = stock[item.id] ?? 0
            return (
              <Pressable
                onPress={() => void add(item.id)}
                accessibilityRole="button"
                accessibilityLabel={`Добавить ${item.name}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing(3),
                  paddingHorizontal: theme.spacing(4),
                  paddingVertical: theme.spacing(2),
                  minHeight: theme.touch.comfy,
                  backgroundColor: pressed ? theme.colors.panelAlt : 'transparent',
                  borderBottomWidth: 1,
                  borderBottomColor: theme.colors.borderSoft,
                })}
              >
                <ItemIcon id={item.id} name={item.name} size={40} />
                <View style={{ flex: 1 }}>
                  <Txt size="m" bold numberOfLines={1}>
                    {item.name}
                  </Txt>
                  <Txt size="xs" mute>
                    {catLabel(item.cat)} · {priceText(item)} / {item.unit}
                    {have > 0 ? ` · на складе ${fmt(have)}` : ''}
                  </Txt>
                </View>
                <Txt size="l" bold color={theme.colors.accent}>
                  +
                </Txt>
              </Pressable>
            )
          }}
        />
      )}
    </View>
  )
}
