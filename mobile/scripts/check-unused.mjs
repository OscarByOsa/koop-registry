/**
 * Поиск неиспользуемых импортов.
 *
 * `tsc` с `noUnusedLocals` в этой среде недоступен, а лишний импорт — это
 * ошибка линта в CI. Скрипт сверяет каждое импортированное имя с телом файла.
 *
 * Запуск: node scripts/check-unused.mjs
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

const targets = [resolve(root, 'src'), resolve(root, 'App.tsx'), resolve(root, 'index.ts')]
const files = []
for (const t of targets) {
  try {
    if (statSync(t).isDirectory()) files.push(...walk(t))
    else files.push(t)
  } catch {
    // Файла нет — пропускаем.
  }
}

let total = 0

for (const file of files) {
  const text = readFileSync(file, 'utf8')
  const rel = relative(root, file).replace(/\\/g, '/')

  for (const m of text.matchAll(/^import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"][^'"]+['"]/gm)) {
    const clause = m[1]
    // Тело файла без самой инструкции импорта.
    const body = text.slice(0, m.index) + text.slice(m.index + m[0].length)
    const names = []

    const braces = clause.match(/\{([^}]*)\}/)
    if (braces) {
      for (const part of braces[1].split(',')) {
        const seg = part.trim().replace(/^type\s+/, '')
        if (!seg) continue
        names.push(seg.split(/\s+as\s+/).pop().trim())
      }
    }
    const before = clause.split('{')[0].replace(/,\s*$/, '').trim()
    if (before && !before.startsWith('*')) names.push(before)

    for (const name of names) {
      if (!name || name === 'type') continue
      // `React` нужен для JSX в классическом рантайме и для типов JSX;
      // его «неиспользованность» в теле — нормальный случай, не ошибка.
      if (name === 'React') continue
      const re = new RegExp(`\\b${name.replace(/[$]/g, '\\$')}\\b`)
      if (!re.test(body)) {
        console.log(`${rel}: unused "${name}"`)
        total++
      }
    }
  }
}

console.log(`\nunused imports: ${total}`)
process.exit(total ? 1 : 0)
