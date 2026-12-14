/**
 * Разбор Figma-HTML: ищет размытие, градиенты и анимации.
 *
 * Нужен, чтобы перенести в приложение не «похожий» вид, а тот же приём:
 * полупрозрачные панели с backdrop-blur и светящиеся пятна под ними.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const projectDir = resolve(here, '..', '..')
const designDir = join(projectDir, 'Новый дизайн')

for (const dir of readdirSync(designDir).filter((d) => d.startsWith('Дизайн'))) {
  const html = readFileSync(join(designDir, dir, 'index.html'), 'utf8')
  console.log(`\n===== ${dir} =====`)

  const backdrop = new Map()
  for (const m of html.matchAll(/backdrop-filter:\s*([^;"'}]+)/g)) {
    const v = m[1].trim()
    backdrop.set(v, (backdrop.get(v) ?? 0) + 1)
  }
  console.log('\nbackdrop-filter:')
  for (const [v, n] of [...backdrop].sort((a, b) => b[1] - a[1])) console.log(`  ${v}  ×${n}`)

  const anim = new Set()
  for (const m of html.matchAll(/animation:\s*([^;"'}]+)/g)) anim.add(m[1].trim())
  console.log('\nanimation:', anim.size ? [...anim].join(' | ') : 'нет')

  const kf = new Set()
  for (const m of html.matchAll(/@keyframes\s+([\w-]+)/g)) kf.add(m[1])
  console.log('keyframes:', kf.size ? [...kf].join(', ') : 'нет')

  // Градиенты с альфой — это и есть «стекло» и свечение.
  const grads = new Map()
  for (const m of html.matchAll(/linear-gradient\(([^)]{0,120})\)/g)) {
    const v = m[1].trim()
    grads.set(v, (grads.get(v) ?? 0) + 1)
  }
  console.log('\nlinear-gradient:')
  for (const [v, n] of [...grads].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`  ${v}  ×${n}`)

  const radial = new Map()
  for (const m of html.matchAll(/radial-gradient\(([^)]{0,120})\)/g)) {
    const v = m[1].trim()
    radial.set(v, (radial.get(v) ?? 0) + 1)
  }
  console.log('\nradial-gradient:')
  for (const [v, n] of [...radial].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`  ${v}  ×${n}`)

  // Элементы с размытием: их имена/контекст.
  console.log('\nконтекст blur(100px):')
  let i = 0
  let shown = 0
  while ((i = html.indexOf('blur(100px)', i)) >= 0 && shown < 3) {
    console.log('  …' + html.slice(Math.max(0, i - 260), i + 60).replace(/\s+/g, ' '))
    i += 10
    shown++
  }
}
