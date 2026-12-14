/**
 * Экран входа: первое, что видит агент без сессии.
 *
 * Зачем отдельный полноэкранный экран, а не форма в настройках:
 *  - без входа склад и цены живут только на телефоне, и агент об этом должен
 *    знать сразу, а не через неделю, когда потеряет телефон;
 *  - Кооперат — общий реестр, вход это норма, а не настройка;
 *  - после выхода из аккаунта приложение возвращается сюда же, чтобы нельзя
 *    было «случайно остаться без синхронизации».
 *
 * При этом приложение не блокируется наглухо: если сервер не настроен или
 * недоступен, есть «работать локально» — реестр обязан открываться в поле.
 */

import { useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { Btn, Txt } from '../components/ui.tsx'
import { Icon } from '../components/Icon.tsx'
import { login, register } from '../services/syncEngine.ts'
import { projectConfig } from '../services/supabase.ts'
import { haptic } from '../services/native.ts'

export interface AuthScreenProps {
  /** Вызывается после успешного входа или регистрации. */
  onSignedIn: (role: string) => void
  /** Работать без аккаунта: реестр полностью локальный. */
  onSkip: () => void
  /** Сообщение об ошибке снаружи (например, «сессия истекла»). */
  notice?: string | null
}

export function AuthScreen({ onSignedIn, onSkip, notice }: AuthScreenProps) {
  const theme = useTheme()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<'login' | 'register' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const env = {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  }
  const project = projectConfig(env)
  const canSubmit = email.trim().length > 3 && password.length >= 6 && !busy

  const submit = async (mode: 'login' | 'register') => {
    if (!canSubmit) return
    setBusy(mode)
    setError(null)
    setInfo(null)
    try {
      const res =
        mode === 'login'
          ? await login(env, email.trim(), password, fetch)
          : await register(env, email.trim(), password, fetch)

      if (!res.ok) {
        haptic.warn()
        // Подтверждение email — не ошибка, а следующий шаг. Показываем мягко.
        if (res.needsConfirm) setInfo(res.error)
        else setError(res.error)
        return
      }

      haptic.success()
      onSignedIn(res.role)
    } catch (e) {
      haptic.error()
      setError(e instanceof Error ? e.message : 'Не удалось войти')
    } finally {
      setBusy(null)
    }
  }

  const field = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    opts: { secure?: boolean; placeholder?: string; keyboard?: 'email-address' | 'default' } = {}
  ) => (
    <View style={{ gap: theme.spacing(2) }}>
      <Txt size="xs" mute style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
        {label}
      </Txt>
      <TextInput
        value={value}
        onChangeText={onChange}
        secureTextEntry={opts.secure}
        placeholder={opts.placeholder}
        placeholderTextColor={theme.colors.textMute}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={opts.keyboard ?? 'default'}
        style={{
          minHeight: theme.touch.comfy,
          backgroundColor: theme.colors.panel,
          borderRadius: theme.radius.m,
          paddingHorizontal: theme.spacing(4),
          color: theme.colors.text,
          fontSize: theme.font.sizes.m,
        }}
      />
    </View>
  )

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          padding: theme.spacing(6),
          justifyContent: 'center',
          gap: theme.spacing(6),
        }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Заголовок */}
        <View style={{ alignItems: 'center', gap: theme.spacing(3) }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: theme.colors.panel,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="handshake" size={32} color={theme.colors.accent} />
          </View>
          <Txt size="xxl" bold style={{ textAlign: 'center' }}>
            Кооперат
          </Txt>
          <Txt size="s" mute style={{ textAlign: 'center' }}>
            Общий реестр цен и складов. Войдите, чтобы правки видели все агенты.
          </Txt>
        </View>

        {/* Предупреждения */}
        {notice ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing(3),
              padding: theme.spacing(3),
              borderRadius: theme.radius.m,
              backgroundColor: theme.colors.panel,
            }}
          >
            <Icon name="info" size={20} color={theme.colors.info} />
            <Txt size="s" dim style={{ flex: 1 }}>
              {notice}
            </Txt>
          </View>
        ) : null}

        {!project ? (
          <View
            style={{
              gap: theme.spacing(2),
              padding: theme.spacing(4),
              borderRadius: theme.radius.l,
              backgroundColor: theme.colors.panel,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
              <Icon name="warning" size={20} color={theme.colors.warn} />
              <Txt size="s" bold>
                Сервер не настроен
              </Txt>
            </View>
            <Txt size="xs" mute>
              Ключи Supabase не заданы при сборке. Реестр работает локально, но правки
              не уезжают другим агентам.
            </Txt>
          </View>
        ) : (
          <>
            {field('Почта', email, setEmail, {
              placeholder: 'agent@koop.ru',
              keyboard: 'email-address',
            })}
            {field('Пароль', password, setPassword, { secure: true, placeholder: 'не менее 6 символов' })}

            {error ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                <Icon name="error" size={18} color={theme.colors.danger} />
                <Txt size="s" color={theme.colors.danger} style={{ flex: 1 }}>
                  {error}
                </Txt>
              </View>
            ) : null}

            {info ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                <Icon name="success" size={18} color={theme.colors.good} />
                <Txt size="s" color={theme.colors.good} style={{ flex: 1 }}>
                  {info}
                </Txt>
              </View>
            ) : null}

            <View style={{ gap: theme.spacing(3) }}>
              <Btn
                title="Войти"
                tone="accent"
                size="l"
                full
                busy={busy === 'login'}
                disabled={!canSubmit || busy !== null}
                onPress={() => void submit('login')}
              />
              <Btn
                title="Создать аккаунт"
                tone="ghost"
                full
                busy={busy === 'register'}
                disabled={!canSubmit || busy !== null}
                onPress={() => void submit('register')}
              />
            </View>

            <Txt size="xs" mute style={{ textAlign: 'center' }}>
              Роль выдаёт Глава Кооперата. Новый аккаунт получает права Наблюдателя.
            </Txt>
          </>
        )}

        {/* Локальный режим — всегда доступен */}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic.tap()
            onSkip()
          }}
          style={{ alignItems: 'center', paddingVertical: theme.spacing(3) }}
        >
          <Txt size="s" dim>
            Работать без аккаунта
          </Txt>
          <Txt size="xs" mute style={{ textAlign: 'center', marginTop: 2 }}>
            Реестр откроется, правки останутся на телефоне
          </Txt>
        </Pressable>

        {busy ? <ActivityIndicator color={theme.colors.accent} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
