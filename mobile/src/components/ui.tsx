/**
 * Базовые компоненты: то, из чего собраны все экраны.
 *
 * Правила полевого интерфейса, зашитые в компоненты, а не в голову верстальщика:
 *  - тач-зона ≥ 48pt, у основных действий 56pt (перчатки);
 *  - цифры табличные, чтобы колонки не «плясали» при вводе;
 *  - любой степпер имеет долгое нажатие для ускоренного набора;
 *  - строка склада свайпается для удаления (без мелких крестиков).
 */

import React, { useCallback, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { Swipeable } from 'react-native-gesture-handler'
import { LinearGradient } from 'expo-linear-gradient'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Glass, GLASS_DARK } from './Glass.tsx'
import { DesignIcon } from './DesignIcon.tsx'
import type { DesignIconName } from '../theme/designIcons.ts'
import { PILL_RADIUS, type Theme } from '../theme/index.ts'
import type { Risk } from '../model.ts'

/* ==========================================================================
   ТЕКСТ
   ========================================================================== */

export interface TxtProps {
  children: React.ReactNode
  size?: 'xs' | 's' | 'm' | 'l' | 'xl' | 'xxl'
  dim?: boolean
  mute?: boolean
  bold?: boolean
  mono?: boolean
  color?: string
  style?: StyleProp<TextStyle>
  numberOfLines?: number
}

/** Текст с токенами темы. */
export function Txt({ children, size = 'm', dim, mute, bold, mono, color, style, numberOfLines }: TxtProps) {
  const theme = useTheme()
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        {
          fontSize: theme.font.sizes[size],
          color: color ?? (mute ? theme.colors.textMute : dim ? theme.colors.textDim : theme.colors.text),
          fontWeight: bold ? '700' : '400',
          fontFamily: mono ? theme.font.mono : theme.font.body,
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
    >
      {children}
    </Text>
  )
}

/* ==========================================================================
   КНОПКА
   ========================================================================== */

export type ButtonTone = 'default' | 'accent' | 'good' | 'danger' | 'ghost'

export interface BtnProps {
  title: string
  onPress: () => void
  tone?: ButtonTone
  disabled?: boolean
  busy?: boolean
  size?: 's' | 'm' | 'l'
  icon?: string
  /** Иконка из набора lucide. Предпочтительнее текстового `icon`. */
  iconName?: IconName
  /** Иконка из макета Figma (SVG). */
  designIcon?: DesignIconName
  full?: boolean
  accessibilityHint?: string
  testID?: string
}

/** Кнопка с гарантированной тач-зоной под перчатки. */
export function Btn({
  title,
  onPress,
  tone = 'default',
  disabled,
  busy,
  size = 'm',
  icon,
  iconName,
  designIcon,
  full,
  accessibilityHint,
  testID,
}: BtnProps) {
  const theme = useTheme()
  const s = size === 's' ? theme.touch.min - 4 : size === 'l' ? theme.touch.comfy + 4 : theme.touch.comfy
  const accent = theme.colors.accent
  const fg =
    tone === 'accent' ? theme.colors.onAccent : tone === 'ghost' ? theme.colors.textDim : theme.colors.text

  // В макете кнопки — синий градиент (#59A7FF → #0078FF). Остальные тона —
  // тёмное стекло с размытием.
  const isGradient = tone === 'accent' || tone === 'good' || tone === 'danger'
  const gradientColors: readonly [string, string] =
    tone === 'good'
      ? ['#8fff6d', '#3fa95a']
      : tone === 'danger'
        ? ['#ff8a7a', '#d94a3a']
        : ['#59a7ff', '#0078ff']

  const innerStyle = {
    minHeight: s,
    paddingHorizontal: theme.spacing(4),
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: theme.spacing(2),
  }

  const content = (
    <>
      {busy ? <ActivityIndicator color={fg} size="small" /> : null}
      {designIcon && !busy ? (
        <DesignIcon name={designIcon} size={size === 's' ? 16 : 18} color={fg} />
      ) : iconName && !busy ? (
        <Icon name={iconName} size={size === 's' ? 16 : 18} color={fg} />
      ) : icon && !busy ? (
        <Text style={{ fontSize: theme.font.sizes.l, color: fg }}>{icon}</Text>
      ) : null}
      <Text style={{ color: fg, fontSize: theme.font.sizes.m, fontWeight: '600' }}>{title}</Text>
    </>
  )

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        {
          opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
          alignSelf: full ? 'stretch' : 'flex-start',
        },
      ]}
    >
      {isGradient ? (
        <LinearGradient
          colors={gradientColors}
          start={{ x: 0, y: 1 }}
          end={{ x: 1, y: 0 }}
          style={{
            ...innerStyle,
            borderRadius: theme.radius.s,
            borderWidth: 1,
            borderColor: tone === 'accent' ? accent : 'transparent',
          }}
        >
          {content}
        </LinearGradient>
      ) : (
        <Glass
          radius={theme.radius.s}
          tint={tone === 'ghost' ? 'transparent' : GLASS_DARK}
          stroke={tone === 'ghost' ? theme.colors.border : undefined}
          style={innerStyle}
        >
          {content}
        </Glass>
      )}
    </Pressable>
  )
}

