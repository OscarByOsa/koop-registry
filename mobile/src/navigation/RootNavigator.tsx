/**
 * Навигация: 6 нижних вкладок + стек поверх.
 *
 * Шесть вкладок в таб-баре на телефоне — тесно, поэтому:
 *  - подписи короткие, иконки крупные, зона нажатия не меньше 48pt;
 *  - на планшете таб-бар становится выше (складской учёт ведут на столе);
 *  - второстепенные экраны (реликвии, аудит, настройки) живут в стеке, чтобы
 *    не отнимать место у шести главных.
 *
 * Вкладки, недоступные роли, скрываются, а не блокируются: меньше шума.
 */

import { Platform, StyleSheet, View } from 'react-native'
import { NavigationContainer, type LinkingOptions } from '@react-navigation/native'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { LinearGradient } from 'expo-linear-gradient'
import { DesignIcon } from '../components/DesignIcon.tsx'
import type { DesignIconName } from '../theme/designIcons.ts'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { useStore } from '../store/useStore.ts'
import { visibleTabs } from '../store/state.ts'

import { CatalogScreen } from '../screens/CatalogScreen.tsx'
import { AutoScreen } from '../screens/AutoScreen.tsx'
import { CraftScreen } from '../screens/CraftScreen.tsx'
import { ArmorScreen } from '../screens/ArmorScreen.tsx'
import { FactionScreen } from '../screens/FactionScreen.tsx'
import { AgentsScreen } from '../screens/AgentsScreen.tsx'
import { ResourceCardScreen } from '../screens/ResourceCardScreen.tsx'
import { EditResourceScreen } from '../screens/EditResourceScreen.tsx'
import { PickResourceScreen } from '../screens/PickResourceScreen.tsx'
import { SyncScreen } from '../screens/SyncScreen.tsx'
import { RelicsScreen } from '../screens/RelicsScreen.tsx'
import { AuditScreen } from '../screens/AuditScreen.tsx'
import { SettingsScreen } from '../screens/SettingsScreen.tsx'
import { DeficitScreen } from '../screens/DeficitScreen.tsx'
import { ShadowScreen } from '../screens/ShadowScreen.tsx'
import { ScannerScreen } from '../screens/ScannerScreen.tsx'
import { OnboardingScreen } from '../screens/OnboardingScreen.tsx'

/** Параметры стека. */
export type RootStackParamList = {
  Tabs: undefined
  Onboarding: undefined
  ResourceCard: { id: string }
  EditResource: { id: string }
  PickResource: { owner: string }
  RelicCard: { id: string }
  AgentStock: { agentId: string }
  Relics: undefined
  Audit: undefined
  Settings: undefined
  Sync: undefined
  Deficit: undefined
  Shadow: undefined
  Scanner: undefined
}

export type TabParamList = {
  Catalog: undefined
  Auto: undefined
  Craft: undefined
  Armor: undefined
  Faction: undefined
  Agents: undefined
}

const Tab = createBottomTabNavigator<TabParamList>()
const Stack = createNativeStackNavigator<RootStackParamList>()

/** Иконки вкладок — SVG из макета Figma (не lucide). */
const ICONS: Record<keyof TabParamList, DesignIconName> = {
  Catalog: 'catalog',
  Auto: 'auto',
  Craft: 'craft',
  Armor: 'armor',
  Faction: 'faction',
  Agents: 'agents',
}

