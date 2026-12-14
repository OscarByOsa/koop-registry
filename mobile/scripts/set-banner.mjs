/**
 * Замена скриншотов в README на промо-баннер.
 *
 * Исходник — WebP 1920×1080. Для репозитория переводим в PNG: так картинка
 * открывается в любом предпросмотре и не зависит от поддержки WebP в клиенте
 * GitHub.
 *
 * Запуск: node scripts/set-banner.mjs <путь-к-картинке>
 */
import sharp from 'sharp'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const projectDir = resolve(mobileDir, '..')

const source = process.argv[2]
if (!source || !existsSync(source)) {
  console.error('Укажите файл картинки: node scripts/set-banner.mjs <путь>')
  process.exit(1)
}

const outDir = join(projectDir, 'docs', 'screenshots')
mkdirSync(outDir, { recursive: true })

const target = join(outDir, 'banner.jpg')
// README показывает баннер на 820px. 1600px по ширине — запас на 2x-экраны,
// при этом файл в разы легче исходных 1920×1080. JPEG, а не PNG: у картинки
// градиентный фон, и PNG на нём раздувается почти вчетверо.
const meta = await sharp(source)
  .resize({ width: 1600, withoutEnlargement: true })
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile(target)

console.log(`исходник: ${source}`)
console.log(`получено: ${target}`)
console.log(`размер: ${meta.width}×${meta.height}, ${Math.round(meta.size / 1024)} КБ`)
