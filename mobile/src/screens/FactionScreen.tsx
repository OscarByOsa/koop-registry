/**
 * Склад фракции: поиск, таблица, суммы, доля реликвий, экспорт.
 *
 * Правка количеств — степпером прямо в строке (в режиме редактирования и при
 * наличии прав). Свайп по строке убирает позицию со склада.
 */

import { useMemo, useState } from 'react'
import { FlatList, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Banner, Btn, Empty, Panel, ScreenHeader, SearchBox, Stat, Stepper, SwipeRow, Txt } from '../components/ui.tsx'
import { EditToggle } from '../components/EditToggle.tsx'
import { ItemIcon } from '../components/ItemIcon.tsx'
import { indexById, stockValue, relicShare, stockPositions } from '../core/calc.ts'
import { fmt, percent, priceText } from '../core/format.ts'
import { stockDoc } from '../services/export.ts'
import { useExport } from '../hooks/useExport.ts'
import { canEditStock } from '../core/permissions.ts'
import { removeStockLine, setStock } from '../core/registry.ts'
import { currentActor } from '../store/useStore.ts'
import { CATS } from '../db/seed.ts'
import { EMPTY } from '../lore/index.ts'
import { haptic } from '../services/native.ts'

export function FactionScreen() {
  const theme = useTheme()
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const t = useT()
  const registry = useStore((s) => s.registry)
  const settings = useStore((s) => s.settings)
  const apply = useStore((s) => s.apply)
  const setBanner = useStore((s) => s.setBanner)
  const banner = useStore((s) => s.banner)
  const { run, busy } = useExport()

  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState<string | null>(null)

  const index = useMemo(() => indexById(registry.resources), [registry.resources])
  const canEdit = canEditStock(currentActor(), 'faction')
  const editable = settings.editMode && canEdit

  const rows = useMemo(() => {
    const ids = Object.keys(registry.faction).filter((id) => (registry.faction[id] ?? 0) > 0)
    const names = ids.map((id) => ({ id, name: index.get(id)?.name ?? id }))
    const q = query.trim().toLowerCase()
    const filtered = q ? names.filter((n) => n.name.toLowerCase().includes(q) || n.id.includes(q)) : names
    return filtered
      .map((n) => ({ ...n, qty: registry.faction[n.id], res: index.get(n.id) }))
      .sort((a, b) => {
        const ca = CATS[a.res?.cat as keyof typeof CATS] ?? '—'
        const cb = CATS[b.res?.cat as keyof typeof CATS] ?? '—'
        return ca !== cb ? ca.localeCompare(cb, 'ru') : a.name.localeCompare(b.name, 'ru')
      })
  }, [registry.faction, index, query])

  const total = useMemo(() => stockValue(index, registry.faction), [index, registry.faction])
  const relics = useMemo(() => relicShare(index, registry.faction), [index, registry.faction])
  const doc = useMemo(() => stockDoc(index, 'Склад фракции', registry.faction), [index, registry.faction])

  const changeQty = async (id: string, qty: number) => {
    setSaving(id)
    try {
      await apply(setStock(registry, currentActor(), 'faction', id, qty))
      haptic.tap()
    } catch (e) {
      haptic.warn()
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось изменить', tone: 'warn' })
    } finally {
      setSaving(null)
    }
  }

  const remove = async (id: string) => {
    try {
      await apply(removeStockLine(registry, currentActor(), 'faction', id))
      haptic.commit()
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось убрать', tone: 'warn' })
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader
        title="Склад фракции"
        subtitle={`${stockPositions(registry.faction)} позиций · ${fmt(total)} гаек`}
        right={
          <View style={{ flexDirection: 'row', gap: theme.spacing(2), alignItems: 'center' }}>
            <EditToggle />
            {editable ? (
              <Btn
                title="+"
                size="s"
                tone="accent"
                onPress={() => nav.navigate('PickResource', { owner: 'faction' })}
                accessibilityHint="Добавить ресурс на склад"
              />
            ) : null}
          </View>
        }
      />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <SearchBox value={query} onChange={setQuery} placeholder="Поиск по складу Кооперата…" />

      <View style={{ flexDirection: 'row', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        <Stat label={t('stats.total')} value={fmt(total)} hint="гаек" />
        <Stat label={t('stats.positions')} value={fmt(stockPositions(registry.faction))} />
        <Stat
          label={t('stats.relicShare')}
          value={percent(relics.value, relics.total)}
          hint={fmt(relics.value)}
          tone={relics.value > 0 ? theme.colors.relic : undefined}
        />
      </View>

      <View style={{ flexDirection: 'row', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        <Btn title="PDF" size="s" tone="danger" busy={busy === 'pdf'} onPress={() => run('pdf', doc, 'stocks')} />
        <Btn title="PNG" size="s" busy={busy === 'png'} onPress={() => run('png', doc, 'stocks')} />
        <Btn title="Excel" size="s" tone="good" busy={busy === 'xlsx'} onPress={() => run('xlsx', doc, 'stocks')} />
      </View>

      {rows.length === 0 ? (
        <Empty text={query ? t('empty.search') : EMPTY.stock} icon="faction" />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(8) }}
          renderItem={({ item }) => {
            const row = (
              <Panel style={{ marginBottom: theme.spacing(2) }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                  <ItemIcon id={item.id} name={item.name} size={40} />
                  <View style={{ flex: 1 }}>
                    <Txt size="m" bold numberOfLines={1}>
                      {item.name}
                    </Txt>
                    <Txt size="xs" mute>
                      {CATS[item.res?.cat as keyof typeof CATS] ?? '—'} · {priceText(item.res ?? null)} / шт
                    </Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt size="l" bold mono color={theme.colors.accent}>
                      {fmt((item.res?.price ?? 0) * item.qty)}
                    </Txt>
                    <Txt size="xs" mute>
                      {item.qty} шт
                    </Txt>
                  </View>
                </View>

                {editable ? (
                  <View style={{ marginTop: theme.spacing(2) }}>
                    <Stepper
                      value={item.qty}
                      onChange={(n) => void changeQty(item.id, n)}
                      disabled={saving === item.id}
                      unit="шт"
                    />
                  </View>
                ) : null}
              </Panel>
            )
            return editable ? (
              <SwipeRow onDelete={() => void remove(item.id)} deleteLabel="Убрать">{row}</SwipeRow>
            ) : (
              row
            )
          }}
        />
      )}
    </View>
  )
}
