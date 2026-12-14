/**
 * Рендерит собранные в реестре SVG-иконки в лист для визуальной проверки.
 */
import sharp from 'sharp'
import { DESIGN_ICONS } from '../src/theme/designIcons.ts'

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(DESIGN_ICONS)
const size = 96
const cols = 5
const rows = Math.ceil(names.length / cols)

const cells = []
for (let i = 0; i < names.length; i++) {
  const xml = DESIGN_ICONS[names[i]]
  if (!xml) continue
  const buf = await sharp(Buffer.from(xml)).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  cells.push({ input: buf, left: (i % cols) * size, top: Math.floor(i / cols) * size })
}

await sharp({ create: { width: cols * size, height: rows * size, channels: 4, background: { r: 10, g: 18, b: 32, alpha: 1 } } })
  .composite(cells)
  .png()
  .toFile('../dist/design-icons-check.png')

console.log('лист: ../dist/design-icons-check.png, порядок:', names.join(', '))
