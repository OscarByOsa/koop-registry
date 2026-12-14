/**
 * Подготовка adaptive-icon: убирает фон, оставляет только знак.
 *
 * Android Studio экспортирует `ic_launcher_foreground` вместе с подложкой.
 * Для adaptive icon это неверно: Android сам рисует фон (backgroundColor из
 * app.json) и обрезает передний слой по маске. Непрозрачный foreground
 * выглядит квадратом вместо круглой иконки.
 *
 * Порог выбран по гистограмме яркости исходника (scripts/analyze-foreground.mjs):
 *   фон   — 0..63    (92% пикселей, градиент от чёрного к графиту)
 *   разрыв — 64..239 (почти пусто: 1.6%)
 *   знак  — 240..255 (5.3%, белый)
 *
 * Поэтому отсекаем по яркости 128 — ровно в разрыве. Это устойчивее, чем
 * сравнение с цветом фона: фон градиентный, и «расстояние до медианы» на
 * светлом краю не срабатывало.
 *
 * Запуск: node scripts/make-adaptive-icon.mjs
 */
import sharp from 'sharp'
import { renameSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const assetsDir = resolve(here, '..', 'assets')
const file = join(assetsDir, 'adaptive-icon.png')

/** Порог яркости: всё темнее — фон. Середина разрыва гистограммы. */
const THRESHOLD = 128

const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const { width, height, channels } = info

let cleared = 0
let kept = 0
for (let i = 0; i < data.length; i += channels) {
  const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]

  if (luma < THRESHOLD) {
    data[i + 3] = 0
    cleared++
  } else {
    // Знак делаем белым: на тёмной подложке он должен читаться.
    data[i] = 255
    data[i + 1] = 255
    data[i + 2] = 255
    // Альфа пропорциональна яркости выше порога — мягкие края без рванья.
    const t = Math.min(1, (luma - THRESHOLD) / (255 - THRESHOLD))
    data[i + 3] = Math.round(t * 255)
    kept++
  }
}

const tmp = `${file}.tmp`
await sharp(data, { raw: { width, height, channels: 4 } }).png().toFile(tmp)
renameSync(tmp, file)

const meta = await sharp(file).metadata()
const total = width * height
console.log(`adaptive-icon: ${meta.width}x${meta.height}, alpha=${meta.hasAlpha}`)
console.log(`прозрачно: ${cleared} (${Math.round((cleared / total) * 100)}%), знак: ${kept}`)
