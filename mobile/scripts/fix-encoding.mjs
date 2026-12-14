/**
 * Восстановление файлов после порчи кодировки.
 *
 * Что произошло: файл в UTF-8 прочитали как CP1251 (русская локаль Windows) и
 * сохранили обратно в UTF-8. «Реестр» стало «Р РµРµСЃС‚СЂ».
 *
 * Обратная операция: взять текущий UTF-8 текст, закодировать его в CP1251
 * (получим исходные байты) и декодировать эти байты как UTF-8.
 *
 * Тонкость: символы, которых нет в CP1251 (≥, →, •, типографские кавычки),
 * при порче распались на несколько «мусорных» символов и обратно однозначно
 * не собираются. Для них держим таблицу известных соответствий. Если символ
 * неизвестен — подставляем «?», чтобы файл восстановился, а не потерялся.
 *
 * Скрипт проверяет результат: после восстановления мусорных символов быть не
 * должно, а нормальный русский текст — должен. Не прошедший проверку файл НЕ
 * перезаписывается.
 *
 * Запуск:
 *   node scripts/fix-encoding.mjs          # показать, что будет исправлено
 *   node scripts/fix-encoding.mjs --write  # записать
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const write = process.argv.includes('--write')

const files = [
  'src/navigation/RootNavigator.tsx',
  'src/screens/AgentsScreen.tsx',
  'src/screens/ArmorScreen.tsx',
  'src/screens/AuditScreen.tsx',
  'src/screens/AutoScreen.tsx',
  'src/screens/CatalogScreen.tsx',
  'src/screens/CraftScreen.tsx',
  'src/screens/DeficitScreen.tsx',
  'src/screens/FactionScreen.tsx',
  'src/screens/OnboardingScreen.tsx',
  'src/screens/RelicsScreen.tsx',
  'src/screens/ResourceCardScreen.tsx',
  'src/screens/ScannerScreen.tsx',
  'src/screens/SettingsScreen.tsx',
  'src/screens/ShadowScreen.tsx',
  'App.tsx',
]

/**
 * CP1251 — однобайтовая кодировка, но Node не умеет её нативно.
 * Строим таблицу: 128 старших позиций CP1251 → Unicode.
 */
const CP1251_HIGH =
  'ЂЃ‚ѓ„…†‡€‰Љ‹ЊЌЋЏђ‘’“”•–—\u0098™љ›њќћџ\u00a0ЎўЈ¤Ґ¦§Ё©Є«¬\u00ad®Ї°±Ііґµ¶·ё№є»јЅѕї'

/** Символ Unicode → байт CP1251. */
const UNICODE_TO_CP1251 = new Map()
for (let i = 0; i < 128; i++) UNICODE_TO_CP1251.set(i, i) // ASCII
for (let i = 0; i < CP1251_HIGH.length; i++) UNICODE_TO_CP1251.set(CP1251_HIGH.charCodeAt(i), 128 + i)
// Кириллица CP1251: А-я идёт непрерывно 0xC0..0xFF
for (let i = 0; i < 64; i++) UNICODE_TO_CP1251.set(0x0410 + i, 0xc0 + i)

/**
 * Символы вне CP1251, которые встречаются в наших файлах.
 * Ключ — как они выглядят после порчи (UTF-8-декодирование CP1251-байтов).
 */
const REPAIRS = new Map([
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
  ['В«', '«'],
  ['В»', '»'],
])

/** Строка → байты CP1251. Непредставимые символы заменяются на «?». */
function toCp1251(text) {
  const out = Buffer.allocUnsafe(text.length)
  let len = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    const byte = UNICODE_TO_CP1251.get(code)
    out[len++] = byte === undefined ? 0x3f /* ? */ : byte
  }
  return out.subarray(0, len)
}

/** Признак порчи: символы, которых в нормальном русском тексте не бывает. */
const MOJIBAKE =
  /[\u00b5\u0455\u0453\u0409\u040a\u040c\u040b\u040f\u0452\u0459\u045a\u045c\u045b\u045f\u2039\u203a]/

/** Нормальный русский текст. */
const GOOD_RU = /[а-яА-Я]{3,}/

let fixed = 0
let skipped = 0

for (const rel of files) {
  const path = resolve(root, rel)
  const original = readFileSync(path, 'utf8')

  if (!MOJIBAKE.test(original)) {
    console.log(`—  ${rel}: порчи не найдено`)
    skipped++
    continue
  }

  // PowerShell добавляет BOM (U+FEFF). Он не относится к тексту.
  let body = original.replace(/\ufeff/g, '')

  // Сначала собираем многобайтовые последовательности, которые CP1251 не знает.
  for (const [broken, good] of REPAIRS) body = body.split(broken).join(good)

  let repaired
  try {
    repaired = new TextDecoder('utf-8', { fatal: true }).decode(toCp1251(body))
  } catch (e) {
    console.log(`✖  ${rel}: не восстанавливается (${e.message})`)
    skipped++
    continue
  }

  // Контроль: мусор ушёл, русский текст появился.
  const stillBad = MOJIBAKE.test(repaired)
  const hasRu = GOOD_RU.test(repaired)
  if (stillBad || !hasRu) {
    console.log(`✖  ${rel}: результат не прошёл проверку (мусор=${stillBad}, русский=${hasRu})`)
    skipped++
    continue
  }

  console.log(`✓  ${rel}: восстановлен (${original.length} → ${repaired.length} символов)`)
  if (write) writeFileSync(path, repaired, 'utf8')
  fixed++
}

console.log(`\nвосстановлено: ${fixed}, пропущено: ${skipped}`)
if (!write && fixed) console.log('запустите с --write, чтобы записать изменения')
