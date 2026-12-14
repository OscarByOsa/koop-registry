/**
 * Проверка иконки, попавшей в APK.
 *
 * Берёт `ic_launcher.webp` из сгенерированных Android-ресурсов и сохраняет
 * PNG для визуального контроля. Нужно, чтобы убедиться: в сборку попала
 * иконка из `assets/`, а не старая заглушка от прошлого `prebuild`.
 *
 * Запуск: node scripts/check-apk-icon.mjs
 */
import sharp from 'sharp'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const projectDir = resolve(mobileDir, '..')

const candidates = [
  join(mobileDir, 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher.webp'),
  join(mobileDir, 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher.png'),
]

const source = candidates.find((p) => existsSync(p))
if (!source) {
  console.error('Иконка не найдена в android/app/src/main/res/mipmap-xxxhdpi/')
  process.exit(1)
}

const meta = await sharp(source).metadata()
const out = join(projectDir, 'dist', 'icon-in-apk.png')
await sharp(source).png().toFile(out)

console.log(`источник: ${source.replace(projectDir + '\\', '')}`)
console.log(`размер: ${meta.width}x${meta.height}, формат: ${meta.format}`)
console.log(`для просмотра: ${out}`)
