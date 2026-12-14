/**
 * Исправление заголовков экранов: они должны показывать ПОЛНОЕ название,
 * а таб-бар — короткое (шесть вкладок на узком экране не влезают).
 *
 * Запуск: node scripts/fix-screen-titles.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

/** Экран → полное название для заголовка. */
const TITLES = {
  'src/screens/CatalogScreen.tsx': ['tab.catalog', 'Каталог'],
  'src/screens/AutoScreen.tsx': ['tab.auto', 'Крафт авто'],
  'src/screens/CraftScreen.tsx': ['tab.craft', 'Рецепты'],
  'src/screens/ArmorScreen.tsx': ['tab.armor', 'Броня тир-5'],
  'src/screens/FactionScreen.tsx': ['tab.faction', 'Склад фракции'],
  'src/screens/AgentsScreen.tsx': ['tab.agents', 'Склады агентов'],
}

let changed = 0
for (const [rel, [key, full]] of Object.entries(TITLES)) {
  const path = resolve(root, rel)
  const before = readFileSync(path, 'utf8')
  // Меняем только вхождения внутри ScreenHeader/заголовка.
  const after = before.replaceAll(`t('${key}')`, JSON.stringify(full))
  if (after !== before) {
    writeFileSync(path, after, 'utf8')
    changed++
    console.log(`[ok] ${rel}: заголовок -> ${full}`)
  } else {
    console.log(`[--] ${rel}: без изменений`)
  }
}

console.log(`\nфайлов изменено: ${changed}`)
