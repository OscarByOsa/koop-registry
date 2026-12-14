/**
 * Теневой журнал: серые и реликтовые сделки. Только Глава и Хранитель.
 *
 * Это не «скрытая вкладка», а отдельный раздел с собственной подписью: лор
 * требует, чтобы рискованные операции были видны, но не всем.
 */

import { useMemo } from 'react'
import { FlatList, View } from 'react-native'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Banner, Empty, Panel, ScreenHeader, Stat, Txt } from '../components/ui.tsx'
import { humanDateTime } from '../core/format.ts'
import { shadowEntries } from '../store/state.ts'
import { can } from '../core/permissions.ts'
import { currentActor } from '../store/useStore.ts'
import { AUDIT_LORE } from '../lore/index.ts'

export function ShadowScreen() {
  const theme = useTheme()
  const t = useT()
  const audit = useStore((s) => s.audit)
  const banner = useStore((s) => s.banner)
  const setBanner = useStore((s) => s.setBanner)

  const allowed = can(currentActor().role, 'shadow.read')
  const entries = useMemo(() => shadowEntries(audit), [audit])

  const gray = entries.filter((e) => e.risk === 'gray').length
  const relic = entries.filter((e) => e.risk === 'relic').length

  if (!allowed) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing(4) }}>
        <Txt dim>Теневой журнал доступен Хранителю реликвий и Главе Кооперата</Txt>
      </View>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader title={t('screen.shadow')} subtitle="Серые сделки и движение реликвий" />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <View style={{ flexDirection: 'row', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        <Stat label="Серые" value={String(gray)} />
        <Stat label="Реликвии" value={String(relic)} tone={theme.colors.relic} />
      </View>

      {entries.length === 0 ? (
        <Empty text="Теневой журнал пуст" icon="lock" />
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(e) => e.id}
          contentContainerStyle={{ paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(8) }}
          renderItem={({ item }) => (
            <Panel
              style={{
                marginBottom: theme.spacing(2),
                borderLeftWidth: 4,
                borderLeftColor: item.risk === 'relic' ? theme.colors.relic : theme.colors.gray,
              }}
            >
              <View style={{ flexDirection: 'row', gap: theme.spacing(2) }}>
                <Txt size="xs" mono mute style={{ width: 110 }}>
                  {humanDateTime(item.at)}
                </Txt>
                <Txt size="xs" bold color={item.risk === 'relic' ? theme.colors.relic : theme.colors.gray}>
                  {item.risk === 'relic' ? 'реликвия' : 'серая сделка'}
                </Txt>
              </View>
              <Txt size="m" bold style={{ marginTop: 2 }}>
                {item.target}
              </Txt>
              <Txt size="xs" mute>
                {AUDIT_LORE[item.kind]} · {item.actorRole}
              </Txt>
            </Panel>
          )}
        />
      )}
    </View>
  )
}
