/**
 * Печатает фрагменты Figma-HTML вокруг ключевых элементов: кнопок, вкладок,
 * строк каталога. Нужно, чтобы взять из макета точные градиенты и прозрачность.
 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const projectDir = resolve(here, '..', '..')
const designDir = join(projectDir, 'Новый дизайн')

const which = process.argv[2] ?? 'Дизайн входа'
const needle = process.argv[3] ?? '261deg'
const html = readFileSync(join(designDir, which, 'index.html'), 'utf8')

let i = 0
let shown = 0
const limit = Number(process.argv[4] ?? 3)
while ((i = html.indexOf(needle, i)) >= 0 && shown < limit) {
  const start = Math.max(0, i - 420)
  console.log(`\n--- ${shown + 1} ---`)
  console.log(html.slice(start, i + 220).replace(/\s+/g, ' '))
  i += needle.length
  shown++
}
if (!shown) console.log(`не найдено: ${needle}`)
