/**
 * Проверка иконок приложения: формат, размер, прозрачность.
 *
 * Adaptive foreground обязан быть прозрачным: Android подставляет под него
 * свою подложку и обрезает по маске. Если foreground непрозрачный, иконка
 * выглядит как квадрат с полями.
 *
 * Запуск: node scripts/check-app-icon.mjs
 */
import sharp from 'sharp'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const assetsDir = resolve(here, '..', 'assets')

const REQUIRED = ['icon.png', 'adaptive-icon.png', 'splash-icon.png', 'favicon.png']

let problems = 0

for (const name of REQUIRED) {
  const path = join(assetsDir, name)
  if (!existsSync(path)) {
    console.log(`[!] ${name}: отсутствует`)
    problems++
    continue
  }

  const meta = await sharp(path).metadata()
  const isPng = meta.format === 'png'
  console.log(
    `${isPng ? '[ok]' : '[!]'} ${name}: ${meta.width}x${meta.height} ${meta.format}, alpha=${meta.hasAlpha}`
  )
  if (!isPng) problems++

  if (name === 'icon.png' && (meta.width ?? 0) < 512) {
    console.log(`  [!] icon.png слишком мал: ${meta.width}px, нужно 1024`)
    problems++
  }
}

/* Прозрачность adaptive foreground: угол должен быть alpha=0. */
const adaptive = join(assetsDir, 'adaptive-icon.png')
if (existsSync(adaptive)) {
  const { data, info } = await sharp(adaptive)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const px = (x, y) => {
    const i = (y * info.width + x) * info.channels
    return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] }
  }
  const corner = px(0, 0)
  const center = px(Math.floor(info.width / 2), Math.floor(info.height / 2))

  if (corner.a === 0) {
    console.log(`[ok] adaptive-icon: угол прозрачный (a=${corner.a})`)
  } else {
    // Угол непрозрачный — это нормально, если иконка нарисована с фоном,
    // но тогда adaptive-icon не нужен, и Android покажет квадрат.
    console.log(
      `[!] adaptive-icon: угол НЕ прозрачный (rgba ${corner.r},${corner.g},${corner.b},${corner.a}) — Android обрежет как квадрат`
    )
    problems++
  }
  console.log(`     центр: rgba ${center.r},${center.g},${center.b},${center.a}`)
}

console.log(problems ? `\nпроблем: ${problems}` : '\nиконки в порядке')
process.exit(problems ? 1 : 0)
