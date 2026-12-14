import test from 'node:test'
import assert from 'node:assert/strict'
import { makeTheme, darkTheme, lightTheme, riskColor, tierColor, scaleFont } from '../src/theme/index.ts'

test('dark is the default theme and light is available for the sun', () => {
  assert.equal(darkTheme.mode, 'dark')
  assert.equal(lightTheme.mode, 'light')
  assert.notEqual(darkTheme.colors.bg, lightTheme.colors.bg)
})

test('the palette follows the new design: black canvas, blue accent', () => {
  // Макет «Реестр Фракции Кооператы»: чёрный холст с синими пятнами
  // (рисуются в ScreenBg), полупрозрачные панели и синий акцент.
  assert.equal(darkTheme.colors.bg, '#000000')
  assert.equal(darkTheme.colors.accent, '#59a7ff')
  // Панели прозрачные: сквозь них виден фон.
  assert.match(darkTheme.colors.panel, /^rgba\(/)
  // Цвета редкости — из макета каталога.
  assert.equal(darkTheme.rarity.relic, '#ca6dff')
  assert.equal(darkTheme.rarity.common, '#8fff6d')
  assert.equal(darkTheme.rarity.rare, '#de8e1e')
})

test('touch targets meet the gloves requirement', () => {
  for (const theme of [darkTheme, lightTheme]) {
    assert.ok(theme.touch.min >= 48, 'minimum touch target must be at least 48')
    assert.ok(theme.touch.comfy >= 56, 'primary actions must be at least 56')
  }
})

test('accent variants change only the accent, not the whole theme', () => {
  const gayka = makeTheme('dark', 'gayka')
  const eden = makeTheme('dark', 'eden')
  assert.notEqual(gayka.colors.accent, eden.colors.accent)
  // Everything else stays put.
  assert.equal(gayka.colors.bg, eden.colors.bg)
  assert.equal(gayka.colors.text, eden.colors.text)
})

test('a light theme with an accent keeps readable on-accent text', () => {
  const t = makeTheme('light', 'gayka')
  assert.equal(t.colors.onAccent, '#ffffff')
})

test('risks map to distinct colours, relics being special', () => {
  const normal = riskColor(darkTheme, 'normal')
  const gray = riskColor(darkTheme, 'gray')
  const relic = riskColor(darkTheme, 'relic')
  assert.notEqual(normal, relic)
  assert.notEqual(gray, relic)
  assert.equal(relic, darkTheme.colors.relic)
})

test('every price-list tier has its own colour', () => {
  const tiers = ['junk', 'common', 'uncommon', 'rare', 'legendary', 'vanilla', 'other']
  const colors = tiers.map(tierColor)
  for (const c of colors) assert.match(c, /^#[0-9a-f]{6}$/i)
  // Rarity must be distinguishable at a glance.
  assert.equal(new Set(colors).size, tiers.length)
})

test('unknown tiers fall back to the neutral colour', () => {
  assert.equal(tierColor('нет-такого'), tierColor('other'))
})

test('font scaling enlarges every size and is bounded', () => {
  const big = scaleFont(darkTheme, 1.5)
  assert.ok(big.font.sizes.m > darkTheme.font.sizes.m)
  assert.ok(big.font.sizes.xxl > darkTheme.font.sizes.xxl)

  // Clamped so the layout cannot be destroyed.
  const tiny = scaleFont(darkTheme, 0.1)
  assert.equal(tiny.font.sizes.m, darkTheme.font.sizes.m)
  const huge = scaleFont(darkTheme, 10)
  assert.ok(huge.font.sizes.m <= Math.round(darkTheme.font.sizes.m * 1.6))
})

test('the print palette is always light, regardless of the app theme', () => {
  for (const theme of [darkTheme, lightTheme]) {
    assert.equal(theme.colors.paper, theme.mode === 'dark' ? '#f3f6f5' : '#ffffff')
    // Ink on paper must be dark even in the dark theme.
    assert.equal(theme.colors.ink, '#10171b')
  }
})
