/**
 * История изменений (аудит): кто, что, когда, старое/новое.
 *
 * Фильтры: по типу операции, по риску, по периоду. Список виртуализирован —
 * журнал растёт быстро, и на телефоне в поле он должен листаться без лагов.
 */

import { useMemo, useState } from 'react'
import { FlatList, View } from 'react-native'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Banner, Btn, Chip, Empty, Panel, ScreenHeader, Txt } from '../components/ui.tsx'
import { humanDateTime } from '../core/format.ts'
import { filterAudit } from '../store/state.ts'
import { auditDoc } from '../services/export.ts'
import { useExport } from '../hooks/useExport.ts'
import { AUDIT_LORE, EMPTY, RISK_LORE } from '../lore/index.ts'
import type { AuditEntry } from '../model.ts'

const KINDS = ['price', 'stock', 'resource', 'agent', 'check', 'import', 'reset'] as const

export function AuditScreen() {
  const theme = useTheme()
  const t = useT()
  const audit = useStore((s) => s.audit)
  const banner = useStore((s) => s.banner)
  const setBanner = useStore((s) => s.setBanner)
  const { run, busy } = useExport()

  const [kind, setKind] = useState<string | null>(null)
  const [risk, setRisk] = useState<string | null>(null)

  const entries = useMemo(
    () =>
      filterAudit(audit, {
        ...(kind ? { kind } : {}),
        ...(risk ? { risk } : {}),
      }),
    [audit, kind, risk]
  )

  const doc = useMemo(() => auditDoc(entries), [entries])

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader title={t('screen.audit')} subtitle={`${entries.length} записей · старые ниже`} />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        {KINDS.map((k) => (
          <Chip key={k} label={AUDIT_LORE[k]} active={kind === k} onPress={() => setKind(kind === k ? null : k)} />
        ))}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        {(['normal', 'gray', 'relic'] as const).map((r) => (
          <Chip
            key={r}
            label={RISK_LORE[r]}
            active={risk === r}
            color={r === 'relic' ? theme.colors.relic : undefined}
            onPress={() => setRisk(risk === r ? null : r)}
          />
        ))}
        <Btn title="PDF" size="s" tone="danger" busy={busy === 'pdf'} onPress={() => run('pdf', doc, 'audit')} />
        <Btn title="Excel" size="s" tone="good" busy={busy === 'xlsx'} onPress={() => run('xlsx', doc, 'audit')} />
      </View>

      {entries.length === 0 ? (
        <Empty text={EMPTY.audit} icon="catalog" />
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(e) => e.id}
          contentContainerStyle={{ paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(8) }}
          renderItem={({ item }) => <AuditRow entry={item} />}
        />
      )}
    </View>
  )
}

function AuditRow({ entry }: { entry: AuditEntry }) {
  const theme = useTheme()
  const color =
    entry.risk === 'relic' ? theme.colors.relic : entry.risk === 'gray' ? theme.colors.gray : theme.colors.textDim

  const fmtVal = (v: unknown): string => {
    if (v === null || v === undefined) return '—'
    if (typeof v === 'object') {
      const o = v as Record<string, unknown>
      // Для объекта правки показываем пары «поле: значение».
      return Object.entries(o)
        .map(([k, val]) => `${k}: ${String(val)}`)
        .join(', ')
    }
    return String(v)
  }

  return (
    <Panel style={{ marginBottom: theme.spacing(2) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
        <Txt size="xs" mono mute style={{ width: 110 }}>
          {humanDateTime(entry.at)}
        </Txt>
        <Txt size="xs" color={color} bold>
          {AUDIT_LORE[entry.kind]}
        </Txt>
        <View style={{ flex: 1 }} />
        <Txt size="xs" mute>
          {entry.actorRole}
        </Txt>
      </View>

      <Txt size="m" bold numberOfLines={2} style={{ marginTop: 2 }}>
        {entry.target}
      </Txt>

      <View style={{ flexDirection: 'row', gap: theme.spacing(2), marginTop: theme.spacing(1) }}>
        <Txt size="s" mute style={{ flex: 1 }} numberOfLines={3}>
          было: {fmtVal(entry.before)}
        </Txt>
        <Txt size="s" dim style={{ flex: 1 }} numberOfLines={3}>
          стало: {fmtVal(entry.after)}
        </Txt>
      </View>
    </Panel>
  )
}
