/**
 * Экран синхронизации: вход, регистрация, статус.
 *
 * Задача — не «красивый логин», а понятный ответ на вопрос агента: «мои правки
 * уже в Кооперате или ещё в телефоне?». Поэтому здесь видно:
 *  - настроена ли синхронизация вообще (URL и ключ проекта);
 *  - кто вошёл и какая у него роль НА СЕРВЕРЕ (её выдаёт база, не клиент);
 *  - сколько операций ждёт отправки;
 *  - когда была последняя успешная синхронизация.
 *
 * Приложение полностью работает и без входа: синхронизация — надстройка,
 * а не условие работы.
 */

import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { Banner, Btn, Panel, ScreenHeader, Txt } from '../components/ui.tsx'
import { login, register, loadSession, signOut, syncOnce, type StoredSession } from '../services/syncEngine.ts'
import { projectConfig, fetchProfile } from '../services/supabase.ts'
import { humanDateTime } from '../core/format.ts'
import { ROLE_LABEL } from '../core/permissions.ts'
import { haptic } from '../services/native.ts'
import { describeStatus } from '../services/sync.ts'
import { loadOutbox, openDatabase, clearOutbox, bumpAttempts, saveRegistry } from '../db/client.ts'
import { applyChanges } from '../services/merge.ts'
import type { Role } from '../model.ts'

