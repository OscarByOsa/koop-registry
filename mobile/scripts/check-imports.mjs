/**
 * Проверка импортов/экспортов без TypeScript-компилятора.
 *
 * `tsc` в этой среде недоступен, а самая вероятная ошибка в непроверенном
 * коде — «импортировали то, чего модуль не экспортирует» (переименовали
 * функцию, забыли `export`, опечатались в имени). Node такое ловит только у
 * чистых модулей; экраны и нативные файлы он не исполняет.
 *
 * Этот скрипт разбирает импорты и сверяет имена с экспортами целевого файла.
 * Это не замена `tsc` (типы не проверяются), но именно этот класс ошибок он
 * находит надёжно.
 *
 * Запуск: node scripts/check-imports.mjs
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const srcDir = resolve(root, 'src')

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(p)) out.push(p)
  }
  return out
}

const files = [...walk(srcDir)]
for (const extra of ['App.tsx', 'index.ts']) {
  const p = resolve(root, extra)
  if (existsSync(p)) files.push(p)
}

/** Все экспортируемые имена файла. */
function exportsOf(file) {
  const text = readFileSync(file, 'utf8')
  const names = new Set()

  for (const m of text.matchAll(
    /^\s*export\s+(?:declare\s+)?(?:async\s+)?(?:const|let|var|function|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm
  )) {
    names.add(m[1])
  }
  // `export { A }` и `export type { A }` — обе формы реэкспорта. Вторая
  // раньше не распознавалась, и проверка ругалась на живой тип.
  for (const m of text.matchAll(/^\s*export\s+(?:type\s+)?\{([^}]*)\}/gm)) {
    for (const part of m[1].split(',')) {
      const seg = part.trim()
      if (!seg) continue
      const asMatch = seg.match(/\bas\s+([A-Za-z_$][\w$]*)$/)
      names.add(asMatch ? asMatch[1] : seg.replace(/^type\s+/, '').trim())
    }
  }
  if (/^\s*export\s+default\b/m.test(text)) names.add('default')
  if (/^\s*export\s+\*\s+from/m.test(text)) names.add('*')

  return names
}

function resolveImport(fromFile, spec) {
  const base = resolve(dirname(fromFile), spec)
  const candidates = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c
  }
  return null
}

/**
 * Разбирает все `import ... from '<spec>'` файла.
 *
 * Идём по индексам вхождений `import`, а не регуляркой на весь файл: иначе
 * жадный захват перескакивает через несколько инструкций и «находит» чужие
 * имена в чужом модуле.
 */
function parseImports(text) {
  const out = []
  const re = /\bimport\b/g
  let m
  while ((m = re.exec(text))) {
    const start = m.index
    // Находим конец инструкции: первый `from '<spec>'` или конец строки.
    const rest = text.slice(start)
    const fromMatch = rest.match(/^import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/)
    if (!fromMatch) continue
    // Защита от перескока: в клаузе не должно быть слова import.
    if (/\bimport\b/.test(fromMatch[1])) continue

    out.push({ clause: fromMatch[1].trim(), spec: fromMatch[2] })
    re.lastIndex = start + fromMatch[0].length
  }
  return out
}

/** Имена, которые импорт требует от модуля. */
function wantedNames(clause) {
  const wanted = []
  // Убираем ведущий `type`.
  let c = clause.replace(/^type\s+/, '').trim()

  const braces = c.match(/\{([^}]*)\}/)
  if (braces) {
    for (const part of braces[1].split(',')) {
      const seg = part.trim().replace(/^type\s+/, '')
      if (!seg) continue
      const imported = seg.split(/\s+as\s+/)[0].trim()
      if (imported) wanted.push(imported)
    }
    c = c.replace(braces[0], '').trim()
  }

  // Всё, что осталось вне скобок: default и/или namespace.
  const withoutStar = c.replace(/\*\s+as\s+[\w$]+/g, '').replace(/^,|,$/g, '').trim()
  if (withoutStar && !/^\*$/.test(withoutStar)) {
    // `React` / `React,` — это default-импорт.
    if (/^[A-Za-z_$][\w$]*$/.test(withoutStar)) wanted.push('default')
  }
  return wanted
}

let problems = 0
let checked = 0

for (const file of files) {
  const text = readFileSync(file, 'utf8')
  const rel = relative(root, file).replace(/\\/g, '/')

  for (const { clause, spec } of parseImports(text)) {
    if (!spec.startsWith('.')) continue // пакеты проверяет npm/tsc

    const target = resolveImport(file, spec)
    if (!target) {
      problems++
      console.error(`MISSING MODULE ${rel}\n     -> ${spec}`)
      continue
    }

    const available = exportsOf(target)
    if (available.has('*')) continue

    for (const name of wantedNames(clause)) {
      checked++
      if (!available.has(name)) {
        problems++
        console.error(
          `MISSING EXPORT ${rel}\n     «${name}» нет в ${relative(root, target).replace(/\\/g, '/')}`
        )
      }
    }
  }
}

console.log(`\nimported names checked: ${checked}`)
console.log(`problems: ${problems}`)
process.exit(problems ? 1 : 0)
