/**
 * Онбординг: выбор роли, связь, биометрия.
 *
 * Задача экрана — не «показать красивые слайды», а довести агента до рабочего
 * реестра за минимум действий: роль, необязательная биометрия, всё. Синхронизация
 * настраивается отдельно — приложение работает и без неё.
 */

import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Btn, Chip, Panel, Txt } from '../components/ui.tsx'
import { ROLE_LABEL, ROLE_SHORT } from '../core/permissions.ts'
import { authenticate, biometryState, haptic } from '../services/native.ts'
import { ONBOARDING } from '../lore/index.ts'
import type { Role } from '../model.ts'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'

type Nav = NativeStackNavigationProp<RootStackParamList>

const ROLES: Role[] = ['chief', 'officer', 'agent', 'observer', 'keeper']

const ROLE_HINT: Record<Role, string> = {
  chief: 'Полный доступ: каталог, склады, сброс прайса, теневое влияние',
  officer: 'Склады и цены, агенты и отметки доверия',
  agent: 'Свой склад и каталог. Только чтение чужого',
  observer: 'Только чтение: прайс и склады без правок',
  keeper: 'Реликвии, проверка, теневой журнал',
}

export function OnboardingScreen() {
  const theme = useTheme()
  const t = useT()
  const nav = useNavigation<Nav>()
  const setSettings = useStore((s) => s.setSettings)
  const setBanner = useStore((s) => s.setBanner)
  const [role, setRole] = useState<Role>('observer')
  const [bio, setBio] = useState<boolean | null>(null)

  const start = async () => {
    await setSettings({ role, editMode: role !== 'observer' })
    haptic.success()
    setBanner({ text: `Роль: ${ROLE_LABEL[role]}. Прайс загружен`, tone: 'success' })
    nav.navigate('Tabs')
  }

  const tryBiometry = async () => {
    const state = await biometryState()
    if (state !== 'available') {
      setBio(false)
      setBanner({ text: 'Биометрия недоступна на этом устройстве', tone: 'warn' })
      return
    }
    const ok = await authenticate('Вход в реестр Кооперата')
    setBio(ok)
    if (ok) setBanner({ text: 'Биометрия включена', tone: 'success' })
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: theme.spacing(6), gap: theme.spacing(4) }}>
        <View style={{ alignItems: 'center', gap: theme.spacing(2), marginTop: theme.spacing(8) }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 16,
              backgroundColor: theme.colors.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Txt size="xxl" bold color={theme.colors.onAccent}>
              К
            </Txt>
          </View>
          <Txt size="xxl" bold>
            {ONBOARDING.title}
          </Txt>
          <Txt size="s" mute style={{ textAlign: 'center' }}>
            {ONBOARDING.subtitle}
          </Txt>
        </View>

        <Panel>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(3) }}>
            {t('onboarding.role')}
          </Txt>
          <View style={{ gap: theme.spacing(2) }}>
            {ROLES.map((r) => (
              <View key={r}>
                <Chip label={ROLE_SHORT[r]} active={role === r} onPress={() => setRole(r)} />
                {role === r ? (
                  <Txt size="xs" mute style={{ marginTop: 4, marginLeft: theme.spacing(2) }}>
                    {ROLE_HINT[r]}
                  </Txt>
                ) : null}
              </View>
            ))}
          </View>
        </Panel>

        <Panel>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            {t('onboarding.biometry')}
          </Txt>
          <Txt size="xs" mute style={{ marginBottom: theme.spacing(2) }}>
            {t('onboarding.biometryHint')}
          </Txt>
          <Btn
            title={bio ? 'Биометрия включена' : 'Включить биометрию'}
            tone={bio ? 'good' : 'ghost'}
            onPress={() => void tryBiometry()}
          />
        </Panel>

        <Panel>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(1) }}>
            {t('onboarding.sync')}
          </Txt>
          <Txt size="xs" mute>
            {t('onboarding.syncHint')}
          </Txt>
        </Panel>

        <Btn title="Войти в реестр" tone="accent" size="l" full onPress={() => void start()} />

        <Txt size="xs" mute style={{ textAlign: 'center' }}>
          Кооперат · валюта: гайка · данные хранятся локально
        </Txt>
      </ScrollView>
    </View>
  )
}
