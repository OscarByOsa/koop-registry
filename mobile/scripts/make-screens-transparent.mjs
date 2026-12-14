/**
 * Делает корневые View экранов прозрачными, чтобы сквозь них был виден
 * общий градиентный фон из App.
 *
 * Зачем: новый макет подразумевает один и тот же сине-фиолетовый градиент
 * под всеми экранами. Держать копию фона в каждом экране — дублирование и
 * лишний расход; достаточно одного слоя в корне приложения.
 *
 * Скрипт идемпотентен: повторный запуск ничего не меняет.
 *
 * Запуск: node scripts/make-screens-transparent.mjs
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const screensDir = join(mobileDir, 'src', 'screens')

let changed = 0
const files = readdirSync(screensDir).filter((f) => f.endsWith('.tsx'))

for (const file of files) {
  const path = join(screensDir, file)
  const before = readFileSync(path, 'utf8')
  // Меняем только корневые View экранов: `flex: 1` + фон.
  const after = before
    .replace(/flex: 1, backgroundColor: theme\.colors\.bg(?!,)/g, "flex: 1, backgroundColor: 'transparent'")
    .replace(/flex: 1, backgroundColor: theme\.colors\.bg, /g, "flex: 1, backgroundColor: 'transparent', ")
  if (after !== before) {
    writeFileSync(path, after, 'utf8')
    changed++
    console.log(`[ok] ${file}`)
  }
}

console.log(`\nэкранов изменено: ${changed}`)