function Tabs() {
  const theme = useTheme()
  const t = useT()
  const role = useStore((s) => s.settings.role)
  const { width } = useWindowDimensions()
  // Нижний inset: на телефонах с жестовой навигацией системная полоса
  // перекрывает подписи вкладок, если её не учесть в высоте таб-бара.
  const insets = useSafeAreaInsets()
  const isTablet = width >= 768
  const allowed = visibleTabs(role)

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMute,
        tabBarStyle: {
          // Бар из макета: не панель, а градиентная дымка от прозрачного
          // к чёрному с размытием. Рамки сверху нет.
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          elevation: 0,
          // Высота как в макете (167 px при ширине 466), но без лишнего
          // воздуха: градиент должен начинаться над иконками, а не занимать
          // пол-экрана.
          height: (isTablet ? 96 : 84) + insets.bottom,
          paddingBottom: insets.bottom + (isTablet ? 8 : 4),
          paddingTop: isTablet ? 26 : 22,
        },
        // Дымка: только градиент в чёрный. Размытие из макета (18.8 px)
        // на телефоне даёт видимую серую полосу с резкой границей, поэтому
        // оставили чистый градиент — контент так же растворяется внизу.
        tabBarBackground: () => (
          <View style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={
                theme.mode === 'dark'
                  ? ['rgba(0,0,0,0)', 'rgba(0,0,0,1)']
                  : ['rgba(243,246,245,0)', 'rgba(243,246,245,1)']
              }
              style={StyleSheet.absoluteFill}
            />
          </View>
        ),
        tabBarLabelStyle: {
          // В макете подпись — 10 px при ширине 466, то есть мелкая.
          fontSize: isTablet ? 10 : 8,
          // В макете подпись тонкая, без жирности.
          fontWeight: '400',
          // Не даём React Navigation добавить лишние отступы под подпись.
          marginTop: 2,
          marginBottom: 0,
        },
        // Подпись не переносится: одна строка, при нехватке — многоточие.
        tabBarLabelPosition: 'below-icon',
        tabBarAllowFontScaling: false,
        tabBarIcon: ({ color }) => (
          <DesignIcon
            name={ICONS[route.name as keyof TabParamList] ?? 'catalog'}
            size={isTablet ? 21 : 18}
            color={color}
          />
        ),
        tabBarItemStyle: { minHeight: theme.touch.min },
      })}
    >
      {allowed.includes('catalog') && (
        <Tab.Screen name="Catalog" component={CatalogScreen} options={{ title: t('tab.catalog') }} />
      )}
      {allowed.includes('auto') && (
        <Tab.Screen name="Auto" component={AutoScreen} options={{ title: t('tab.auto') }} />
      )}
      {allowed.includes('craft') && (
        <Tab.Screen name="Craft" component={CraftScreen} options={{ title: t('tab.craft') }} />
      )}
      {allowed.includes('armor') && (
        <Tab.Screen name="Armor" component={ArmorScreen} options={{ title: t('tab.armor') }} />
      )}
      {/* Порядок вкладок — как в макете: Агенты перед Фракцией. */}
      {allowed.includes('agents') && (
        <Tab.Screen name="Agents" component={AgentsScreen} options={{ title: t('tab.agents') }} />
      )}
      {allowed.includes('faction') && (
        <Tab.Screen name="Faction" component={FactionScreen} options={{ title: t('tab.faction') }} />
      )}
    </Tab.Navigator>
  )
}

/** Ссылки для QR и внешних вызовов (koop://). */
const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['koop://'],
  config: {
    screens: {
      Tabs: '',
      ResourceCard: 'resource/:id',
      RelicCard: 'relic/:id',
      AgentStock: 'agent/:agentId',
      Relics: 'relics',
      Audit: 'audit',
      Settings: 'settings',
      Deficit: 'deficit',
      Scanner: 'scan',
    },
  },
}

export function RootNavigator() {
  const theme = useTheme()

  return (
    <NavigationContainer
      linking={linking}
      theme={{
        dark: theme.mode === 'dark',
        colors: {
          primary: theme.colors.accent,
          // Прозрачный фон навигатора: под ним рисуется градиент из App.tsx.
          background: 'transparent',
          card: theme.colors.panel,
          text: theme.colors.text,
          border: theme.colors.border,
          notification: theme.colors.accent,
        },
        fonts: {
          regular: { fontFamily: theme.font.body, fontWeight: '400' },
          medium: { fontFamily: theme.font.body, fontWeight: '500' },
          bold: { fontFamily: theme.font.body, fontWeight: '700' },
          heavy: { fontFamily: theme.font.body, fontWeight: '900' },
        },
      }}
    >
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.panel },
          headerTintColor: theme.colors.text,
          headerTitleStyle: { fontFamily: theme.font.body, fontWeight: '700' },
          contentStyle: { backgroundColor: 'transparent' },
          animation: Platform.OS === 'android' ? 'slide_from_right' : 'default',
        }}
      >
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
        <Stack.Screen name="ResourceCard" component={ResourceCardScreen} options={{ title: 'Ресурс' }} />
        <Stack.Screen name="EditResource" component={EditResourceScreen} options={{ title: 'Правка' }} />
        <Stack.Screen name="PickResource" component={PickResourceScreen} options={{ title: 'Добавить' }} />
        <Stack.Screen name="Sync" component={SyncScreen} options={{ title: 'Синхронизация' }} />
        <Stack.Screen name="RelicCard" component={ResourceCardScreen} options={{ title: 'Реликвия' }} />
        <Stack.Screen name="AgentStock" component={AgentsScreen} options={{ title: 'Склад агента' }} />
        <Stack.Screen name="Relics" component={RelicsScreen} options={{ title: 'Реестр реликвий' }} />
        <Stack.Screen name="Audit" component={AuditScreen} options={{ title: 'История изменений' }} />
        <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Настройки' }} />
        <Stack.Screen name="Deficit" component={DeficitScreen} options={{ title: 'Дефицит' }} />
        <Stack.Screen name="Shadow" component={ShadowScreen} options={{ title: 'Теневой журнал' }} />
        <Stack.Screen name="Scanner" component={ScannerScreen} options={{ title: 'Сканер QR' }} />
      </Stack.Navigator>
    </NavigationContainer>
  )
}

/** Отступ для шапок экранов. */
export function HeaderSpacer() {
  return <View style={{ width: 8 }} />
}