export function SyncScreen() {
  const theme = useTheme()
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const outbox = useStore((s) => s.outbox)
  const setOutbox = useStore((s) => s.setOutbox)
  const syncStatus = useStore((s) => s.syncStatus)
  const lastSyncAt = useStore((s) => s.lastSyncAt)
  const lastError = useStore((s) => s.lastError)
  const setSync = useStore((s) => s.setSync)
  const setBanner = useStore((s) => s.setBanner)
  const banner = useStore((s) => s.banner)

  const [session, setSession] = useState<StoredSession | null>(null)
  const [remoteRole, setRemoteRole] = useState<Role | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  const env = {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  }
  const project = projectConfig(env)

  /** Подтягивает роль с сервера — источник правды о правах. */
  const loadRemoteRole = useCallback(
    async (s: StoredSession) => {
      if (!project) return
      // userId обязателен: политика read_profile пускает ко всем профилям,
      // и без фильтра мы получали роль чужого аккаунта.
      const profile = await fetchProfile({ ...project, accessToken: s.accessToken }, s.userId, fetch)
      if (profile) {
        setRemoteRole(profile.role)
        // Локальную роль приводим к серверной: иначе интерфейс покажет права,
        // которых у агента на сервере нет.
        if (settings.role !== profile.role) {
          await setSettings({ role: profile.role })
        }
      }
    },
    [project, settings.role, setSettings]
  )

  useEffect(() => {
    void (async () => {
      const saved = await loadSession()
      setSession(saved)
      if (saved) await loadRemoteRole(saved)
      setReady(true)
    })()
  }, [loadRemoteRole])

  const doLogin = async () => {
    setBusy('login')
    try {
      const res = await login(env, email.trim(), password, fetch)
      if (!res.ok) {
        haptic.warn()
        setBanner({ text: res.error, tone: 'warn' })
        return
      }
      setSession(res.session)
      setRemoteRole(res.role as Role)
      await setSettings({ role: res.role as Role })
      haptic.success()
      setBanner({ text: `Вход выполнен. Роль: ${ROLE_LABEL[res.role as Role]}`, tone: 'success' })
      setPassword('')
    } catch (e) {
      haptic.error()
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось войти', tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const doRegister = async () => {
    setBusy('register')
    try {
      const res = await register(env, email.trim(), password, fetch)
      if (!res.ok) {
        haptic.warn()
        setBanner({ text: res.error, tone: res.needsConfirm ? 'info' : 'warn' })
        return
      }
      setSession(res.session)
      haptic.success()
      setBanner({ text: 'Аккаунт создан. Роль выдаст Глава Кооперата', tone: 'success' })
      setPassword('')
    } catch (e) {
      haptic.error()
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось зарегистрироваться', tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const doSync = async () => {
    if (!session) return
    setBusy('sync')
    try {
      const db = openDatabase()
      const outcome = await syncOnce({
        env,
        session,
        loadQueue: async () => loadOutbox(db),
        // Применённые операции убираем из очереди, иначе они уходят повторно
        // и счётчик «в очереди» никогда не падает до нуля.
        dropOps: async (opIds) => {
          clearOutbox(db, opIds)
        },
        bump: async (opId) => {
          bumpAttempts(db, opId)
        },
        // Чужие изменения вливаем в локальный реестр. Склад берём по итоговому
        // количеству от сервера, а не по дельте — иначе повтор удвоил бы приход.
        applyRemote: async (changes) => {
          const current = useStore.getState().registry
          const merged = applyChanges(current, changes)
          if (merged !== current) {
            saveRegistry(db, merged, new Date().toISOString())
            await useStore.getState().replaceRegistry(merged)
          }
        },
        fetchImpl: fetch,
        since: lastSyncAt,
      })
      setOutbox(await loadOutbox(db))
      setSync(outcome.status, { lastSyncAt: outcome.lastSyncAt, lastError: outcome.lastError })
      if (outcome.rejected.length) {
        // Отвергнутые операции больше не в очереди — без этого сообщения
        // агент решил бы, что всё уехало, и не узнал бы о потере.
        haptic.error()
        setBanner({
          text: `Сервер отклонил ${outcome.rejected.length}: ${outcome.rejected[0].reason}`,
          tone: 'error',
        })
      } else if (outcome.lastError) {
        haptic.warn()
        setBanner({ text: outcome.lastError, tone: 'warn' })
      } else {
        haptic.success()
        setBanner({
          text: `Отправлено: ${outcome.pushed}, получено: ${outcome.pulled}`,
          tone: 'success',
        })
      }
    } catch (e) {
      haptic.error()
      setBanner({ text: e instanceof Error ? e.message : 'Синхронизация не удалась', tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const doLogout = async () => {
    // signOut сообщает корню приложения — он вернёт экран входа.
    await signOut()
    setSession(null)
    setRemoteRole(null)
    haptic.tap()
    setBanner({ text: 'Вы вышли. Правки остались на телефоне', tone: 'info' })
  }

  const status = describeStatus({
    status: syncStatus,
    pending: outbox.length,
    lastSyncAt,
    lastError,
  })

  const field = (label: string, value: string, onChange: (v: string) => void, secure = false) => (
    <View style={{ gap: theme.spacing(1), marginBottom: theme.spacing(3) }}>
      <Txt size="xs" mute>
        {label}
      </Txt>
      <TextInput
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={secure ? 'default' : 'email-address'}
        placeholderTextColor={theme.colors.textMute}
        style={{
          minHeight: theme.touch.comfy,
          backgroundColor: theme.colors.panelAlt,
          borderRadius: theme.radius.s,
          paddingHorizontal: theme.spacing(3),
          color: theme.colors.text,
          fontSize: theme.font.sizes.m,
          borderWidth: 1,
          borderColor: theme.colors.borderSoft,
        }}
      />
    </View>
  )

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.colors.accent} />
      </View>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader title="Синхронизация" subtitle="Связь с Эдемом" />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <ScrollView contentContainerStyle={{ padding: theme.spacing(4), gap: theme.spacing(3) }}>
        {/* Статус */}
        <Panel>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
            <View
              style={{
                width: 9,
                height: 9,
                borderRadius: 5,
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
          <Txt size="xs" mute style={{ marginTop: theme.spacing(1) }}>
            В очереди: {outbox.length} · последняя синхронизация:{' '}
            {lastSyncAt ? humanDateTime(lastSyncAt) : 'ещё не было'}
          </Txt>
          {lastError ? (
            <Txt size="xs" color={theme.colors.danger} style={{ marginTop: 2 }}>
              {lastError}
            </Txt>
          ) : null}
        </Panel>

        {/* Не настроено */}
        {!project ? (
          <Panel style={{ borderColor: theme.colors.warn }}>
            <Txt size="s" bold color={theme.colors.warn} style={{ marginBottom: theme.spacing(2) }}>
              Синхронизация не настроена
            </Txt>
            <Txt size="xs" dim style={{ marginBottom: theme.spacing(2) }}>
              Создайте файл mobile/.env с адресом проекта и публичным ключом:
            </Txt>
            <Txt size="xs" mono mute>
              EXPO_PUBLIC_SUPABASE_URL=https://xxx.supabase.co{'\n'}
              EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...
            </Txt>
            <Txt size="xs" mute style={{ marginTop: theme.spacing(2) }}>
              Затем пересоберите приложение. Пока синхронизация не настроена, всё работает локально.
            </Txt>
          </Panel>
        ) : null}

        {/* Вход */}
        {project && !session ? (
          <Panel>
            <Txt size="s" bold style={{ marginBottom: theme.spacing(3) }}>
              Вход в Кооперат
            </Txt>
            {field('Email', email, setEmail)}
            {field('Пароль', password, setPassword, true)}
            <View style={{ flexDirection: 'row', gap: theme.spacing(2), flexWrap: 'wrap' }}>
              <Btn
                title="Войти"
                tone="accent"
                busy={busy === 'login'}
                onPress={() => void doLogin()}
              />
              <Btn
                title="Создать аккаунт"
                tone="ghost"
                busy={busy === 'register'}
                onPress={() => void doRegister()}
              />
            </View>
            <Txt size="xs" mute style={{ marginTop: theme.spacing(3) }}>
              Роль выдаёт Глава Кооперата на сервере. Новый аккаунт получает права Наблюдателя.
            </Txt>
          </Panel>
        ) : null}

        {/* Вошли */}
        {session ? (
          <Panel>
            <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
              Вы вошли
            </Txt>
            <Txt size="s" dim>
              {session.email || 'агент'}
            </Txt>
            <Txt size="xs" mute style={{ marginTop: 2 }}>
              Роль на сервере: {remoteRole ? ROLE_LABEL[remoteRole] : 'не прочитана'}
            </Txt>
            <View style={{ flexDirection: 'row', gap: theme.spacing(2), marginTop: theme.spacing(3), flexWrap: 'wrap' }}>
              <Btn title="Синхронизировать" tone="accent" busy={busy === 'sync'} onPress={() => void doSync()} />
              <Btn title="Выйти" tone="ghost" onPress={() => void doLogout()} />
            </View>
          </Panel>
        ) : null}

        <Txt size="xs" mute style={{ textAlign: 'center' }}>
          Без сети приложение работает полностью. Правки уходят караваном, когда появляется эфир.
        </Txt>
      </ScrollView>
    </View>
  )
}

/** Кнопка перехода к синхронизации для шапок экранов. */
export function SyncBadge() {
  const theme = useTheme()
  const status = useStore((s) => s.syncStatus)
  const outbox = useStore((s) => s.outbox)
  const color =
    status === 'online'
      ? theme.colors.good
      : status === 'syncing'
        ? theme.colors.warn
        : status === 'error'
          ? theme.colors.danger
          : theme.colors.textMute
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Синхронизация"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: theme.touch.min }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      {outbox.length > 0 ? (
        <Txt size="xs" mute>
          {outbox.length}
        </Txt>
      ) : null}
    </Pressable>
  )
}
