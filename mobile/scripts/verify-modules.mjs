/**
 * Проверка целостности: импортирует КАЖДЫЙ чистый модуль проекта.
 *
 * Ограничение среды: TypeScript-компилятора нет (нет сети для установки).
 * Зато Node 24 умеет срезать типы, поэтому мы можем реально исполнить модули
 * и поймать синтаксис, битые импорты и обращения к отсутствующим экспортам.
 * Это не замена `tsc`, но это проверка, а не обещание.
 *
 * Модуль считается «нативным», если он импортирует react / react-native /
 * expo-* / zustand: такие файлы исполняются только в Metro. Всё остальное
 * обязано загрузиться здесь.
 *
 * Запуск: node scripts/verify-modules.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const srcDir = resolve(here, '../src')

/** Пакеты, доступные только внутри React Native. */
const NATIVE_DEPS = /from\s+['"](react|react-native|react-native-[\w-]+|expo[\w-]*|@react-navigation\/[\w-]+|@shopify\/[\w-]+|zustand)['"]/

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (p.endsWith('.ts') || p.endsWith('.tsx')) out.push(p)
  }
  return out
}

const relOf = (f) => relative(srcDir, f).replace(/\\/g, '/')
const isNative = (f) => f.endsWith('.tsx') || NATIVE_DEPS.test(readFileSync(f, 'utf8'))

const files = walk(srcDir)
const pure = files.filter((f) => !isNative(f))
const native = files.filter(isNative)

let failed = 0
let loaded = 0

for (const f of pure) {
  try {
    await import(pathToFileURL(f).href)
    loaded++
  } catch (e) {
    failed++
    console.error(`FAIL ${relOf(f)}\n     ${e instanceof Error ? e.message : e}`)
  }
}

console.log(`\npure modules loaded: ${loaded}/${pure.length}`)
console.log(`native/ui modules skipped (need Metro): ${native.length}`)
for (const f of native) console.log('  · ' + relOf(f))
process.exit(failed ? 1 : 0)