/* ==========================================================================
   ЧИП
   ========================================================================== */

export function Chip({
  label,
  active,
  onPress,
  color,
  count,
}: {
  label: string
  active?: boolean
  onPress?: () => void
  color?: string
  count?: number
}) {
  const theme = useTheme()
  const c = color ?? theme.colors.accent
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={{ opacity: 1 }}
    >
      {/* Капсула из макета: тёмное стекло с размытием; активная подкрашена
          цветом фильтра. */}
      <Glass
        radius={PILL_RADIUS}
        tint={active ? `${c}33` : GLASS_DARK}
        stroke={active ? c : theme.colors.border}
        style={{
          minHeight: theme.touch.min - 8,
          paddingHorizontal: theme.spacing(4),
          paddingVertical: theme.spacing(1),
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing(2),
        }}
      >
        {color ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} /> : null}
        <Txt size="s" color={active ? c : theme.colors.textDim} bold={active}>
          {label}
        </Txt>
        {count !== undefined ? (
          <Txt size="xs" mute>
            {count}
          </Txt>
        ) : null}
      </Glass>
    </Pressable>
  )
}

/* ==========================================================================
   СТЕППЕР
   ========================================================================== */

export interface StepperProps {
  value: number
  onChange: (next: number) => void
  /** Шаг обычного нажатия. */
  step?: number
  min?: number
  max?: number
  disabled?: boolean
  /** Подпись единицы: «шт», «кг». */
  unit?: string
}

/**
 * Степпер «−/+» с ускорением по долгому нажатию.
 *
 * Долгое нажатие удваивает шаг каждые 400 мс до 100 — так агент набирает
 * 500 единиц, не тыкая в плюс полсотни раз.
 */
