/**
 * Реестр реликвий: отдельный учёт — происхождение «Эдем», поставщик, проверка.
 *
 * Доступен только Главе и Хранителю реликвий. Это не «ещё один фильтр»: у
 * реликвий другой учёт, другие риски и другой журнал.
 */

import { useMemo } from 'react'
import { FlatList, Pressable, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Banner, Btn, Empty, Panel, ScreenHeader, Stat, Txt } from '../components/ui.tsx'
import { totalQtyAcross } from '../core/calc.ts'
import { fmt, priceText } from '../core/format.ts'
import { relicsDoc } from '../services/export.ts'
import { useExport } from '../hooks/useExport.ts'
import { canSeeRelics } from '../core/permissions.ts'
import { currentActor } from '../store/useStore.ts'
import { EMPTY } from '../lore/index.ts'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'

type Nav = NativeStackNavigationProp<RootStackParamList>

export function RelicsScreen() {
  const theme = useTheme()
  const t = useT()
  const nav = useNavigation<Nav>()
  const registry = useStore((s) => s.registry)
  const banner = useStore((s) => s.banner)
  const setBanner = useStore((s) => s.setBanner)
  const { run, busy } = useExport()

  const allowed = canSeeRelics(currentActor())
  const stocks = useMemo(() => [registry.faction, ...registry.agents.map((a) => a.stock)], [registry])
  const relics = useMemo(() => registry.resources.filter((r) => r.risk === 'relic'), [registry.resources])
  const doc = useMemo(() => relicsDoc(registry), [registry])

  const totalValue = relics.reduce((s, r) => s + r.price * totalQtyAcross(stocks, r.id), 0)
  const verified = relics.filter((r) => r.verified).length

  if (!allowed) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing(4) }}>
        <Txt dim>Раздел доступен Хранителю реликвий и Главе Кооперата</Txt>
      </View>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader title={t('screen.relics')} subtitle="Происхождение «Эдем», поставщик, отметка проверки" />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <View style={{ flexDirection: 'row', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        <Stat label="Позиций" value={fmt(relics.length)} />
        <Stat label="Стоимость" value={fmt(totalValue)} hint="гаек на складах" tone={theme.colors.relic} />
        <Stat label="Проверено" value={`${verified}/${relics.length}`} />
      </View>

      <View style={{ flexDirection: 'row', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        <Btn title="PDF" size="s" tone="danger" busy={busy === 'pdf'} onPress={() => run('pdf', doc, 'relics')} />
        <Btn title="PNG" size="s" busy={busy === 'png'} onPress={() => run('png', doc, 'relics')} />
        <Btn title="Excel" size="s" tone="good" busy={busy === 'xlsx'} onPress={() => run('xlsx', doc, 'relics')} />
        <Btn title={t('screen.shadow')} size="s" tone="ghost" onPress={() => nav.navigate('Shadow')} />
      </View>

      {relics.length === 0 ? (
        <Empty text={EMPTY.relics} icon="sparkles" />
      ) : (
        <FlatList
          data={relics}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(8) }}
          renderItem={({ item }) => {
            const qty = totalQtyAcross(stocks, item.id)
            return (
              <Pressable onPress={() => nav.navigate('RelicCard', { id: item.id })}>
                <Panel style={{ marginBottom: theme.spacing(2), borderLeftWidth: 4, borderLeftColor: theme.colors.relic }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                    <View style={{ flex: 1 }}>
                      <Txt size="m" bold numberOfLines={1}>
                        {item.name}
                      </Txt>
                      <Txt size="xs" mute numberOfLines={1}>
                        {item.supplier || 'поставщик не указан'} · {priceText(item)} / шт
                      </Txt>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Txt size="l" bold mono color={theme.colors.relic}>
                        {qty}
                      </Txt>
                      <Txt size="xs" color={item.verified ? theme.colors.good : theme.colors.warn}>
                        {item.verified ? 'проверено' : 'не проверено'}
                      </Txt>
                    </View>
                  </View>
                </Panel>
              </Pressable>
            )
          }}
        />
      )}
    </View>
  )
}
