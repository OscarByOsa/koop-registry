/**
 * Показывает adaptive-иконку так, как её увидит пользователь: белый знак
 * поверх графитовой подложки из app.json.
 *
 * Запуск: node scripts/preview-adaptive.mjs
 */
import sharp from 'sharp'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const projectDir = resolve(mobileDir, '..')

const foreground = join(
  mobileDir,
  'android',
  'app',
  'src',
  'main',
  'res',
  'mipmap-xxxhdpi',
  'ic_launcher_foreground.webp'
)
if (!existsSync(foreground)) {
  console.error('foreground не найден — сначала prebuild')
  process.exit(1)
}

const size = 432
const out = join(projectDir, 'dist', 'adaptive-preview.png')

// Подложка как в app.json: adaptiveIcon.backgroundColor = #10171b
await sharp({
  create: { width: size, height: size, channels: 4, background: { r: 0x10, g: 0x17, b: 0x1b, alpha: 1 } },
})
  .composite([{ input: await sharp(foreground).resize(size, size).png().toBuffer() }])
  .png()
  .toFile(out)

console.log(`превью adaptive-иконки: ${out}`)
