/**
 * Экран входа — редизайн по макету Figma.
 *
 * Композиция из макета:
 *  - сверху логотип Кооперата (SVG из макета, отрисован в PNG);
 *  - под ним подпись «Реестр Фракции Кооператы»;
 *  - карточка с полями «Почта» и «Пароль»;
 *  - две кнопки в ряд: «Вход» (акцентная) и «Регистрация» (вторичная);
 *  - внизу «Работать без аккаунта» с пояснением.
 *
 * Приложение не блокируется наглухо: если сервер не настроен или недоступен,
 * реестр всё равно открывается локально — это поле, а не витрина.
 */

import { useState } from 'react'
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { Btn, Txt } from '../components/ui.tsx'
import { Icon } from '../components/Icon.tsx'
import { ScreenBg } from '../components/ScreenBg.tsx'
import { Glass } from '../components/Glass.tsx'
import { login, register } from '../services/syncEngine.ts'
import { projectConfig } from '../services/supabase.ts'
import { haptic } from '../services/native.ts'

const LOGO = require('../../assets/design/logo.png')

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
      <Txt size="s" color={theme.colors.textDim}>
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
          // Поле в макете: прозрачное, с обводкой rgba(31,39,44) 2px, радиус 8.
          backgroundColor: 'transparent',
          borderRadius: theme.radius.s,
          borderWidth: 2,
          borderColor: 'rgba(31,39,44,1)',
          paddingHorizontal: theme.spacing(3),
          color: theme.colors.text,
          fontSize: theme.font.sizes.m,
        }}
      />
    </View>
  )

  return (
    <ScreenBg>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            padding: theme.spacing(5),
            justifyContent: 'center',
            gap: theme.spacing(4),
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Логотип и подпись — как в макете: логотип по центру, под ним строка */}
          <View style={{ alignItems: 'center', gap: theme.spacing(2) }}>
            <Image
              source={LOGO}
              style={{ width: 230, height: 230 }}
              resizeMode="contain"
              accessibilityLabel="Логотип Кооперата"
            />
            <Txt size="l" bold style={{ textAlign: 'center' }}>
              Реестр Фракции Кооператы
            </Txt>
          </View>

          {notice ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing(2),
                padding: theme.spacing(3),
                borderRadius: theme.radius.s,
                backgroundColor: theme.colors.panel,
              }}
            >
              <Icon name="info" size={18} color={theme.colors.info} />
              <Txt size="s" dim style={{ flex: 1 }}>
                {notice}
              </Txt>
            </View>
          ) : null}

          {/* Карточка с полями и кнопками: стекло из макета — заливка
              rgba(61,84,110,0.09) и размытие фона, радиус 15. */}
          <Glass
            radius={theme.radius.m}
            blur
            style={{
              padding: theme.spacing(4),
              gap: theme.spacing(3),
            }}
          >
            {!project ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                  <Icon name="warning" size={18} color={theme.colors.warn} />
                  <Txt size="s" bold>
                    Сервер не настроен
                  </Txt>
                </View>
                <Txt size="xs" mute>
                  Ключи Supabase не заданы при сборке. Реестр работает локально, но правки не
                  уезжают другим агентам.
                </Txt>
              </>
            ) : (
              <>
                {field('Почта', email, setEmail, { placeholder: 'agent@koop.ru', keyboard: 'email-address' })}
                {field('Пароль', password, setPassword, { secure: true, placeholder: 'не менее 6 символов' })}

                {error ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                    <Icon name="error" size={16} color={theme.colors.danger} />
                    <Txt size="s" color={theme.colors.danger} style={{ flex: 1 }}>
                      {error}
                    </Txt>
                  </View>
                ) : null}

                {info ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                    <Icon name="success" size={16} color={theme.colors.good} />
                    <Txt size="s" color={theme.colors.good} style={{ flex: 1 }}>
                      {info}
                    </Txt>
                  </View>
                ) : null}

                {/* Две кнопки в ряд, как в макете */}
                <View style={{ flexDirection: 'row', gap: theme.spacing(3), marginTop: theme.spacing(1) }}>
                  <View style={{ flex: 1 }}>
                    <Btn
                      title="Вход"
                      tone="accent"
                      full
                      busy={busy === 'login'}
                      disabled={!canSubmit || busy !== null}
                      onPress={() => void submit('login')}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Btn
                      title="Регистрация"
                      tone="default"
                      full
                      busy={busy === 'register'}
                      disabled={!canSubmit || busy !== null}
                      onPress={() => void submit('register')}
                    />
                  </View>
                </View>
              </>
            )}
          </Glass>

          {/* Локальный режим — всегда доступен */}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptic.tap()
              onSkip()
            }}
            style={{ alignItems: 'center', paddingVertical: theme.spacing(2), gap: 4 }}
          >
            <Txt size="m" color={theme.colors.text}>
              Работать без аккаунта
            </Txt>
            <Txt size="s" mute style={{ textAlign: 'center' }}>
              Реестр откроется, правки сохранятся локально
            </Txt>
          </Pressable>

          {busy ? <ActivityIndicator color={theme.colors.accent} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenBg>
  )
}
