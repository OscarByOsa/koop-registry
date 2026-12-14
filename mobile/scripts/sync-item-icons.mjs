/**
 * Копирование иконок предметов с сайта в приложение + генерация реестра.
 *
 * На сайте иконка ресурса — файл `assets/ittems/textures/item/<id>.png`,
 * где `<id>` совпадает с `id` ресурса в прайсе (js/data.js). Значит реестр
 * иконок строится механически, а не переписывается руками.
 *
 * Metro не умеет динамические `require(path)`, поэтому генерируем статический
 * модуль с явными require для каждого файла.
 *
 * Запуск: node scripts/sync-item-icons.mjs
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const projectDir = resolve(mobileDir, '..')

const srcDir = join(projectDir, 'koop-site-main', 'assets', 'ittems', 'textures', 'item')
const outDir = join(mobileDir, 'assets', 'items')
const outModule = join(mobileDir, 'src', 'theme', 'itemIcons.ts')

if (!existsSync(srcDir)) {
  console.error(`Нет каталога иконок сайта: ${srcDir}`)
  process.exit(1)
}

mkdirSync(outDir, { recursive: true })

const files = readdirSync(srcDir).filter((f) => /\.(png|webp)$/i.test(f))
let copied = 0
const ids = []

for (const file of files) {
  const from = join(srcDir, file)
  if (!statSync(from).isFile()) continue

  // Иконки называются по id ресурса. webp приводим к png-имени, чтобы
  // в приложении не было двух форматов одного предмета.
  const id = file.replace(/\.(png|webp)$/i, '')
  const to = join(outDir, `${id}.png`)
  if (existsSync(to)) continue

  copyFileSync(from, to)
  copied++
  ids.push(id)
}

// Уже скопированные тоже должны попасть в реестр.
for (const file of readdirSync(outDir)) {
  if (!file.endsWith('.png')) continue
  const id = file.slice(0, -4)
  if (!ids.includes(id)) ids.push(id)
}

ids.sort()

const lines = []
lines.push('/**')
lines.push(' * Реестр иконок предметов.')
lines.push(' *')
lines.push(' * СГЕНЕРИРОВАНО из koop-site-main/assets/ittems/textures/item.')
lines.push(' * На сайте имя файла совпадает с id ресурса в прайсе, поэтому карта')
lines.push(' * строится механически. Metro требует статические require — отсюда')
lines.push(' * явные строки вместо динамического пути.')
lines.push(' *')
lines.push(' * Обновить: node scripts/sync-item-icons.mjs')
lines.push(' */')
lines.push('')
lines.push("import type { ImageSourcePropType } from 'react-native'")
lines.push('')
lines.push('/** id ресурса -> иконка. */')
lines.push('export const ITEM_ICONS: Record<string, ImageSourcePropType> = {')
for (const id of ids) {
  lines.push(`  ${JSON.stringify(id)}: require('../../assets/items/${id}.png'),`)
}
lines.push('}')
lines.push('')
lines.push('/** Иконка ресурса или null, если её нет в прайсе. */')
lines.push('export function itemIcon(id: string): ImageSourcePropType | null {')
lines.push('  return ITEM_ICONS[id] ?? null')
lines.push('}')
lines.push('')

writeFileSync(outModule, lines.join('\n'), 'utf8')

console.log(`скопировано файлов: ${copied}`)
console.log(`иконок в реестре: ${ids.length}`)
console.log(`модуль: ${outModule}`)
