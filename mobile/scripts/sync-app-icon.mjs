/**
 * Копирование иконки приложения из Android-ресурсов в Expo-assets.
 *
 * Иконку рисуют в Android Studio (Image Asset): там получается набор
 * mipmap'ов, `ic_launcher-playstore.png` в 512×512 и adaptive foreground.
 * Expo ждёт PNG в `assets/`, поэтому:
 *
 *  - `icon.png` — полная иконка с фоном (из playstore-варианта);
 *  - `adaptive-icon.png` — только передний слой, БЕЗ фона, чтобы Android
 *    подставил свою подложку;
 *  - `splash-icon.png` — та же иконка для заставки.
 *
 * Android Studio отдаёт foreground в WebP, а Expo принимает только PNG —
 * поэтому конвертируем через sharp. Без конвертации сборка падает на
 * «unsupported image format».
 *
 * Запуск: node scripts/sync-app-icon.mjs
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const projectDir = resolve(mobileDir, '..')

const resDir = join(projectDir, 'app', 'src', 'main', 'res')
const assetsDir = join(mobileDir, 'assets')

if (!existsSync(resDir)) {
  console.error(`Нет Android-ресурсов: ${resDir}`)
  process.exit(1)
}
mkdirSync(assetsDir, { recursive: true })

/** Файл по имени в mipmap-*, самый крупный вариант (по размеру в байтах). */
function bestMipmap(basename) {
  const candidates = []
  for (const dir of readdirSync(resDir)) {
    if (!dir.startsWith('mipmap')) continue
    const full = join(resDir, dir)
    if (!statSync(full).isDirectory()) continue
    for (const file of readdirSync(full)) {
      if (file.replace(/\.(webp|png)$/, '') !== basename) continue
      const path = join(full, file)
      candidates.push({ path, size: statSync(path).size })
    }
  }
  if (!candidates.length) return null
  candidates.sort((a, b) => b.size - a.size)
  return candidates[0].path
}

/** Формат по сигнатуре файла — расширению доверять нельзя. */
function kindOf(path) {
  const fd = readFileSync(path)
  if (fd[0] === 0x89 && fd[1] === 0x50) return 'png'
  if (fd.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp'
  return 'unknown'
}

import { readFileSync } from 'node:fs'

/** Приводит картинку к PNG нужного размера. */
async function toPng(source, target, size) {
  const pipeline = sharp(source)
  if (size) pipeline.resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  await pipeline.png().toFile(target)
  return statSync(target).size
}

const report = []

/* --- Полная иконка (с фоном) --- */
const playstore = join(projectDir, 'app', 'src', 'main', 'ic_launcher-playstore.png')
const iconSource = existsSync(playstore) ? playstore : bestMipmap('ic_launcher')
if (iconSource) {
  await toPng(iconSource, join(assetsDir, 'icon.png'), 1024)
  report.push(`icon.png            <- ${iconSource.replace(projectDir + '\\', '')}`)
  copyFileSync(join(assetsDir, 'icon.png'), join(assetsDir, 'splash-icon.png'))
  report.push('splash-icon.png     <- та же иконка')
  copyFileSync(join(assetsDir, 'icon.png'), join(assetsDir, 'favicon.png'))
  report.push('favicon.png         <- та же иконка')
} else {
  report.push('icon.png — источник не найден')
}

/* --- Adaptive foreground (прозрачный слой) --- */
const foreground = bestMipmap('ic_launcher_foreground')
if (foreground) {
  const from = kindOf(foreground)
  await toPng(foreground, join(assetsDir, 'adaptive-icon.png'), 1024)
  report.push(`adaptive-icon.png   <- ${foreground.replace(projectDir + '\\', '')} (${from} -> png)`)
} else {
  report.push('adaptive-icon.png — foreground не найден')
}

console.log('Иконки приложения:')
for (const line of report) console.log('  ' + line)

/* --- Контроль: все файлы должны быть PNG --- */
let bad = 0
for (const name of ['icon.png', 'adaptive-icon.png', 'splash-icon.png', 'favicon.png']) {
  const p = join(assetsDir, name)
  if (!existsSync(p)) {
    console.log(`  [!] ${name} отсутствует`)
    bad++
    continue
  }
  if (kindOf(p) !== 'png') {
    console.log(`  [!] ${name} не PNG`)
    bad++
  }
}

console.log(bad ? `\nпроблем: ${bad}` : '\nвсе иконки в PNG')
process.exit(bad ? 1 : 0)
