/**
 * Сканер QR: ящики, реликвии, склады.
 *
 * Использует `expo-camera` (начиная с SDK 54 `expo-barcode-scanner` удалён).
 * Сканирование — быстрый переход, а не отдельный экран данных: после
 * распознавания сразу открывается карточка ресурса или склад. Ошибки чтения
 * не блокируют: «это не метка Кооперата» — обычное дело в Пустошах.
 */

import { useCallback, useRef, useState } from 'react'
import { View } from 'react-native'
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { Btn, Panel, ScreenHeader, Txt } from '../components/ui.tsx'
import { decodeQr, routeForQr } from '../services/qr.ts'
import { haptic } from '../services/native.ts'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'

type Nav = NativeStackNavigationProp<RootStackParamList>

export function ScannerScreen() {
  const theme = useTheme()
  const nav = useNavigation<Nav>()
  const [permission, requestPermission] = useCameraPermissions()
  const [error, setError] = useState<string | null>(null)
  // Блокировка: сканер не должен срабатывать дважды на одну метку.
  const locked = useRef(false)

  const onScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (locked.current) return
      locked.current = true

      const parsed = decodeQr(result.data)
      if (!parsed.ok) {
        haptic.warn()
        setError(parsed.error)
        // Разрешаем попробовать снова: чужой код — не повод закрывать экран.
        setTimeout(() => {
          locked.current = false
        }, 1200)
        return
      }

      haptic.success()
      setError(null)
      const route = routeForQr(parsed.payload)
      switch (route.screen) {
        case 'ResourceCard':
          nav.navigate('ResourceCard', { id: route.params.id })
          break
        case 'RelicCard':
          nav.navigate('RelicCard', { id: route.params.id })
          break
        case 'AgentStock':
          nav.navigate('AgentStock', { agentId: route.params.agentId })
          break
        case 'Faction':
          nav.navigate('Tabs')
          break
        default:
          nav.navigate('Tabs')
      }
    },
    [nav]
  )

  // Разрешение ещё не запрошено — показываем кнопку, а не пустой экран.
  if (!permission) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing(4) }}>
        <ScreenHeader title="Сканер QR" subtitle="Ящик, реликвия или склад Кооперата" />
        <Txt size="s" mute>
          Проверяем доступ к камере…
        </Txt>
      </View>
    )
  }

  if (!permission.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
        <ScreenHeader title="Сканер QR" subtitle="Ящик, реликвия или склад Кооперата" />
        <Panel style={{ margin: theme.spacing(4) }}>
          <Txt size="s" dim style={{ marginBottom: theme.spacing(3) }}>
            Для сканирования меток нужен доступ к камере. Без него реестр работает полностью —
            метки можно вводить вручную.
          </Txt>
          <Btn title="Разрешить камеру" tone="accent" onPress={() => void requestPermission()} />
        </Panel>
      </View>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader title="Сканер QR" subtitle="Ящик, реликвия или склад Кооперата" />

      <View style={{ flex: 1, margin: theme.spacing(4), borderRadius: theme.radius.m, overflow: 'hidden' }}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={onScanned}
        />
      </View>

      {error ? (
        <Panel style={{ marginHorizontal: theme.spacing(4), borderColor: theme.colors.warn }}>
          <Txt size="s" color={theme.colors.warn}>
            {error}
          </Txt>
        </Panel>
      ) : (
        <Panel style={{ marginHorizontal: theme.spacing(4) }}>
          <Txt size="s" dim>
            Наведите камеру на метку. После распознавания откроется карточка.
          </Txt>
        </Panel>
      )}

      <View style={{ padding: theme.spacing(4) }}>
        <Btn
          title="Повторить"
          tone="ghost"
          full
          onPress={() => {
            locked.current = false
            setError(null)
          }}
        />
      </View>
    </View>
  )
}
