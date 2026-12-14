/**
 * Дефицит: агрегация нехватки по фракции и всем агентам.
 *
 * Показывает, чего не хватает под комплект авто, и сколько это стоит докупить.
 * Сортировка — по деньгам под риском, а не по количеству: нехватка двух
 * бронеплит важнее сотни гаек.
 */

import { useMemo } from 'react'
import { FlatList, View } from 'react-native'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Banner, Btn, Empty, Panel, ScreenHeader, Stat, Txt } from '../components/ui.tsx'
import { indexById, deficit } from '../core/calc.ts'
import { autoFor } from '../db/site.ts'
import { fmt } from '../core/format.ts'
import { deficitDoc } from '../services/export.ts'
import { useExport } from '../hooks/useExport.ts'
import { EMPTY } from '../lore/index.ts'

export function DeficitScreen() {
  const theme = useTheme()
  const t = useT()
  const registry = useStore((s) => s.registry)
  const banner = useStore((s) => s.banner)
  const setBanner = useStore((s) => s.setBanner)
  const { run, busy } = useExport()

  const index = useMemo(() => indexById(registry.resources), [registry.resources])
  const stocks = useMemo(() => [registry.faction, ...registry.agents.map((a) => a.stock)], [registry])
  const need = useMemo(() => autoFor(registry).need, [registry])
  const rows = useMemo(() => deficit(index, stocks, need), [index, stocks, need])
  const doc = useMemo(() => deficitDoc(registry), [registry])

  const totalCost = rows.reduce((s, r) => s + r.missing * r.price, 0)

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader title={t('screen.deficit')} subtitle="Агрегация нехватки по фракции и агентам" />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <View style={{ flexDirection: 'row', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        <Stat label="Позиций" value={fmt(rows.length)} />
        <Stat label="Докупить" value={fmt(totalCost)} hint="гаек" tone={rows.length ? theme.colors.warn : undefined} />
      </View>

      <View style={{ flexDirection: 'row', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        <Btn title="PDF" size="s" tone="danger" busy={busy === 'pdf'} onPress={() => run('pdf', doc, 'deficit')} />
        <Btn title="Excel" size="s" tone="good" busy={busy === 'xlsx'} onPress={() => run('xlsx', doc, 'deficit')} />
      </View>

      {rows.length === 0 ? (
        <Empty text={EMPTY.deficit} icon="success" />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(8) }}
          renderItem={({ item }) => (
            <Panel style={{ marginBottom: theme.spacing(2) }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                <View style={{ flex: 1 }}>
                  <Txt size="m" bold numberOfLines={1}>
                    {item.name}
                  </Txt>
                  <Txt size="xs" mute>
                    нужно {item.need} · есть {item.have}
                  </Txt>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Txt size="l" bold mono color={theme.colors.warn}>
                    −{item.missing}
                  </Txt>
                  <Txt size="xs" mute>
                    {fmt(item.missing * item.price)} гаек
                  </Txt>
                </View>
              </View>
            </Panel>
          )}
        />
      )}
    </View>
  )
}
