/**
 * Фирменный стиль «Реестра Кооперата».
 *
 * Палитра взята из веб-версии (css/styles.css) и переработана под полевые
 * условия: перчатки, яркое солнце, слабая связь. Правила, которые нельзя
 * нарушать:
 *
 *  - тёмная тема по умолчанию, светлая — для солнца Пустошей;
 *  - минимальный тач-таргет 48×48 (перчатки), лучше 56;
 *  - контраст основного текста ≥ 7:1 (WCAG AAA) — экран на солнце;
 *  - акцент «гайка» только для действий и цен, не для фона;
 *  - цифры табличные, чтобы колонки склада не «плясали».
 */

/** Режим темы. */
export type ThemeMode = 'dark' | 'light'

/** Акцент: гайка (по умолчанию) или альтернативы для складов. */
export type AccentName = 'gayka' | 'eden' | 'rust'

/** Токены темы. */
export interface Theme {
  mode: ThemeMode
  colors: {
    bg: string
    panel: string
    panelAlt: string
    border: string
    borderSoft: string
    text: string
    textDim: string
    textMute: string
    accent: string
    accentDim: string
    onAccent: string
    good: string
    warn: string
    danger: string
    info: string
    relic: string
    gray: string
    /** Фон печати/экспорта — всегда светлый, документ не должен быть тёмным. */
    paper: string
    ink: string
  }
  radius: { s: number; m: number; l: number; xl: number }
  /** Тач-таргеты под перчатки. */
  touch: { min: number; comfy: number }
  spacing: (n: number) => number
  font: { body: string; mono: string; sizes: { xs: number; s: number; m: number; l: number; xl: number; xxl: number } }
}

const ACCENTS: Record<AccentName, { dark: string; darkDim: string; on: string; light: string; lightDim: string }> = {
  gayka: { dark: '#ffc465', darkDim: '#8a6a10', on: '#1a1206', light: '#a8720a', lightDim: '#f0d9a8' },
  eden: { dark: '#72dcc0', darkDim: '#1f6b5c', on: '#06211c', light: '#0d7a63', lightDim: '#c9efe4' },
  rust: { dark: '#e8926b', darkDim: '#8a4a2c', on: '#1f0e06', light: '#a8461f', lightDim: '#f6d8c9' },
}

/** Тёмная тема — основная. Контраст текста к фону ≈ 13:1. */
export const darkTheme: Theme = {
  mode: 'dark',
  colors: {
    bg: '#10171b',
    panel: '#1b272e',
    panelAlt: '#16222a',
    border: '#2c3d46',
    borderSoft: '#22303a',
    text: '#eef4f3',
    textDim: '#a9bcc0',
    textMute: '#7b8f95',
    accent: ACCENTS.gayka.dark,
    accentDim: ACCENTS.gayka.darkDim,
    onAccent: ACCENTS.gayka.on,
    good: '#6fd08c',
    warn: '#ffc465',
    danger: '#ff7a6b',
    info: '#6fb8e8',
    relic: '#d9a6ff',
    gray: '#9aa7ad',
    paper: '#f3f6f5',
    ink: '#10171b',
  },
  // Крупные скругления: карточки читаются как отдельные поверхности, а не
  // как строки таблицы. Соответствует современным мобильным макетам.
  radius: { s: 10, m: 16, l: 22, xl: 28 },
  touch: { min: 48, comfy: 56 },
  spacing: (n: number) => n * 4,
  font: {
    body: 'System',
    mono: 'monospace',
    // Крупнее базовая шкала: числа на карточках должны читаться издалека.
    sizes: { xs: 11, s: 13, m: 15, l: 19, xl: 24, xxl: 34 },
  },
}

/** Светлая тема: «яркое солнце Пустошей». Тот же макет, другой контраст. */
export const lightTheme: Theme = {
  mode: 'light',
  colors: {
    bg: '#f3f6f5',
    panel: '#ffffff',
    panelAlt: '#eaf0ef',
    border: '#c4d2d0',
    borderSoft: '#d8e2e0',
    text: '#10171b',
    textDim: '#41565c',
    textMute: '#6b8188',
    accent: ACCENTS.gayka.light,
    accentDim: ACCENTS.gayka.lightDim,
    onAccent: '#ffffff',
    good: '#1f7a44',
    warn: '#a8720a',
    danger: '#b3261a',
    info: '#1f5f96',
    relic: '#6b2fa8',
    gray: '#54666c',
    paper: '#ffffff',
    ink: '#10171b',
  },
  radius: { s: 10, m: 16, l: 22, xl: 28 },
  touch: { min: 48, comfy: 56 },
  spacing: (n: number) => n * 4,
  font: {
    body: 'System',
    mono: 'monospace',
    sizes: { xs: 11, s: 13, m: 15, l: 19, xl: 24, xxl: 34 },
  },
}

/** Собирает тему по режиму и акценту. */
export function makeTheme(mode: ThemeMode, accent: AccentName = 'gayka'): Theme {
  const base = mode === 'dark' ? darkTheme : lightTheme
  const a = ACCENTS[accent]
  return {
    ...base,
    colors: {
      ...base.colors,
      accent: mode === 'dark' ? a.dark : a.light,
      accentDim: mode === 'dark' ? a.darkDim : a.lightDim,
      onAccent: mode === 'dark' ? a.on : '#ffffff',
    },
  }
}

/** Цвет риска — общий для карточек, чипов и печати. */
export function riskColor(theme: Theme, risk: 'normal' | 'gray' | 'relic'): string {
  return risk === 'relic' ? theme.colors.relic : risk === 'gray' ? theme.colors.gray : theme.colors.textDim
}

/** Цвет редкости из прайса сайта. */
export function tierColor(tier: string): string {
  switch (tier) {
    case 'junk':
      return '#8b96a3'
    case 'common':
      return '#6fb36b'
    case 'uncommon':
      return '#4f9fd4'
    case 'rare':
      return '#9b6cd8'
    case 'legendary':
      return '#d4a017'
    case 'vanilla':
      return '#57a15d'
    default:
      return '#6f7681'
  }
}

/** Доступность: увеличенный шрифт для слабого зрения / яркого солнца. */
export function scaleFont(theme: Theme, factor: number): Theme {
  const f = Math.max(1, Math.min(1.6, factor))
  return {
    ...theme,
    font: {
      ...theme.font,
      sizes: Object.fromEntries(
        Object.entries(theme.font.sizes).map(([k, v]) => [k, Math.round(v * f)])
      ) as Theme['font']['sizes'],
    },
  }
}
