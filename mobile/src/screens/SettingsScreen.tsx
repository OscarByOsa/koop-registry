/**
 * Настройки: тема, язык, роль, синхронизация, резервные копии, сброс прайса.
 *
 * Опасные действия (сброс к прайсу, импорт, выход) требуют подтверждения:
 * на телефоне в перчатках промахнуться легко.
 */

import { useState } from 'react'
import { Alert, ScrollView, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'
import { useStore, currentActor } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Banner, Btn, Chip, Panel, ScreenHeader, Txt } from '../components/ui.tsx'
import { humanDateTime } from '../core/format.ts'
import { can, ROLE_LABEL } from '../core/permissions.ts'
import { importRegistry, resetToPrice } from '../core/registry.ts'
import { parseBackupJson } from '../db/site.ts'
import { pickJsonFile, haptic } from '../services/native.ts'
import { useExport } from '../hooks/useExport.ts'
import { describeStatus } from '../services/sync.ts'
import { LANGS } from '../i18n/index.ts'
import type { AccentName, ThemeMode } from '../theme/index.ts'
import type { Role } from '../model.ts'

const ROLES: Role[] = ['chief', 'officer', 'agent', 'observer', 'keeper']
const ACCENTS: { key: AccentName; label: string; color: string }[] = [
  // Палитра из нового макета: синий по умолчанию, бирюза и медь — альтернативы.
  { key: 'gayka', label: 'Синий', color: '#59a7ff' },
  { key: 'eden', label: 'Бирюза', color: '#72dcc0' },
  { key: 'rust', label: 'Медь', color: '#e8926b' },
]

