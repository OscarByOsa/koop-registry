/**
 * Проверка подписей в ячейках сетки крафта.
 *
 * Ячейка 56×56 px, шрифт 9px, две строки — примерно 20 символов.
 * Подпись не должна обрываться посреди слова и должна оставаться узнаваемой.
 *
 * Запуск: node scripts/check-craft-labels.mjs
 */
import { craftsFor, seed } from '../src/db/site.ts'

/** Копия логики из CraftScreen — проверяем то, что увидит агент. */
function nameFor(itemId, craft) {
  const legend = craft.legend.find((l) => l.itemId === itemId)
  if (!legend) {
    const id = itemId.startsWith('ittems:') ? itemId.slice(7) : itemId
    return id.replace(/[_:]/g, ' ').slice(0, 20)
  }
  const name = legend.name
  if (name.length <= 18) return name
  const words = name.split(/\s+/)
  const core = words[words.length - 1]
  const head = words[0]
  if (core.length <= 7 && head.length > 6) return `${core} ${head.slice(0, 6)}.`
  if (core.length <= 18) return core
  return `${core.slice(0, 15)}.`
}

const crafts = craftsFor(seed)
let problems = 0

for (const craft of crafts) {
  console.log(`\n${craft.name}`)
  for (const row of craft.grid) {
    const cells = row.map((cell) => (cell ? nameFor(cell, craft) : 'Пусто'))
    for (const label of cells) {
      // Подпись не должна заканчиваться на «…» посреди слова.
      if (/[а-яё]\.\.\.$/.test(label)) {
        console.log(`  [!] обрыв посреди слова: «${label}»`)
        problems++
      }
      if (label.length > 20) {
        console.log(`  [!] слишком длинно (${label.length}): «${label}»`)
        problems++
      }
    }
    console.log(`  ${cells.map((c) => c.padEnd(18)).join('| ')}`)
  }
}

console.log(`\nпроблем: ${problems}`)
process.exit(problems ? 1 : 0)
