/**
 * Фон приложения — как в макете Figma.
 *
 * Макет задаёт фон так: чёрный холст и несколько овалов с радиальным
 * градиентом (#59A7FF → #0078FF и #FFFFFF → #74B6FF), размытых на 200px.
 * В статике это мягкое свечение. В приложении пятна медленно плывут и
 * «дышат» — фон живой, а не застывшая картинка.
 *
 * Почему не `blur(200px)`, как в CSS: в React Native нет фильтра размытия
 * для слоя. Тот же вид даёт радиальный градиент, затухающий в прозрачность:
 * визуально это тот же ореол, но дёшево для GPU и работает на всех
 * телефонах.
 *
 * Анимация на встроенном `Animated`, а не на Reanimated: драйвер нативный
 * (трансформации и прозрачность), лишняя зависимость в рантайме не нужна.
 */

import { useEffect, useRef } from 'react'
import { Animated, Easing, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { useTheme } from '../theme/ThemeProvider.tsx'

const BLUE = ['#59A7FF', '#0078FF'] as const
const ICE = ['#FFFFFF', '#74B6FF'] as const

interface GlowProps {
  id: string
  size: number
  x: number
  y: number
  colors: readonly [string, string]
  opacity: number
  /** Длительность цикла «дыхания», мс. */
  duration: number
  /** Амплитуда дрейфа, px. */
  drift: { x: number; y: number }
  /** Задержка старта, мс. */
  delay?: number
}

/**
 * Одно световое пятно.
 *
 * Двигается по медленному циклу и слегка меняет размер — вместе пятна
 * дают ощущение живого градиента, а не статичной подложки.
 */
function Glow({ id, size, x, y, colors, opacity, duration, drift, delay = 0 }: GlowProps) {
  const t = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, {
          toValue: 1,
          duration,
          // Задержка старта — свойством тайминга, а не Animated.delay:
          // delay создаёт JS-анимацию, и в одной последовательности с
          // нативным драйвером она молча не запускается.
          delay,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(t, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [delay, duration, t])

  const transform = [
    { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, drift.x] }) },
    { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, drift.y] }) },
    // Заметнее «дыхание»: разница в 12% на размытом пятне почти не видна.
    { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.25] }) },
  ]

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.glow, { width: size, height: size, left: x, top: y, opacity, transform }]}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={colors[0]} stopOpacity={1} />
            <Stop offset="45%" stopColor={colors[1]} stopOpacity={0.55} />
            <Stop offset="100%" stopColor={colors[1]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  )
}

export interface ScreenBgProps {
  children: React.ReactNode
  style?: StyleProp<ViewStyle>
}

export function ScreenBg({ children, style }: ScreenBgProps) {
  const theme = useTheme()
  const { width, height } = useWindowDimensions()

  // Размеры пятен — от короткой стороны: на планшете они не должны
  // превращаться в огромные кляксы, на телефоне — в точки.
  const unit = Math.min(width, height)
  const dark = theme.mode === 'dark'

  return (
    <View style={[{ flex: 1, backgroundColor: theme.colors.bg }, style]}>
      {/* Раскладка пятен — как в макете 466×990, но в процентах экрана:
          композиция сохраняется на любой диагонали. */}
      <Glow
        id="glow-tr"
        size={unit * 0.75}
        x={width * 0.48}
        y={-unit * 0.08}
        colors={BLUE}
        opacity={dark ? 0.34 : 0.16}
        duration={6000}
        drift={{ x: -unit * 0.22, y: unit * 0.18 }}
      />
      <Glow
        id="glow-left"
        size={unit * 0.68}
        x={-unit * 0.12}
        y={height * 0.14}
        colors={BLUE}
        opacity={dark ? 0.24 : 0.12}
        duration={7000}
        drift={{ x: unit * 0.24, y: -unit * 0.16 }}
        delay={800}
      />
      <Glow
        id="glow-top"
        size={unit * 0.6}
        x={width * 0.02}
        y={-unit * 0.14}
        colors={ICE}
        opacity={dark ? 0.12 : 0.06}
        duration={8000}
        drift={{ x: unit * 0.18, y: unit * 0.2 }}
        delay={1500}
      />
      <Glow
        id="glow-bottom"
        size={unit * 0.52}
        x={width * 0.52}
        y={height * 0.56}
        colors={BLUE}
        opacity={dark ? 0.2 : 0.1}
        duration={6500}
        drift={{ x: -unit * 0.2, y: -unit * 0.18 }}
        delay={400}
      />
      {/* Лёгкое затемнение поверх пятен: иначе свечение съедает контраст
          текста и заголовок выглядит засвеченным. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.bg, opacity: dark ? 0.25 : 0.1 }]} />
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
})