export function SettingsScreen() {
  const theme = useTheme()
  const t = useT()
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const registry = useStore((s) => s.registry)
  const outbox = useStore((s) => s.outbox)
  const syncStatus = useStore((s) => s.syncStatus)
  const lastSyncAt = useStore((s) => s.lastSyncAt)
  const apply = useStore((s) => s.apply)
  const setBanner = useStore((s) => s.setBanner)
  const banner = useStore((s) => s.banner)
  const { exportJson } = useExport()
  const [busy, setBusy] = useState(false)

  const actor = currentActor()
  const status = describeStatus({ status: syncStatus, pending: outbox.length, lastSyncAt, lastError: null })

  const doImport = async () => {
    setBusy(true)
    try {
      const file = await pickJsonFile()
      if (!file) return
      // Разбор ДО замены состояния: битый файл не должен ничего стирать.
      const parsed = parseBackupJson(file.text)
      Alert.alert(
        'Импорт резервной копии',
        `Заменить реестр данными из «${file.name}»?\n\nРесурсов: ${parsed.resources.length}\nАгентов: ${parsed.agents.length}`,
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Импортировать',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  await apply(importRegistry(registry, actor, parsed, file.name))
                  haptic.success()
                  setBanner({ text: 'Импорт выполнен', tone: 'success' })
                } catch (e) {
                  haptic.error()
                  setBanner({ text: e instanceof Error ? e.message : 'Ошибка импорта', tone: 'error' })
                }
              })()
            },
          },
        ]
      )
    } catch (e) {
      haptic.error()
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось прочитать файл', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const doReset = () => {
    Alert.alert(
      'Сброс к прайсу',
      'Вернуть цены и каталог к эталонному прайсу Кооперата?\nПравки, удаления и добавленные ресурсы будут потеряны. Склады сохранятся.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Сбросить',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await apply(resetToPrice(registry, actor))
                haptic.success()
                setBanner({ text: 'Каталог сброшен к прайсу', tone: 'success' })
              } catch (e) {
                haptic.warn()
                setBanner({ text: e instanceof Error ? e.message : 'Нет прав', tone: 'warn' })
              }
            })()
          },
        },
      ]
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <ScreenHeader title={t('screen.settings')} subtitle={ROLE_LABEL[settings.role]} />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <ScrollView contentContainerStyle={{ padding: theme.spacing(4), gap: theme.spacing(3) }}>
        {/* Синхронизация */}
        <Panel>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            {t('settings.sync')}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor:
                  status.tone === 'good'
                    ? theme.colors.good
                    : status.tone === 'bad'
                      ? theme.colors.danger
                      : status.tone === 'warn'
                        ? theme.colors.warn
                        : theme.colors.textMute,
              }}
            />
            <Txt size="s" dim>
              {status.label}
            </Txt>
          </View>
          <Txt size="xs" mute style={{ marginTop: 4 }}>
            {t('sync.lastSync')}: {lastSyncAt ? humanDateTime(lastSyncAt) : t('sync.never')} · {t('sync.pending')}: {outbox.length}
          </Txt>
          <View style={{ marginTop: theme.spacing(3) }}>
            <Btn
              title="Вход и синхронизация"
              size="s"
              tone="accent"
              onPress={() => nav.navigate('Sync')}
            />
          </View>
        </Panel>

        {/* Тема */}
        <Panel>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            {t('settings.theme')}
          </Txt>
          <View style={{ flexDirection: 'row', gap: theme.spacing(2), marginBottom: theme.spacing(3) }}>
            {(['dark', 'light'] as ThemeMode[]).map((mode) => (
              <Chip
                key={mode}
                label={t(`settings.theme.${mode}`)}
                active={settings.theme === mode}
                onPress={() => void setSettings({ theme: mode })}
              />
            ))}
          </View>

          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            {t('settings.accent')}
          </Txt>
          <View style={{ flexDirection: 'row', gap: theme.spacing(2), marginBottom: theme.spacing(3) }}>
            {ACCENTS.map((a) => (
              <Chip
                key={a.key}
                label={a.label}
                color={a.color}
                active={settings.accent === a.key}
                onPress={() => void setSettings({ accent: a.key })}
              />
            ))}
          </View>

          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            {t('settings.fontScale')}
          </Txt>
          <View style={{ flexDirection: 'row', gap: theme.spacing(2) }}>
            {[1, 1.15, 1.3, 1.5].map((scale) => (
              <Chip
                key={scale}
                label={`${Math.round(scale * 100)}%`}
                active={settings.fontScale === scale}
                onPress={() => void setSettings({ fontScale: scale })}
              />
            ))}
          </View>
        </Panel>

        {/* Язык */}
        <Panel>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            {t('settings.lang')}
          </Txt>
          <View style={{ flexDirection: 'row', gap: theme.spacing(2) }}>
            {LANGS.map((l) => (
              <Chip
                key={l}
                label={l.toUpperCase()}
                active={settings.lang === l}
                onPress={() => void setSettings({ lang: l })}
              />
            ))}
          </View>
        </Panel>

        {/* Роль */}
        <Panel>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            {t('settings.role')}
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2) }}>
            {ROLES.map((r) => (
              <Chip
                key={r}
                label={ROLE_LABEL[r]}
                active={settings.role === r}
                onPress={() => void setSettings({ role: r })}
              />
            ))}
          </View>
          <Txt size="xs" mute style={{ marginTop: theme.spacing(2) }}>
            Роль определяет права. В рабочей сборке её выставляет сервер.
          </Txt>
        </Panel>

        {/* Резервные копии */}
        <Panel>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            {t('settings.backup')}
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2) }}>
            <Btn title={t('action.export')} size="s" onPress={() => void exportJson()} />
            <Btn title={t('action.import')} size="s" tone="ghost" busy={busy} onPress={() => void doImport()} />
          </View>
        </Panel>

        {/* Опасные действия */}
        {can(settings.role, 'prices.reset') ? (
          <Panel style={{ borderColor: theme.colors.danger }}>
            <Txt size="s" bold color={theme.colors.danger} style={{ marginBottom: theme.spacing(2) }}>
              Опасное действие
            </Txt>
            <Btn title={t('action.resetPrices')} tone="danger" onPress={doReset} />
          </Panel>
        ) : null}

        <Txt size="xs" mute style={{ textAlign: 'center', marginTop: theme.spacing(2) }}>
          Кооперат · валюта: гайка · схема реестра v{registry.schemaVersion}
        </Txt>
      </ScrollView>
    </View>
  )
}
