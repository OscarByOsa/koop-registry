/**
 * Броня тир-5: три сета, стоимость ресурсов, наличие на складе фракции.
 *
 * Цена сета в прайсе уже включает 15% надбавку за сборку — её не добавляем,
 * только показываем, чтобы агент понимал, за что платит.
 */

import { useMemo } from 'react'
import { ScrollView, View } from 'react-native'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { Banner, Btn, Panel, ScreenHeader, Txt } from '../components/ui.tsx'
import { Icon } from '../components/Icon.tsx'
import { armorFor } from '../db/site.ts'
import { gaykaText, fmt } from '../core/format.ts'
import { armorDoc } from '../services/export.ts'
import { useExport } from '../hooks/useExport.ts'

export function ArmorScreen() {
  const theme = useTheme()
  const registry = useStore((s) => s.registry)
  const banner = useStore((s) => s.banner)
  const setBanner = useStore((s) => s.setBanner)
  const { run, busy } = useExport()

  const sets = useMemo(() => armorFor(registry), [registry])
  const doc = useMemo(() => armorDoc(registry), [registry])

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader title="Броня тир-5" subtitle="В цену сета включена 15% надбавка за сборку фракции" />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing(2),
          paddingHorizontal: theme.spacing(4),
          paddingBottom: theme.spacing(2),
        }}
      >
        <Btn title="PDF" size="s" tone="danger" busy={busy === 'pdf'} onPress={() => run('pdf', doc, 'armor')} />
        <Btn title="PNG" size="s" busy={busy === 'png'} onPress={() => run('png', doc, 'armor')} />
        <Btn title="Excel" size="s" tone="good" busy={busy === 'xlsx'} onPress={() => run('xlsx', doc, 'armor')} />
      </View>

      <ScrollView contentContainerStyle={{ padding: theme.spacing(4), gap: theme.spacing(3) }}>
        {sets.map((set) => {
          const resCost = set.lines.reduce((s, l) => s + l.price * l.need, 0)
          const ready = set.lines.every((l) => (registry.faction[l.id] ?? 0) >= l.need)
          return (
            <Panel key={set.id} style={{ borderLeftWidth: 4, borderLeftColor: set.accent }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing(2) }}>
                <Txt size="l" bold style={{ flex: 1 }}>
                  {set.name}
                </Txt>
                <Txt size="l" bold mono color={set.accent}>
                  {fmt(set.price)}
                </Txt>
              </View>
              <Txt size="xs" mute style={{ marginBottom: theme.spacing(2) }}>
                {set.lines.length} позиций · ресурсы по прайсу: {gaykaText(resCost)}
              </Txt>

              {set.lines.map((line) => {
                const have = registry.faction[line.id] ?? 0
                const enough = have >= line.need
                return (
                  <View
                    key={line.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: theme.spacing(2),
                      paddingVertical: theme.spacing(1),
                      borderTopWidth: 1,
                      borderTopColor: theme.colors.borderSoft,
                    }}
                  >
                    <Txt size="s" style={{ flex: 1 }} numberOfLines={1}>
                      {line.name}
                    </Txt>
                    <Txt size="s" mono color={enough ? theme.colors.good : theme.colors.warn}>
                      ×{fmt(line.need)}
                    </Txt>
                    <Txt size="s" mono dim style={{ width: 70, textAlign: 'right' }}>
                      {fmt(line.price * line.need)}
                    </Txt>
                  </View>
                )
              })}

              <View style={{ marginTop: theme.spacing(2) }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                  <Icon
                    name={ready ? 'success' : 'warning'}
                    size={16}
                    color={ready ? theme.colors.good : theme.colors.warn}
                  />
                  <Txt size="s" bold color={ready ? theme.colors.good : theme.colors.textDim} style={{ flex: 1 }}>
                    {ready ? 'Все ресурсы на складе фракции' : 'Не хватает ресурсов — см. список дефицита'}
                  </Txt>
                </View>
              </View>
            </Panel>
          )
        })}
      </ScrollView>
    </View>
  )
}
