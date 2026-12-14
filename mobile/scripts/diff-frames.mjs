/**
 * Сравнивает два скриншота: двигается ли что-то между кадрами.
 *
 * Запуск: node scripts/diff-frames.mjs <a.png> <b.png>
 */
import sharp from 'sharp'

const [a, b] = process.argv.slice(2)
const A = await sharp(a).raw().toBuffer({ resolveWithObject: true })
const B = await sharp(b).raw().toBuffer({ resolveWithObject: true })

if (A.info.width !== B.info.width || A.info.height !== B.info.height) {
  console.log('разные размеры')
  process.exit(1)
}

let diff = 0
let maxDelta = 0
for (let i = 0; i < A.data.length; i += A.info.channels) {
  const d = Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2])
  if (d > 8) diff++
  if (d > maxDelta) maxDelta = d
}

const total = A.info.width * A.info.height
console.log(`размер: ${A.info.width}x${A.info.height}`)
console.log(`изменилось пикселей: ${diff} из ${total} (${((diff / total) * 100).toFixed(2)}%)`)
console.log(`максимальное отличие: ${maxDelta}`)
console.log(diff > 500 ? 'ИЗМЕНЕНИЯ ЕСТЬ — анимация идёт' : 'КАДРЫ ОДИНАКОВЫ — анимации нет')