export function Stepper({ value, onChange, step = 1, min = 0, max = 999_999, disabled, unit }: StepperProps) {
  const theme = useTheme()
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const current = useRef(step)

  const clamp = useCallback((n: number) => Math.max(min, Math.min(max, Math.trunc(n))), [min, max])

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current)
    timer.current = null
    current.current = step
  }, [step])

  const start = useCallback(
    (dir: 1 | -1) => {
      if (disabled) return
      onChange(clamp(value + dir * step))
      current.current = step
      timer.current = setInterval(() => {
        current.current = Math.min(100, current.current * 2)
        onChange(clamp(value + dir * current.current))
      }, 400)
    },
    [disabled, onChange, value, step, clamp]
  )

  const side = (dir: 1 | -1, label: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPressIn={() => start(dir)}
      onPressOut={stop}
      onLongPress={() => undefined}
      style={{
        width: theme.touch.comfy,
        height: theme.touch.comfy,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.panelAlt,
        borderRadius: theme.radius.s,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={{ fontSize: theme.font.sizes.xl, color: theme.colors.text, fontWeight: '700' }}>
        {dir > 0 ? '+' : '−'}
      </Text>
    </Pressable>
  )

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
      {side(-1, 'Уменьшить')}
      <View style={{ minWidth: 84, alignItems: 'center' }}>
        <TextInput
          value={String(value)}
          onChangeText={(text) => {
            const n = Number(text.replace(/[^\d]/g, ''))
            onChange(clamp(Number.isFinite(n) ? n : min))
          }}
          keyboardType="number-pad"
          selectTextOnFocus
          editable={!disabled}
          accessibilityLabel="Количество"
          style={{
            minHeight: theme.touch.comfy,
            minWidth: 84,
            textAlign: 'center',
            color: theme.colors.text,
            fontSize: theme.font.sizes.l,
            fontWeight: '700',
            fontVariant: ['tabular-nums'],
            backgroundColor: theme.colors.panel,
            borderRadius: theme.radius.s,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        />
        {unit ? (
          <Txt size="xs" mute>
            {unit}
          </Txt>
        ) : null}
      </View>
      {side(1, 'Увеличить')}
    </View>
  )
}

/* ==========================================================================
   СТАТУС-БАННЕР
   ========================================================================== */

export type BannerTone = 'info' | 'success' | 'warn' | 'error'

/** Полоса уведомления над контентом. */
export function Banner({
  text,
  tone = 'info',
  onClose,
}: {
  text: string
  tone?: BannerTone
  onClose?: () => void
}) {
  const theme = useTheme()
  const color =
    tone === 'error'
      ? theme.colors.danger
      : tone === 'warn'
        ? theme.colors.warn
        : tone === 'success'
          ? theme.colors.good
          : theme.colors.info
  return (
    <Pressable
      accessibilityRole="alert"
      accessibilityLabel={text}
      onPress={onClose}
      style={{
        backgroundColor: `${color}22`,
        borderLeftWidth: 4,
        borderLeftColor: color,
        paddingVertical: theme.spacing(3),
        paddingHorizontal: theme.spacing(4),
        borderRadius: theme.radius.s,
        marginHorizontal: theme.spacing(4),
        marginBottom: theme.spacing(2),
      }}
    >
      <Txt size="s" color={color}>
        {text}
      </Txt>
    </Pressable>
  )
}

/* ==========================================================================
   СТРОКА СКЛАДА СО СВАЙПОМ
   ========================================================================== */

export interface SwipeRowProps {
  children: React.ReactNode
  onDelete?: () => void
  onHide?: () => void
  deleteLabel?: string
  hideLabel?: string
}

/** Строка со свайпом вправо: удалить / скрыть. Без мелких кнопок. */
export function SwipeRow({ children, onDelete, onHide, deleteLabel, hideLabel }: SwipeRowProps) {
  const theme = useTheme()
  const t = useT()

  const actions = (
    <View style={{ flexDirection: 'row', height: '100%' }}>
      {onHide ? (
        <Pressable
          onPress={onHide}
          accessibilityRole="button"
          style={{
            width: 96,
            backgroundColor: theme.colors.panelAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Txt size="s" dim>
            {hideLabel ?? t('action.edit')}
          </Txt>
        </Pressable>
      ) : null}
      {onDelete ? (
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          style={{
            width: 96,
            backgroundColor: theme.colors.danger,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Txt size="s" color={theme.colors.text} bold>
            {deleteLabel ?? t('action.delete')}
          </Txt>
        </Pressable>
      ) : null}
    </View>
  )

  return (
    <Swipeable renderRightActions={() => actions} overshootRight={false}>
      {children}
    </Swipeable>
  )
}

/* ==========================================================================
   ПУСТОЕ СОСТОЯНИЕ
   ========================================================================== */

export function Empty({ text, icon = 'package' }: { text: string; icon?: IconName }) {
  const theme = useTheme()
  return (
    <View style={{ padding: theme.spacing(8), alignItems: 'center', gap: theme.spacing(3) }}>
      {/* Круглая подложка вместо эмодзи: символ «пусто» выглядит как часть
          интерфейса, а не как случайный глиф из системного шрифта. */}
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: theme.colors.panel,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={28} color={theme.colors.textMute} />
      </View>
      <Txt dim style={{ textAlign: 'center' }}>
        {text}
      </Txt>
    </View>
  )
}

/* ==========================================================================
   СТАТИСТИКА
   ========================================================================== */

export function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        // flex:1 без minWidth: три блока делят ширину экрана поровну.
        // Фиксированный minWidth выталкивал третий блок за границу экрана.
        flex: 1,
        minWidth: 0,
        paddingVertical: theme.spacing(3),
        paddingHorizontal: theme.spacing(3),
        borderRadius: theme.radius.l,
        backgroundColor: theme.colors.panel,
        gap: 4,
      }}
    >
      <Txt size="xs" mute numberOfLines={2} style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
        {label}
      </Txt>
      {/* Крупное значение: главный носитель смысла на карточке. */}
      <Txt size="xl" bold color={tone} numberOfLines={1}>
        {value}
      </Txt>
      {hint ? (
        <Txt size="xs" mute numberOfLines={2}>
          {hint}
        </Txt>
      ) : null}
    </View>
  )
}

/* ==========================================================================
   БЕЙДЖ РИСКА
   ========================================================================== */

/** Метка риска: цвет + слово, а не только цвет (доступность). */
export function RiskBadge({ risk }: { risk: Risk }) {
  const theme = useTheme()
  const t = useT()
  const color = risk === 'relic' ? theme.colors.relic : risk === 'gray' ? theme.colors.gray : theme.colors.textDim
  return (
    <View
      style={{
        paddingHorizontal: theme.spacing(2),
        paddingVertical: 2,
        borderRadius: theme.radius.s,
        borderWidth: 1,
        borderColor: `${color}66`,
        backgroundColor: `${color}18`,
        alignSelf: 'flex-start',
      }}
    >
      <Txt size="xs" color={color} bold>
        {t(`risk.${risk}`)}
      </Txt>
    </View>
  )
}

/* ==========================================================================
   ЗАГОЛОВОК ЭКРАНА
   ========================================================================== */

export function ScreenHeader({
  title,
  subtitle,
  right,
}: {
  title: string
  subtitle?: string
  right?: React.ReactNode
}) {
  const theme = useTheme()
  // Верхний inset: без него заголовок уезжает под строку состояния Android
  // (часы, батарея) — на скриншоте это выглядело как «Каталог» под часами.
  const insets = useSafeAreaInsets()
  return (
    <View
      style={{
        paddingHorizontal: theme.spacing(4),
        paddingTop: insets.top + theme.spacing(2),
        paddingBottom: theme.spacing(2),
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing(3),
      }}
    >
      <View style={{ flex: 1 }}>
        {/* В макете заголовок — 32px, но длинные названия («Склад фракции»)
            на узком экране не влезают: для них кегль меньше. */}
        <Txt size={title.length > 12 ? 'xl' : 'xxl'} bold numberOfLines={1}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt size="s" mute>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right}
    </View>
  )
}

/* ==========================================================================
   ПОИСК
   ========================================================================== */

/** Поле поиска с debounce (ввод в перчатках — медленный и с ошибками). */
export function SearchBox({
  value,
  onChange,
  placeholder,
  debounceMs = 180,
}: {
  value: string
  onChange: (q: string) => void
  placeholder: string
  debounceMs?: number
}) {
  const theme = useTheme()
  const [local, setLocal] = useState(value)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const change = (text: string) => {
    setLocal(text)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => onChange(text), debounceMs)
  }

  return (
    <Glass
      radius={PILL_RADIUS}
      tint={GLASS_DARK}
      stroke={theme.colors.border}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing(4),
        marginHorizontal: theme.spacing(4),
        marginBottom: theme.spacing(2),
        minHeight: theme.touch.comfy,
      }}
    >
      <DesignIcon name="search" size={18} color={theme.colors.textMute} />
      <TextInput
        value={local}
        onChangeText={change}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textMute}
        accessibilityLabel={placeholder}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={{
          flex: 1,
          color: theme.colors.text,
          fontSize: theme.font.sizes.m,
          minHeight: theme.touch.comfy,
        }}
      />
      {local ? (
        <Pressable onPress={() => change('')} accessibilityLabel="Очистить поиск" hitSlop={12}>
          <Icon name="close" size={18} color={theme.colors.textMute} />
        </Pressable>
      ) : null}
    </Glass>
  )
}

/* ==========================================================================
   КАРТОЧКА (контейнер)
   ========================================================================== */

export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme()
  return (
    // Стекло из макета: полупрозрачная заливка + размытие фона.
    <Glass radius={theme.radius.l} style={[{ padding: theme.spacing(4) }, style]}>
      {children}
    </Glass>
  )
}

/** Разделитель строк. */
export function Divider() {
  const theme = useTheme()
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.borderSoft }} />
}

/** Пульсирующая точка индикатора сети. */
export function PulseDot({ color }: { color: string }) {
  const anim = useRef(new Animated.Value(0.4)).current
  React.useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0.4, duration: 900, useNativeDriver: true }),
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [anim])
  return <Animated.View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, opacity: anim }} />
}

export type { Theme }
