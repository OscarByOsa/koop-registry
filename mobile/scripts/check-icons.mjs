/**
 * Проверка покрытия: у каждого ресурса прайса есть иконка.
 *
 * Важно: в seed.ts слово `id` встречается и у тиров (`{ id: "junk", name: "Хлам"`),
 * поэтому наивный regex ловит тиры. Читаем ресурсы из исполненного модуля —
 * это точный источник.
 *
 * Запуск: node scripts/check-icons.mjs
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CATALOG } from '../src/db/seed.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

const registry = readFileSync(resolve(root, 'src/theme/itemIcons.ts'), 'utf8')
const icons = new Set([...registry.matchAll(/"([a-z0-9_]+)":\s*require/g)].map((m) => m[1]))

const resourceIds = CATALOG.map((r) => r.id)
const missing = resourceIds.filter((id) => !icons.has(id))

console.log(`ресурсов в прайсе: ${resourceIds.length}`)
console.log(`иконок в реестре:  ${icons.size}`)
console.log(`без иконки:        ${missing.length}`)
if (missing.length) console.log('  ' + missing.join(', '))

const orphan = [...icons].filter((id) => !resourceIds.includes(id))
console.log(`иконок без ресурса: ${orphan.length}`)

process.exit(missing.length ? 1 : 0)
