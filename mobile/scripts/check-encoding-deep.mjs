/**
 * Глубокий поиск порчи кодировки.
 *
 * Первичная проверка ловит «осколки» (µ, ѕ, Ѓ). Но есть вторая форма порчи:
 * текст УЖЕ был испорчен один раз, а потом его испортили снова — тогда в нём
 * нет осколков, зато есть бессмысленные последовательности вида «Р РµРµС».
 *
 * Признак второй формы: подряд идут 4+ символа из набора {Р, С, а-я, ±, ·},
 * образующих слова, которых нет в русском («РѕР±РЅРѕРІР»). Практический тест:
 * в нормальном тексте доля заглавных «Р»/«С» внутри слова мала, а при порче
 * каждое слово начинается с «Р» или «С».
 *
 * Запуск: node scripts/check-encoding-deep.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(p)) out.push(p)
  }
  return out
}

const files = [...walk(resolve(root, 'src'))]
for (const extra of ['App.tsx', 'index.ts']) {
  const p = resolve(root, extra)
  try {
    if (statSync(p).isFile()) files.push(p)
  } catch {
    /* нет файла */
  }
}

/**
 * Слово-«мусор»: начинается с Р или С, содержит 4+ символов и внутри есть
 * ещё одна заглавная Р/С или спецсимвол CP1251.
 */
const GARBAGE_WORD = /(?:^|[\s"'`(])([РС][а-яёА-ЯЁ\u0080-\u00BF\u0400-\u045F]{2,}[РС\u0080-\u00BF][а-яёА-ЯЁ\u0080-\u00BF\u0400-\u045F]*)/

let bad = 0
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  const lines = text.split('\n')
  const hits = []
  lines.forEach((line, i) => {
    if (GARBAGE_WORD.test(line)) hits.push({ line: i + 1, text: line.trim().slice(0, 110) })
  })
  if (hits.length) {
    bad++
    console.log(`\n✖ ${relative(root, file).replace(/\\/g, '/')} — ${hits.length} строк`)
    for (const h of hits.slice(0, 5)) console.log(`   ${h.line}: ${h.text}`)
  }
}

console.log(`\nfiles with deep mojibake: ${bad}`)
process.exit(bad ? 1 : 0)
