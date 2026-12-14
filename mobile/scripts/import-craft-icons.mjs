/**
 * Импорт иконок внешних предметов крафта.
 *
 * В сетке крафта есть предметы не из прайса: `minecraft:iron_ingot`,
 * `minecraft:redstone`, `minecraft:stick`. Их иконок нет в ресурсах сайта,
 * поэтому берём отдельные файлы и кладём в `assets/items/` под именем
 * `<namespace>_<path>.png` — так же, как устроены id в рецептах.
 *
 * Пиксель-арт увеличиваем методом nearest: сглаживание убивает вид
 * воксельной иконки.
 *
 * Запуск: node scripts/import-craft-icons.mjs <путь-к-папке-с-файлами>
 */
import sharp from 'sharp'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const outDir = join(mobileDir, 'assets', 'items')
mkdirSync(outDir, { recursive: true })

/**
 * Соответствие «что в файле» → «id предмета в рецепте».
 * Ключи — фрагменты имён загруженных файлов (регистр не важен).
 */
const MAP = [
  { match: /stick|палка/i, id: 'minecraft_stick' },
  { match: /redstone|редстоун/i, id: 'minecraft_redstone' },
  { match: /iron.?ingot|железный.?слиток/i, id: 'minecraft_iron_ingot' },
]

const sourceDir = process.argv[2]
if (!sourceDir || !existsSync(sourceDir)) {
  console.error('Укажите папку с файлами иконок:')
  console.error('  node scripts/import-craft-icons.mjs "C:\\путь\\к\\иконкам"')
  process.exit(1)
}

const { readdirSync } = await import('node:fs')
const files = readdirSync(sourceDir).filter((f) => /\.(png|webp|jpe?g)$/i.test(f))

let done = 0
for (const file of files) {
  const rule = MAP.find((r) => r.match.test(file))
  if (!rule) continue

  const from = join(sourceDir, file)
  const to = join(outDir, `${rule.id}.png`)

  // 128×128 — вдвое больше ячейки сетки, чтобы не мылилось на больших экранах.
  await sharp(from).resize(128, 128, { kernel: 'nearest' }).png().toFile(to)
  const meta = await sharp(to).metadata()
  console.log(`${rule.id}.png <- ${file} (${meta.width}x${meta.height})`)
  done++
}

console.log(`\nимпортировано: ${done} из ${files.length}`)
if (done === 0) process.exit(1)
