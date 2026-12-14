/**
 * РџРѕРёСЃРє С„Р°Р№Р»РѕРІ СЃ РёСЃРїРѕСЂС‡РµРЅРЅРѕР№ РєРѕРґРёСЂРѕРІРєРѕР№.
 *
 * РљР°Рє РІС‹РіР»СЏРґРёС‚ РїРѕСЂС‡Р°: СЂСѓСЃСЃРєРёР№ UTF-8 С‚РµРєСЃС‚ РїСЂРѕС‡РёС‚Р°Р»Рё РєР°Рє CP1251 Рё СЃРѕС…СЂР°РЅРёР»Рё
 * РѕР±СЂР°С‚РЅРѕ РІ UTF-8. В«Р РµРµСЃС‚СЂВ» РїСЂРµРІСЂР°С‰Р°РµС‚СЃСЏ РІ В«Р  Р ВµР ВµРЎРѓРЎвЂљРЎР‚В».
 *
 * Р’Р°Р¶РЅРѕ РЅРµ РїСѓС‚Р°С‚СЊ РїРѕСЂС‡Сѓ СЃ РЅРѕСЂРјР°Р»СЊРЅС‹Рј СЂСѓСЃСЃРєРёРј С‚РµРєСЃС‚РѕРј: Р±СѓРєРІС‹ В«Р В» Рё В«РЎВ» СЃР°РјРё РїРѕ
 * СЃРµР±Рµ РѕР±С‹С‡РЅС‹, Р° С‚РёРїРѕРіСЂР°С„СЃРєРѕРµ С‚РёСЂРµ В«вЂ”В» (U+2014) РµСЃС‚СЊ РІ РєР°Р¶РґРѕРј РІС‚РѕСЂРѕРј
 * РєРѕРјРјРµРЅС‚Р°СЂРёРё. РџРѕСЌС‚РѕРјСѓ РїСЂРёР·РЅР°Рє РїРѕСЂС‡Рё вЂ” РєРѕРЅРєСЂРµС‚РЅС‹Рµ В«РѕСЃРєРѕР»РѕС‡РЅС‹РµВ» СЃРёРјРІРѕР»С‹,
 * РєРѕС‚РѕСЂС‹С… РІ СЂСѓСЃСЃРєРѕРј С‚РµРєСЃС‚Рµ РЅРµ Р±С‹РІР°РµС‚:
 *   Вµ В· С• В· С“ В· Р‰ В· РЉ В· РЊ В· Р‹ В· РЏ В· С’ В· С™ В· Сљ В· Сњ В· С› В· Сџ В· вЂ№ В· вЂє В· С•
 * (СЌС‚Рѕ CP1251-СЃРёРјРІРѕР»С‹, РїРѕРїР°РІС€РёРµ РІ UTF-8 РїСЂРё РѕР±СЂР°С‚РЅРѕРј С‡С‚РµРЅРёРё).
 *
 * Р—Р°РїСѓСЃРє: node scripts/check-encoding.mjs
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
    else if (/\.(ts|tsx|json|md)$/.test(p)) out.push(p)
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
    /* РЅРµС‚ С„Р°Р№Р»Р° */
  }
}

/**
 * В«РћСЃРєРѕР»РєРёВ» CP1251, РєРѕС‚РѕСЂС‹С… РЅРµ Р±С‹РІР°РµС‚ РІ РЅРѕСЂРјР°Р»СЊРЅРѕРј СЂСѓСЃСЃРєРѕРј С‚РµРєСЃС‚Рµ.
 *
 * РџРѕСЂС‡Р° В«Р РµРµСЃС‚СЂВ» в†’ В«Р  Р ВµР ВµРЎРѓРЎвЂљРЎР‚В» РІСЃРµРіРґР° СЃРѕРґРµСЂР¶РёС‚ Вµ (U+00B5) вЂ” СЌС‚Рѕ Р±Р°Р№С‚ 0xB5
 * CP1251, РїРѕРїР°РІС€РёР№ РІ UTF-8. РўР°РєРёРµ СЃРёРјРІРѕР»С‹ Рё РµСЃС‚СЊ РЅР°РґС‘Р¶РЅС‹Р№ РїСЂРёР·РЅР°Рє.
 *
 * РЎРѕР·РЅР°С‚РµР»СЊРЅРѕ РќР• РІРєР»СЋС‡Р°РµРј В«вЂ”В», В«В«В», В«В»В», В«вЂ¦В»: РѕРЅРё Р·Р°РєРѕРЅРЅС‹.
 * РЎРѕР·РЅР°С‚РµР»СЊРЅРѕ РќР• Р»РѕРІРёРј РїР°СЂС‹ РІРёРґР° В«РЎ СѓВ»: СЌС‚Рѕ РѕР±С‹С‡РЅС‹Р№ СЂСѓСЃСЃРєРёР№ С‚РµРєСЃС‚
 * (В«РЎ СѓС‡С‘С‚РѕРјВ»), Рё СЌРІСЂРёСЃС‚РёРєР° РїРѕ РїР°СЂР°Рј РґР°С‘С‚ Р»РѕР¶РЅС‹Рµ СЃСЂР°Р±Р°С‚С‹РІР°РЅРёСЏ.
 */
const SHARDS = /[\u00b5\u0455\u0453\u0409\u040a\u040c\u040b\u040f\u0452\u0459\u045a\u045c\u045b\u045f\u2039\u203a]/

let bad = 0
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  const lines = text.split('\n')
  const hits = []
  lines.forEach((line, i) => {
    if (SHARDS.test(line)) hits.push({ line: i + 1, text: line.trim().slice(0, 100) })
  })
  if (hits.length) {
    bad++
    console.log(`\nвњ– ${relative(root, file).replace(/\\/g, '/')} вЂ” ${hits.length} СЃС‚СЂРѕРє`)
    for (const h of hits.slice(0, 4)) console.log(`   ${h.line}: ${h.text}`)
  }
}

console.log(`\nfiles with mojibake: ${bad}`)
process.exit(bad ? 1 : 0)
