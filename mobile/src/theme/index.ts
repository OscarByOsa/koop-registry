/**
 * Фирменный стиль «Реестра Кооперата» — редизайн по макетам Figma.
 *
 * Что изменилось относительно прошлой версии:
 *
 *  - **Синий акцент вместо золотого.** Макет «Реестр Фракции Кооператы»
 *    построен на синих кнопках (#0078ff / #59a7ff) и сине-фиолетовом
 *    градиенте фона.
 *  - **Цвет редкости — часть системы, а не случайный оттенок.** В макете
 *    строки каталога подкрашены градиентом от чёрного к цвету редкости
 *    (hlam — серый, common — зелёный, rare — оранжевый, relic — фиолетовый).
 *  - **Пилюли.** Фильтры и переключатели — скруглённые капсулы (радиус 50),
 *    а не прямоугольные чипы.
 *  - **Крупные заголовки.** «Каталог» в макете — 32 px, а не 24.
 *
 * Прежние правила остаются: тач-таргет ≥ 48, контраст текста ≥ 7:1,
 * табличные цифры, тёмная тема по умолчанию.
 */

/** Режим темы. */
export type ThemeMode = 'dark' | 'light'

/** Акцент: синий (по умолчанию), бирюза, медь. */
export type AccentName = 'gayka' | 'eden' | 'rust'

/** Цвета редкости — из макета каталога. */
export interface RarityColors {
  /** Хлам / обычный мусор. */
  hlam: string
  /** Распространённое. */
  common: string
  /** Редкое. */
  rare: string
  /** Реликвия. */
  relic: string
}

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
  /** Цвета по редкости ресурса — для полос слева и подложек строк. */
  rarity: RarityColors
  radius: { s: number; m: number; l: number; xl: number }
  /** Тач-таргеты под перчатки. */
  touch: { min: number; comfy: number }
  spacing: (n: number) => number
  font: { body: string; mono: string; sizes: { xs: number; s: number; m: number; l: number; xl: number; xxl: number } }
}

const ACCENTS: Record<AccentName, { dark: string; darkDim: string; on: string; light: string; lightDim: string }> = {
  // Синий — акцент нового макета (#59A7FF / #0078FF).
  gayka: { dark: '#59a7ff', darkDim: '#0078ff', on: '#ffffff', light: '#0a63c9', lightDim: '#cfe3ff' },
  // Бирюза — альтернативный для складов.
  eden: { dark: '#72dcc0', darkDim: '#1f6b5c', on: '#06211c', light: '#0d7a63', lightDim: '#c9efe4' },
  // Медь — третья тема акцента.
  rust: { dark: '#e8926b', darkDim: '#8a4a2c', on: '#1f0e06', light: '#a8461f', lightDim: '#f6d8c9' },
}

/** Тёмная тема — основная. */
export const darkTheme: Theme = {
  mode: 'dark',
  colors: {
    // Макет: чёрный холст, поверх — синие пятна. Панели полупрозрачные,
    // поэтому фон просвечивает сквозь них (см. components/Glass.tsx).
    bg: '#000000',
    panel: 'rgba(61,84,110,0.16)',
    panelAlt: 'rgba(61,84,110,0.26)',
    border: 'rgba(172,193,206,0.24)',
    borderSoft: 'rgba(172,193,206,0.14)',
    text: '#eeeeee',
    textDim: '#acc1ce',
    textMute: '#8fa5b4',
    accent: ACCENTS.gayka.dark,
    accentDim: ACCENTS.gayka.darkDim,
    onAccent: ACCENTS.gayka.on,
    good: '#8fff6d',
    warn: '#de8e1e',
    danger: '#ff7a6b',
    info: '#74b6ff',
    relic: '#ca6dff',
    gray: '#9aa7ad',
    paper: '#f3f6f5',
    ink: '#10171b',
  },
  rarity: {
    hlam: '#8ea0b0',
    common: '#8fff6d',
    rare: '#de8e1e',
    relic: '#ca6dff',
  },
  radius: { s: 8, m: 15, l: 20, xl: 26 },
  touch: { min: 48, comfy: 56 },
  spacing: (n: number) => n * 4,
  font: {
    body: 'System',
    mono: 'monospace',
    // Крупнее шкала: «Каталог» в макете — 32px.
    sizes: { xs: 11, s: 13, m: 15, l: 20, xl: 26, xxl: 32 },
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
    text: '#0a1220',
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
  rarity: {
    hlam: '#6b8188',
    common: '#1f7a44',
    rare: '#a8720a',
    relic: '#6b2fa8',
  },
  radius: { s: 8, m: 15, l: 20, xl: 26 },
  touch: { min: 48, comfy: 56 },
  spacing: (n: number) => n * 4,
  font: {
    body: 'System',
    mono: 'monospace',
    sizes: { xs: 11, s: 13, m: 15, l: 20, xl: 26, xxl: 32 },
  },
}

export const themes: Record<ThemeMode, Theme> = { dark: darkTheme, light: lightTheme }

/** Радиус «капсулы» — кнопки и фильтры в макете круглые. */
export const PILL_RADIUS = 50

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

/**
 * Цвет редкости из прайса сайта.
 *
 * Палитра приведена к макету каталога: хлам — серо-синий, обычное —
 * зелёный, редкое — оранжевый, реликвия — фиолетовый.
 */
export function tierColor(tier: string): string {
  switch (tier) {
    case 'junk':
      return '#8ea0b0'
    case 'common':
      return '#8fff6d'
    case 'uncommon':
      return '#59a7ff'
    case 'rare':
      return '#de8e1e'
    case 'legendary':
      return '#ca6dff'
    case 'vanilla':
      return '#6fd0c0'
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
