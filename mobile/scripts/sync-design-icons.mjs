/**
 * Переносит SVG-иконки из макета Figma в приложение.
 *
 * Иконки в макете — это файлы `vector-*.svg` без человекочитаемых имён,
 * поэтому соответствие «файл → роль» проверено визуально и по данным
 * разметки (data-name рядом с каждым файлом):
 *
 *   vector-1-156 — Каталог      vector-1-158 — Броня
 *   vector-1-157 — Авто         vector-1-159 — Агенты
 *   vector-1-155 — Рецепты      vector-1-160 — Фракция
 *   vector-1-32  — шестерёнка (настройки)
 *   vector-1-41  — поиск
 *   vector-1-78  — замок (кнопка «Правка»)
 *   vector-1-91  — гайка (иконка валюты рядом с ценой)
 *
 * Генерируется `src/theme/designIcons.ts` — строки SVG, которые рисуются
 * через `SvgXml` из react-native-svg. Строки, а не файлы, потому что так
 * не нужен `react-native-svg-transformer` и лишний metro-конфиг.
 *
 * Цвет в макете жёстко зашит (#ACC1CE). В приложении он нужен разный
 * (активная вкладка — акцент, неактивная — приглушённая), поэтому в
 * компоненте `DesignIcon` цвет подменяется.
 *
 * Запуск: node scripts/sync-design-icons.mjs
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const projectDir = resolve(here, '..', '..')
const designAssets = join(projectDir, 'Новый дизайн', 'Дизайн каталога', 'assets')

/** Файл макета → имя иконки в приложении. */
const MAP = {
  'vector-1-156.svg': 'catalog',
  'vector-1-157.svg': 'auto',
  'vector-1-155.svg': 'craft',
  'vector-1-158.svg': 'armor',
  'vector-1-159.svg': 'agents',
  'vector-1-160.svg': 'faction',
  'vector-1-32.svg': 'settings',
  'vector-1-91.svg': 'nut',
}

const entries = []
const missing = []

for (const [file, name] of Object.entries(MAP)) {
  const path = join(designAssets, file)
  if (!existsSync(path)) {
    missing.push(`${file} (${name})`)
    continue
  }
  // Разметку переносим как есть; ширину/высоту задаёт компонент.
  const svg = readFileSync(path, 'utf8').replace(/\s+/g, ' ').trim()
  entries.push(`  ${JSON.stringify(name)}: ${JSON.stringify(svg)},`)
}

/**
 * Поиск в макете — это компонент из двух слоёв: эллипс-лупа 16×16 и
 * линия-ручка (`vector-1-41.svg`, 4.96×4.96 в точке 15.04,15.5). В экспорт
 * попал только второй слой, поэтому собираем иконку целиком здесь.
 */
{
  const search =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<ellipse cx="11" cy="11" rx="8" ry="8" fill="#ACC1CE"/>' +
    '<path d="M18.04 18.5L21.5 21.96" stroke="#ACC1CE" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>'
  entries.push(`  ${JSON.stringify('search')}: ${JSON.stringify(search.replace(/\s+/g, ' ').trim())},`)
}

/**
 * Замок в макете — тоже компонент из двух слоёв: тело (`vector-1-78.svg`,
 * 17.5×13.5 в точке 3.25,8.25) и дужка (`vector-1-83.svg`, 9.5×6.75 в
 * точке 7.25,2.25). Собираем в один SVG 24×24.
 */
{
  const bodySvg = readFileSync(join(designAssets, 'vector-1-78.svg'), 'utf8')
  const shackleSvg = readFileSync(join(designAssets, 'vector-1-83.svg'), 'utf8')
  const bodyD = /<path[^>]*d="([^"]+)"/.exec(bodySvg)?.[1]
  const shackleD = /<path[^>]*d="([^"]+)"/.exec(shackleSvg)?.[1]
  if (bodyD && shackleD) {
    const lock =
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      `<g transform="translate(3.25 8.25) scale(0.9722 0.9643)"><path d="${bodyD}" fill="#ACC1CE"/></g>` +
      `<g transform="translate(7.25 2.25) scale(0.95 0.9643)"><path d="${shackleD}" stroke="#ACC1CE" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></g>` +
      '</svg>'
    entries.push(`  ${JSON.stringify('lock')}: ${JSON.stringify(lock.replace(/\s+/g, ' ').trim())},`)
  } else {
    missing.push('lock (не удалось собрать из 78 и 83)')
  }
}

if (missing.length) {
  console.error('Не найдены файлы макета:', missing.join(', '))
  process.exit(1)
}

const out = `/**
 * SVG-иконки из макета Figma — СГЕНЕРИРОВАНО.
 *
 * Не редактируйте руками: запустите \`node scripts/sync-design-icons.mjs\`.
 * Исходники лежат в «Новый дизайн/Дизайн каталога/assets».
 */

export const DESIGN_ICONS = {
${entries.join('\n')}
} as const

export type DesignIconName = keyof typeof DESIGN_ICONS

/** Цвет, которым залиты иконки в макете. */
export const DESIGN_ICON_COLOR = '#ACC1CE'
`

writeFileSync(join(mobileDir, 'src', 'theme', 'designIcons.ts'), out, 'utf8')
console.log(`иконок в реестре: ${entries.length}`)

// Копия исходников рядом с приложением — чтобы их было видно в репозитории.
const iconDir = join(mobileDir, 'assets', 'design', 'icons')
mkdirSync(iconDir, { recursive: true })
for (const file of Object.keys(MAP)) {
  copyFileSync(join(designAssets, file), join(iconDir, file))
}
console.log(`исходники скопированы: ${Object.keys(MAP).length}`)
