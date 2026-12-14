/**
 * Приведение заголовков экранов к обычному строковому литералу.
 * `title={"Каталог"}` валиден, но шумно; `title="Каталог"` читается лучше.
 *
 * Запуск: node scripts/normalise-titles.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

const files = [
  'src/screens/CatalogScreen.tsx',
  'src/screens/AutoScreen.tsx',
  'src/screens/CraftScreen.tsx',
  'src/screens/ArmorScreen.tsx',
  'src/screens/FactionScreen.tsx',
  'src/screens/AgentsScreen.tsx',
]

let changed = 0
for (const rel of files) {
  const path = resolve(root, rel)
  const before = readFileSync(path, 'utf8')
  // title={"Текст"} -> title="Текст"
  const after = before.replace(/title=\{"([^"]+)"\}/g, 'title="$1"')
  if (after !== before) {
    writeFileSync(path, after, 'utf8')
    changed++
  }
}
console.log(`файлов изменено: ${changed}`)
