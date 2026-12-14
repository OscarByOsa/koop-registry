/**
 * Извлекает из Figma-экспорта (HTML) параметры нового дизайна:
 * палитру, размеры шрифтов, радиусы, тексты и позиции блоков.
 *
 * Нужен, чтобы перенести макет в тему приложения не «на глаз», а по
 * фактическим значениям из макета.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
// Папка макетов лежит в корне проекта, на уровень выше mobile/.
const projectDir = resolve(here, '..', '..')
const designDir = join(projectDir, 'Новый дизайн')

const screens = readdirSync(designDir).filter((d) => d.startsWith('Дизайн'))
console.log('экраны:', screens.join(', '))

for (const screen of screens) {
  console.log(`\n${'='.repeat(60)}\n${screen}\n${'='.repeat(60)}`)
  const html = readFileSync(join(designDir, screen, 'index.html'), 'utf8')

  /* --- палитра --- */
  const colors = {}
  for (const m of html.matchAll(/#([0-9a-fA-F]{6})/g)) {
    const c = '#' + m[1].toLowerCase()
    colors[c] = (colors[c] ?? 0) + 1
  }
  console.log('\nпалитра:')
  for (const [c, n] of Object.entries(colors).sort((a, b) => b[1] - a[1]).slice(0, 20)) {
    console.log(`  ${c}  ×${n}`)
  }

  /* --- шрифты --- */
  const fonts = new Map()
  for (const m of html.matchAll(/font-family\s*:\s*([^;"'}]+)/g)) {
    const f = m[1].trim().replace(/&quot;?/g, '"')
    fonts.set(f, (fonts.get(f) ?? 0) + 1)
  }
  console.log('\nшрифты:')
  for (const [f, n] of [...fonts].sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log(`  ${f}  ×${n}`)

  /* --- размеры шрифта --- */
  const sizes = new Map()
  for (const m of html.matchAll(/font-size\s*:\s*([0-9.]+)px/g)) {
    sizes.set(m[1], (sizes.get(m[1]) ?? 0) + 1)
  }
  console.log('\nразмеры шрифта (px):')
  for (const [s, n] of [...sizes].sort((a, b) => Number(a[0]) - Number(b[0]))) console.log(`  ${s}  ×${n}`)

  /* --- радиусы --- */
  const radii = new Map()
  for (const m of html.matchAll(/border-radius\s*:\s*([0-9.]+)(?:px|%)?/g)) {
    radii.set(m[1], (radii.get(m[1]) ?? 0) + 1)
  }
  console.log('\nрадиусы:')
  for (const [r, n] of [...radii].sort((a, b) => Number(a[0]) - Number(b[0]))) console.log(`  ${r}  ×${n}`)

  /* --- тексты --- */
  const texts = [...html.matchAll(/>([^<>{}]{3,60})</g)]
    .map((m) => m[1].trim())
    .filter((t) => t && !/^\d+(\.\d+)?$/.test(t) && !t.includes('function') && !t.includes('0x'))
  console.log('\nтексты:', [...new Set(texts)].join(' | '))
}
