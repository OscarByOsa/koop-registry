/**
 * Печатает стиль элемента Figma по имени data-name.
 * Использование: node scripts/show-design-style.mjs <папка> <имя> [сколько символов]
 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const projectDir = resolve(here, '..', '..')
const designDir = join(projectDir, 'Новый дизайн')

const [which, name, len = '700'] = process.argv.slice(2)
const html = readFileSync(join(designDir, which, 'index.html'), 'utf8')
const idx = html.indexOf(`data-name="${name}"`)
if (idx === -1) {
  console.log(`не найдено: ${name}`)
  process.exit(1)
}
console.log(html.slice(idx, idx + Number(len)).replace(/\s+/g, ' '))
