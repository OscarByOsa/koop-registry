/**
 * Восстановление файлов, испорченных двойным перекодированием.
 *
 * Эта версия умеет ЧИТАТЬ уже испорченный текст: порча — это UTF-8 байты,
 * прочитанные как CP1251. Значит обратная операция: закодировать текущий
 * текст в CP1251 (получим исходные UTF-8 байты) и декодировать их как UTF-8.
 *
 * В отличие от первой версии, здесь нет фиксированного списка файлов —
 * обходим весь src и App.tsx, поэтому пропустить испорченный файл нельзя.
 *
 * Запуск:
 *   node scripts/repair-encoding.mjs          # показать
 *   node scripts/repair-encoding.mjs --write  # записать
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const write = process.argv.includes('--write')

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

/** Таблица CP1251 → Unicode для старших 128 позиций. */
const CP1251_HIGH =
  'ЂЃ‚ѓ„…†‡€‰Љ‹ЊЌЋЏђ‘’“”•–—\u0098™љ›њќћџ\u00a0ЎўЈ¤Ґ¦§Ё©Є«¬\u00ad®Ї°±Ііґµ¶·ё№є»јЅѕї'

/** Unicode → байт CP1251. */
const TO_CP1251 = new Map()
for (let i = 0; i < 128; i++) TO_CP1251.set(i, i)
for (let i = 0; i < CP1251_HIGH.length; i++) TO_CP1251.set(CP1251_HIGH.charCodeAt(i), 128 + i)
for (let i = 0; i < 64; i++) TO_CP1251.set(0x0410 + i, 0xc0 + i)

/**
 * Символы вне CP1251, которые при порче распались на несколько «осколков».
 * Собираем их обратно ДО перекодирования.
 */
const SEQUENCES = [
  ['в‰Ґ', '≥'],
  ['в‰¤', '≤'],
  ['в†’', '→'],
  ['в†ђ', '←'],
  ['вЂ“', '–'],
  ['вЂ”', '—'],
  ['вЂ¦', '…'],
  ['вЂў', '•'],
  ['в„–', '№'],
  ['в€™', '™'],
  ['РІСљвЂњ', '✓'],
  ['РІСљвЂ”', '✗'],
  ['Р’В«', '«'],
  ['Р’В»', '»'],
  ['Р’В·', '·'],
  ['РІвЂ вЂ™', '↻'],
]

/** «Осколки», которых не бывает в нормальном русском тексте. */
const SHARD = /[\u00b5\u0455\u0453\u0409\u040a\u040c\u040b\u040f\u0452\u0459\u045a\u045c\u045b\u045f\u2039\u203a]/
/** Двойная порча: «Р РµРµС» — заглавные Р/С вперемешку с осколками. */
const DOUBLE = /Р[а-яё\u0080-\u00BF]{1,3}[РС][\u0080-\u00BF]/
/** Нормальный русский. */
const GOOD_RU = /[а-яёА-ЯЁ]{4,}/

let repaired = 0
let skipped = 0

/** Один проход обратного перекодирования. Возвращает null, если байты не UTF-8. */
function unshift(text) {
  let body = text.replace(/\ufeff/g, '')
  for (const [broken, good] of SEQUENCES) body = body.split(broken).join(good)

  const bytes = Buffer.allocUnsafe(body.length)
  for (let i = 0; i < body.length; i++) {
    const b = TO_CP1251.get(body.charCodeAt(i))
    bytes[i] = b === undefined ? 0x3f : b
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

const isClean = (text) => !SHARD.test(text) && !DOUBLE.test(text) && GOOD_RU.test(text)

for (const file of files) {
  const rel = relative(root, file).replace(/\\/g, '/')
  const original = readFileSync(file, 'utf8')

  if (!SHARD.test(original) && !DOUBLE.test(original)) continue

  // Порча могла случиться дважды (файл испортили, восстановили, испортили
  // снова). Пробуем до трёх проходов и берём первый чистый результат.
  let current = original
  let fixedText = null
  for (let pass = 1; pass <= 3; pass++) {
    const next = unshift(current)
    if (!next) break
    current = next
    if (isClean(current)) {
      fixedText = current
      break
    }
  }

  if (!fixedText) {
    console.log(`[!] ${rel}: не восстанавливается однозначно`)
    skipped++
    continue
  }

  console.log(`[ok] ${rel}: ${original.length} -> ${fixedText.length} символов`)
  if (write) writeFileSync(file, fixedText, 'utf8')
  repaired++
}

console.log(`\nвосстановлено: ${repaired}, пропущено: ${skipped}`)
if (!write && repaired) console.log('запустите с --write, чтобы записать')
