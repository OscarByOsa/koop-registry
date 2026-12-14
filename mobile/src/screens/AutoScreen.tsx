/**
 * Крафт авто: чек-лист по системам с отметками склада фракции.
 *
 * Логика ровно как на сайте: отмечается только то, что уже есть на складе
 * фракции. Количество по позиции правится степпером, сумма пересчитывается
 * без перерисовки всего списка.
 */

import { useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useStore, currentActor } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { Banner, Btn, Panel, ScreenHeader, Stat, Stepper, Txt } from '../components/ui.tsx'
import { Icon } from '../components/Icon.tsx'
import { autoFor } from '../db/site.ts'
import { autoTotals } from '../core/calc.ts'
import { gaykaText, fmt } from '../core/format.ts'
import { autoDoc } from '../services/export.ts'
import { useExport } from '../hooks/useExport.ts'
import { setAutoNeed } from '../core/registry.ts'

export function AutoScreen() {
  const theme = useTheme()
  const registry = useStore((s) => s.registry)
  const apply = useStore((s) => s.apply)
  const setBanner = useStore((s) => s.setBanner)
  const banner = useStore((s) => s.banner)
  const { run, busy } = useExport()
  const [saving, setSaving] = useState<string | null>(null)

  const recipe = useMemo(() => autoFor(registry), [registry])
  const totals = useMemo(() => autoTotals(recipe.groups), [recipe])
  const doc = useMemo(() => autoDoc(registry), [registry])

  const changeQty = async (id: string, qty: number) => {
    setSaving(id)
    try {
      await apply(setAutoNeed(registry, currentActor(), id, qty))
    } catch (e) {
      // Неверное количество — не сбой приложения, а подсказка агенту.
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось изменить', tone: 'warn' })
    } finally {
      setSaving(null)
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader title="Крафт авто" subtitle="Отмечается только то, что уже есть на складе фракции" />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing(2),
          paddingHorizontal: theme.spacing(4),
          paddingBottom: theme.spacing(2),
        }}
      >
        <Btn title="PDF" size="s" tone="danger" busy={busy === 'pdf'} onPress={() => run('pdf', doc, 'auto')} />
        <Btn title="PNG" size="s" busy={busy === 'png'} onPress={() => run('png', doc, 'auto')} />
        <Btn title="Excel" size="s" tone="good" busy={busy === 'xlsx'} onPress={() => run('xlsx', doc, 'auto')} />
      </View>

      <ScrollView contentContainerStyle={{ padding: theme.spacing(4), gap: theme.spacing(3) }}>
        <View style={{ flexDirection: 'row', gap: theme.spacing(2) }}>
          <Stat label="Комплект" value={gaykaText(totals.sum)} hint="по ценам прайса" />
          <Stat label="Позиций" value={fmt(totals.positions)} hint={`${recipe.groups.length} систем`} />
          <Stat
            label="Есть на складе"
            value={`${totals.covered}/${totals.positions}`}
            tone={totals.covered === totals.positions ? theme.colors.good : undefined}
          />
        </View>

        {recipe.groups.map((group) => (
          <Panel key={group.id}>
            <Txt size="l" bold>
              {group.title}
            </Txt>
            <Txt size="xs" mute style={{ marginBottom: theme.spacing(2) }}>
              {group.hint}
            </Txt>

            {group.lines.map((line) => {
              const covered = line.need > 0 && line.have >= line.need
              const deficit = Math.max(0, line.need - line.have)
              return (
                <View
                  key={line.id}
                  style={{
                    paddingVertical: theme.spacing(2),
                    borderTopWidth: 1,
                    borderTopColor: theme.colors.borderSoft,
                    gap: theme.spacing(2),
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                    <Txt size="m" style={{ flex: 1 }} numberOfLines={1}>
                      {line.name}
                    </Txt>
                    <Txt size="s" mono dim>
                      {fmt(line.price * line.need)}
                    </Txt>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Stepper
                      value={line.need}
                      onChange={(n) => void changeQty(line.id, n)}
                      disabled={saving === line.id}
                      unit="шт"
                    />
                    <View style={{ alignItems: 'flex-end' }}>
                      {covered ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(1) }}>
                          <Icon name="check" size={15} color={theme.colors.good} />
                          <Txt size="s" color={theme.colors.good} bold>
                            на складе
                          </Txt>
                        </View>
                      ) : deficit > 0 && line.have > 0 ? (
                        <Txt size="s" color={theme.colors.warn}>
                          не хватает {deficit}
                        </Txt>
                      ) : (
                        <Txt size="xs" mute>
                          на складе {line.have}
                        </Txt>
                      )}
                    </View>
                  </View>
                </View>
              )
            })}
          </Panel>
        ))}
      </ScrollView>
    </View>
  )
}
