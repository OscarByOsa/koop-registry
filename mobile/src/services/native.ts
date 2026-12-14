/**
 * Нативные возможности: биометрия, уведомления, импорт файла.
 *
 * Всё, что требует устройства, собрано здесь, чтобы экраны не знали про Expo
 * API и чтобы отказ устройства (нет сканера, нет разрешений) обрабатывался
 * в одном месте — предсказуемо, а не падением.
 */

import * as LocalAuthentication from 'expo-local-authentication'
import * as Notifications from 'expo-notifications'
import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import * as SecureStore from 'expo-secure-store'
import * as Haptics from 'expo-haptics'
import type { PlannedNotification } from './notifications.ts'

/* ==========================================================================
   БИОМЕТРИЯ
   ========================================================================== */

export type BiometryState = 'available' | 'unavailable' | 'not-enrolled'

/** Доступна ли биометрия на устройстве. */
export async function biometryState(): Promise<BiometryState> {
  const hasHardware = await LocalAuthentication.hasHardwareAsync()
  if (!hasHardware) return 'unavailable'
  const enrolled = await LocalAuthentication.isEnrolledAsync()
  return enrolled ? 'available' : 'not-enrolled'
}

/**
 * Просит подтвердить личность.
 * Возвращает true только при успехе: отмена и ошибка — это `false`.
 */
export async function authenticate(reason = 'Вход в реестр Кооперата'): Promise<boolean> {
  const state = await biometryState()
  if (state !== 'available') return false
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: 'Отмена',
      disableDeviceFallback: false,
    })
    return result.success
  } catch {
    return false
  }
}

/* ==========================================================================
   БЕЗОПАСНОЕ ХРАНЕНИЕ
   ========================================================================== */

const TOKEN_KEY = 'koop.access_token'
const DEVICE_KEY = 'koop.device_id'
const LOCAL_MODE_KEY = 'koop.local_mode'

/**
 * Режим «работаю без аккаунта».
 *
 * Нужен, чтобы экран входа не показывался при каждом запуске тому, кто
 * сознательно выбрал локальную работу. Хранится в SecureStore рядом с
 * токеном: это не секрет, но и в обычном хранилище ему не место —
 * сбрасывать вместе с очисткой настроек его нельзя.
 */
export async function setLocalMode(enabled: boolean): Promise<void> {
  try {
    if (enabled) await SecureStore.setItemAsync(LOCAL_MODE_KEY, '1')
    else await SecureStore.deleteItemAsync(LOCAL_MODE_KEY)
  } catch {
    /* SecureStore может отказать на старых прошивках — не критично */
  }
}

export async function isLocalMode(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(LOCAL_MODE_KEY)) === '1'
  } catch {
    return false
  }
}

/** Токен доступа — только в SecureStore, никогда в AsyncStorage. */
export async function saveToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  })
}

export async function readToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY)
  } catch {
    return null
  }
}

export async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY)
}

/** Стабильный id устройства — нужен для аудита «кто это сделал». */
export async function deviceId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DEVICE_KEY)
  if (existing) return existing
  const id = `dev_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`
  await SecureStore.setItemAsync(DEVICE_KEY, id)
  return id
}

/* ==========================================================================
   УВЕСТОМЛЕНИЯ
   ========================================================================== */

/** Как показывать уведомление, когда приложение открыто. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
})

/** Запрашивает разрешения. Возвращает true, если можно показывать. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync()
  if (current.granted) return true
  const asked = await Notifications.requestPermissionsAsync()
  return asked.granted
}

/** Планирует локальное уведомление из плана. */
export async function scheduleNotification(n: PlannedNotification): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: n.title,
      body: n.body,
      data: n.data,
      sound: false,
    },
    // Немедленная доставка: план уже отражает «сейчас».
    trigger: null,
  })
}

/** Android-канал для важных уведомлений (реликвии, дефицит). */
export async function setupAndroidChannels(): Promise<void> {
  await Notifications.setNotificationChannelAsync('relics', {
    name: 'Реликвии',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: '#d9a6ff',
  })
  await Notifications.setNotificationChannelAsync('stock', {
    name: 'Склады и цены',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: '#ffc465',
  })
}

/* ==========================================================================
   ИМПОРТ
   ========================================================================== */

export interface PickedFile {
  name: string
  text: string
}

/**
 * Выбор JSON-файла с резервной копией.
 * Возвращает null, если пользователь отменил — это не ошибка.
 */
export async function pickJsonFile(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  })
  if (res.canceled || !res.assets?.length) return null
  const asset = res.assets[0]
  // Новый файловый API (SDK 54): File.text() вместо readAsStringAsync.
  const text = await new File(asset.uri).text()
  return { name: asset.name ?? 'backup.json', text }
}

/* ==========================================================================
   ТАКТИЛЬНАЯ ОТДАЧА
   ========================================================================== */

/** Отклик на действие: агент в перчатках не видит «нажалось ли». */
export const haptic = {
  tap: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  commit: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  warn: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
}
