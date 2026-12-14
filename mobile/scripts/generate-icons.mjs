/**
 * Генерация иконок приложения.
 *
 * Логотип — знак «К» на графите с акцентом «гайка», как бренд-марк на сайте.
 * Рисуем PNG вручную (без canvas-зависимостей): для плоского знака достаточно
 * попиксельной отрисовки, а сборка не должна требовать графических библиотек.
 *
 * Запуск: node scripts/generate-icons.mjs
 */
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const assets = join(here, '..', 'assets')
mkdirSync(assets, { recursive: true })

/* ---------- PNG ---------- */

function crc32(buf) {
  let c = ~0
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
  }
  return ~c >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const body = Buffer.concat([typeBuf, data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([len, body, crc])
}

/** RGBA-пиксели → PNG-буфер. */
function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0 // filter: none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // colour type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/* ---------- РИСОВАНИЕ ---------- */

const BG = [0x10, 0x17, 0x1b, 255] // графит #10171b
const ACCENT = [0xff, 0xc4, 0x65, 255] // гайка #ffc465

function makeCanvas(size) {
  const buf = Buffer.alloc(size * size * 4)
  for (let i = 0; i < size * size; i++) buf.set(BG, i * 4)
  return buf
}

function fillRect(buf, size, x0, y0, w, h, colour) {
  for (let y = Math.round(y0); y < Math.round(y0 + h); y++) {
    if (y < 0 || y >= size) continue
    for (let x = Math.round(x0); x < Math.round(x0 + w); x++) {
      if (x < 0 || x >= size) continue
      buf.set(colour, (y * size + x) * 4)
    }
  }
}

/**
 * Знак «К»: вертикальная стойка и два луча.
 *
 * Геометрия в процентах от стороны, поля по 26% сверху/снизу и 30% слева.
 * Пропорции подобраны так, чтобы знак читался и на 48 px, и не упирался в
 * край иконки (iOS/Android сами скругляют углы).
 */
function drawK(buf, size) {
  const unit = size / 100
  const stemX = 31 * unit
  const stemW = 13 * unit
  const top = 27 * unit
  const bottom = 73 * unit
  const midY = (top + bottom) / 2

  fillRect(buf, size, stemX, top, stemW, bottom - top, ACCENT)

  // Лучи начинаются от правого края стойки и уходят к x≈73%.
  const x0 = stemX + stemW * 0.75
  const x1 = 73 * unit
  const yTop = top
  const yBottom = bottom
  const thick = 12.5 * unit

  // Рисуем диагональ как набор вертикальных срезов — так край остаётся ровным.
  const steps = Math.ceil((x1 - x0) / Math.max(1, unit * 0.5))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = x0 + t * (x1 - x0)
    const yUp = midY + t * (yTop - midY)
    const yDown = midY + t * (yBottom - midY)
    fillRect(buf, size, x, yUp - thick / 2, unit * 0.6, thick, ACCENT)
    fillRect(buf, size, x, yDown - thick / 2, unit * 0.6, thick, ACCENT)
  }
}

/** Знак без фона — для adaptive icon (Android сам подставит подложку). */
function drawKTransparent(size) {
  const buf = Buffer.alloc(size * size * 4) // прозрачный
  drawK(buf, size)
  return buf
}

/* ---------- ФАЙЛЫ ---------- */

const icon = makeCanvas(1024)
drawK(icon, 1024)
writeFileSync(join(assets, 'icon.png'), encodePng(1024, 1024, icon))

const adaptive = drawKTransparent(1024)
writeFileSync(join(assets, 'adaptive-icon.png'), encodePng(1024, 1024, adaptive))

const splash = makeCanvas(1284)
drawK(splash, 1284)
writeFileSync(join(assets, 'splash-icon.png'), encodePng(1284, 1284, splash))

const favicon = makeCanvas(48)
drawK(favicon, 48)
writeFileSync(join(assets, 'favicon.png'), encodePng(48, 48, favicon))

console.log('icons written to assets/: icon.png, adaptive-icon.png, splash-icon.png, favicon.png')
