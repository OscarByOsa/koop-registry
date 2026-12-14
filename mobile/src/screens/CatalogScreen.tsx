/**
 * Каталог: поиск, фильтры, чипы редкости и «Реликвии», карточки, экспорт.
 *
 * Задача экрана — быстро найти позицию и увидеть цену. Поэтому:
 *  - фильтры прокручиваются вбок одной полосой, а не занимают пол-экрана;
 *  - сортировка и экспорт спрятаны в компактную строку;
 *  - список занимает всё оставшееся место, у каждой строки иконка предмета.
 *
 * Производительность: FlashList + мемоизированные строки.
 */

import { useCallback, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { Glass } from '../components/Glass.tsx'
import { FlashList } from '@shopify/flash-list'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Banner, Btn, Chip, Empty, ScreenHeader, SearchBox, Txt } from '../components/ui.tsx'
import { ItemIcon } from '../components/ItemIcon.tsx'
import { EditToggle } from '../components/EditToggle.tsx'
import { DesignIcon } from '../components/DesignIcon.tsx'
import { filterResources, emptyFilter, type CatalogFilter, type SortMode } from '../core/search.ts'
import { priceText } from '../core/format.ts'
import { tierColor } from '../theme/index.ts'
import { CATS, TIERS } from '../db/seed.ts'
import { catalogDoc } from '../services/export.ts'
import { useExport } from '../hooks/useExport.ts'
import { EMPTY } from '../lore/index.ts'
import type { Resource } from '../model.ts'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'

type Nav = NativeStackNavigationProp<RootStackParamList>

const SORTS: { key: SortMode; label: string }[] = [
  { key: 'list', label: 'Прайс' },
  { key: 'name', label: 'Название' },
  { key: 'priceAsc', label: 'Цена выше' },
  { key: 'priceDesc', label: 'Цена ниже' },
  { key: 'risk', label: 'Риск' },
]

