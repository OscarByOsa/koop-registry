/**
 * Рендерит набор SVG в один PNG-лист для визуальной проверки.
 */
import sharp from 'sharp'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const projectDir = resolve(here, '..', '..')
const assets = join(projectDir, 'Новый дизайн', 'Дизайн каталога', 'assets')

const names = process.argv.slice(2)
const size = 96
const cols = Math.min(names.length, 6)
const rows = Math.ceil(names.length / cols)

const cells = []
for (let i = 0; i < names.length; i++) {
  const file = join(assets, names[i])
  try {
    const buf = await sharp(file, { density: 300 }).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
    cells.push({
      input: buf,
      left: (i % cols) * size,
      top: Math.floor(i / cols) * size,
    })
  } catch (e) {
    console.log('skip', names[i], e.message)
  }
}

const out = join(projectDir, 'dist', 'svg-sheet.png')
await sharp({
  create: { width: cols * size, height: rows * size, channels: 4, background: { r: 10, g: 18, b: 32, alpha: 1 } },
})
  .composite(cells)
  .png()
  .toFile(out)
console.log(`лист: ${out} (${cols}x${rows} клеток, ${names.length} иконок)`)
