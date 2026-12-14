/**
 * Проверка adaptive-иконки, попавшей в APK.
 * Сохраняет PNG для визуального контроля.
 *
 * Запуск: node scripts/check-apk-adaptive.mjs
 */
import sharp from 'sharp'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const projectDir = resolve(mobileDir, '..')

const candidates = [
  join(mobileDir, 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher_foreground.webp'),
  join(mobileDir, 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher_foreground.png'),
]
const source = candidates.find((p) => existsSync(p))
if (!source) {
  console.error('foreground не найден')
  process.exit(1)
}

const meta = await sharp(source).metadata()
const out = join(projectDir, 'dist', 'adaptive-in-apk.png')
await sharp(source).png().toFile(out)

console.log(`источник: ${source.replace(projectDir + '\\', '')}`)
console.log(`размер: ${meta.width}x${meta.height}, alpha: ${meta.hasAlpha}`)
console.log(`для просмотра: ${out}`)