export function CatalogScreen() {
  const theme = useTheme()
  const t = useT()
  const nav = useNavigation<Nav>()
  const resources = useStore((s) => s.registry.resources)
  const banner = useStore((s) => s.banner)
  const setBanner = useStore((s) => s.setBanner)
  const { run, busy } = useExport()

  const [filter, setFilter] = useState<CatalogFilter>(emptyFilter)
  const [refreshing, setRefreshing] = useState(false)

  const catLabel = useCallback((cat: string) => CATS[cat as keyof typeof CATS] ?? '—', [])
  const list = useMemo(() => filterResources(resources, filter, catLabel), [resources, filter, catLabel])

  const toggleTier = (id: string) =>
    setFilter((f) => ({
      ...f,
      tiers: f.tiers.includes(id) ? f.tiers.filter((x) => x !== id) : [...f.tiers, id],
    }))

  const doc = useMemo(() => catalogDoc(list), [list])

  const renderItem = useCallback(
    ({ item }: { item: Resource }) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${priceText(item)} гайка`}
        onPress={() => nav.navigate('ResourceCard', { id: item.id })}
        style={{
          marginHorizontal: theme.spacing(4),
          marginBottom: theme.spacing(2),
          borderRadius: theme.radius.s,
          overflow: 'hidden',
          opacity: 1,
        }}
      >
        {/* Строка — стекло: размытие фона + градиент от тёмного к цвету
            редкости, ровно как в макете (rgba(0,0,0,0.48) → цвет 0.48). */}
        <Glass
          radius={theme.radius.s}
          tint="transparent"
          style={{
            padding: theme.spacing(3),
            minHeight: theme.touch.comfy + 8,
          }}
        >
          <LinearGradient
            colors={['rgba(0,0,0,0.48)', `${tierColor(item.tier)}7a`]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ ...StyleSheet.absoluteFillObject }}
            pointerEvents="none"
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(3) }}>
            <ItemIcon id={item.id} name={item.name} size={46} />

            <View style={{ flex: 1, gap: 3 }}>
              {/* В макете имя предмета — одна строка среднего кегля; «l» на
                  длинных названиях («Деформированная пуля») обрезался. */}
              <Txt size="m" bold numberOfLines={1}>
                {item.name}
              </Txt>
              {/* Подпись редкости окрашена в её цвет — как в макете. */}
              <Txt size="xs" color={tierColor(item.tier)} numberOfLines={1}>
                {TIERS.find((t) => t.id === item.tier)?.name ?? catLabel(item.cat)}
                {item.out ? ' · вне прайса' : ''}
              </Txt>
            </View>

            {/* Цена в макете — число и иконка гайки, без подписи единицы. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
              <Txt size="l" bold mono color={theme.colors.text}>
                {priceText(item)}
              </Txt>
              <DesignIcon name="nut" size={22} color={theme.colors.text} />
            </View>
          </View>
        </Glass>
      </Pressable>
    ),
    [nav, theme, catLabel]
  )

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <ScreenHeader
        title="Каталог"
        subtitle={`${list.length} из ${resources.length} · реликвии отдельным учётом`}
        right={
          <View style={{ flexDirection: 'row', gap: theme.spacing(2), alignItems: 'center' }}>
            <EditToggle />
            <Btn
              title=""
              size="s"
              tone="ghost"
              designIcon="settings"
              onPress={() => nav.navigate('Settings')}
              accessibilityHint="Настройки, аудит, реликвии"
            />
          </View>
        }
      />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <SearchBox
        value={filter.query}
        onChange={(q) => setFilter((f) => ({ ...f, query: q }))}
        placeholder={t('field.search')}
      />

      {/* Редкость: одна прокручиваемая полоса вместо трёх рядов чипов */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: theme.spacing(4), gap: theme.spacing(2) }}
        style={{ flexGrow: 0, marginBottom: theme.spacing(2) }}
      >
        <Chip
          label="Реликвии"
          active={filter.relicsOnly}
          color={theme.colors.relic}
          onPress={() => setFilter((f) => ({ ...f, relicsOnly: !f.relicsOnly }))}
        />
        {TIERS.map((tier) => (
          <Chip
            key={tier.id}
            label={tier.name}
            color={tierColor(tier.id)}
            active={filter.tiers.includes(tier.id)}
            onPress={() => toggleTier(tier.id)}
          />
        ))}
      </ScrollView>

      {/* Сортировка + экспорт: компактная строка */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: theme.spacing(4), gap: theme.spacing(2) }}
        style={{ flexGrow: 0, marginBottom: theme.spacing(2) }}
      >
        {SORTS.map((s) => (
          <Chip
            key={s.key}
            label={s.label}
            active={filter.sort === s.key}
            onPress={() => setFilter((f) => ({ ...f, sort: s.key }))}
          />
        ))}
        <View style={{ width: 1, backgroundColor: theme.colors.border, marginVertical: 6 }} />
        <Btn title="PDF" size="s" tone="danger" busy={busy === 'pdf'} onPress={() => run('pdf', doc, 'catalog')} />
        <Btn title="PNG" size="s" busy={busy === 'png'} onPress={() => run('png', doc, 'catalog')} />
        <Btn title="XLS" size="s" tone="good" busy={busy === 'xlsx'} onPress={() => run('xlsx', doc, 'catalog')} />
      </ScrollView>

      {list.length === 0 ? (
        <Empty text={filter.query ? t('empty.search') : EMPTY.catalog} />
      ) : (
        <View style={{ flex: 1 }}>
          <FlashList
            data={list}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: theme.spacing(6) }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true)
                  // Данные локальные: «обновление» — это перечитывание реестра.
                  setTimeout(() => setRefreshing(false), 250)
                }}
                tintColor={theme.colors.accent}
              />
            }
          />
        </View>
      )}
    </View>
  )
}
