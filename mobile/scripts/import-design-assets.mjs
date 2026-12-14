/**
 * Переносит ассеты из Figma-экспорта в приложение.
 *
 *  - логотип: SVG 355×355 → PNG 512×512 (логотип тонкий, на 512 читается
 *    и как иконка входа, и на плотных экранах);
 *  - фон: PNG 1600×1600 (5.7 МБ) → JPEG 1080×1080 ~100 КБ. В приложении
 *    фон рисуется под контентом с затемнением, поэтому полноразмерный
 *    исходник не нужен, а 5.7 МБ в бандле — много.
 *
 * Запуск: node scripts/import-design-assets.mjs
 */
import sharp from 'sharp'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const projectDir = resolve(mobileDir, '..')
const designDir = join(projectDir, 'Новый дизайн')
const outDir = join(mobileDir, 'assets', 'design')
mkdirSync(outDir, { recursive: true })

/* --- Логотип --- */
const logoSrc = join(designDir, 'Дизайн входа', 'assets', 'vector-1-13.svg')
if (!existsSync(logoSrc)) {
  console.error('Не найден логотип:', logoSrc)
  process.exit(1)
}
await sharp(logoSrc, { density: 300 }).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(join(outDir, 'logo.png'))
console.log('[ok] logo.png 512×512')

/* --- Фон --- */
const bgSrc = join(designDir, 'Дизайн каталога', 'assets', 'image-9817542e7cd182b6069935e0395d9c13d25894b3.png')
if (!existsSync(bgSrc)) {
  console.error('Не найден фон:', bgSrc)
  process.exit(1)
}
const bg = await sharp(bgSrc).resize(1080, 1080, { fit: 'cover' }).jpeg({ quality: 78, mozjpeg: true }).toFile(join(outDir, 'bg.jpg'))
console.log(`[ok] bg.jpg 1080×1080 — ${Math.round(bg.size / 1024)} КБ`)

/* --- Иконка приложения из логотипа (квадрат на градиенте) --- */
const canvas = await sharp({
  create: { width: 1024, height: 1024, channels: 4, background: { r: 0x0a, g: 0x12, b: 0x20, alpha: 1 } },
})
  .composite([{ input: await sharp(logoSrc, { density: 300 }).resize(820, 820, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer() }])
  .png()
  .toBuffer()
console.log(`[ok] предпросмотр иконки собран (${Math.round(canvas.length / 1024)} КБ в памяти)`)
