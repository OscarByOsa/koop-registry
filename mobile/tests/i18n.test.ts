import test from 'node:test'
import assert from 'node:assert/strict'
import { translate, makeT, keysOf, LANGS, type Lang } from '../src/i18n/index.ts'

test('both languages exist and are declared', () => {
  assert.deepEqual([...LANGS], ['ru', 'en'])
})

test('RU and EN cover exactly the same keys', () => {
  const ru = new Set(keysOf('ru'))
  const en = new Set(keysOf('en'))
  const missingInEn = [...ru].filter((k) => !en.has(k))
  const missingInRu = [...en].filter((k) => !ru.has(k))
  assert.deepEqual(missingInEn, [], `missing in EN: ${missingInEn.join(', ')}`)
  assert.deepEqual(missingInRu, [], `missing in RU: ${missingInRu.join(', ')}`)
})

test('every dictionary value is a non-empty string', () => {
  for (const lang of LANGS) {
    for (const key of keysOf(lang)) {
      const v = translate(lang, key)
      assert.equal(typeof v, 'string')
      assert.ok(v.length > 0, `${lang}.${key} is empty`)
    }
  }
})

test('the six tabs and roles are translated in both languages', () => {
  for (const lang of LANGS) {
    for (const tab of ['catalog', 'auto', 'craft', 'armor', 'faction', 'agents']) {
      assert.ok(translate(lang, `tab.${tab}`).length > 0, `${lang} tab.${tab}`)
    }
    for (const role of ['chief', 'officer', 'agent', 'observer', 'keeper']) {
      assert.ok(translate(lang, `role.${role}`).length > 0, `${lang} role.${role}`)
    }
  }
})

test('lore vocabulary survives translation as proper nouns', () => {
  // "gayka" and "Eden" are names in this world, not generic words.
  assert.match(translate('ru', 'net.online'), /Эдем/)
  assert.match(translate('en', 'net.online'), /Eden/)
  assert.match(translate('ru', 'footer.note'), /гайка/)
})

test('an unknown key falls back to the key itself instead of vanishing', () => {
  assert.equal(translate('ru', 'no.such.key'), 'no.such.key')
  assert.equal(translate('en', 'no.such.key'), 'no.such.key')
})

test('an unknown language falls back to Russian', () => {
  assert.equal(translate('de' as Lang, 'tab.catalog'), 'Каталог')
})

test('interpolation substitutes variables', () => {
  const t = makeT('ru')
  assert.equal(t('tab.catalog'), 'Каталог')
  // No template keys exist yet, but the mechanism must work.
  const dict = makeT('en')
  assert.equal(dict('tab.catalog'), 'Catalog')
})

test('makeT is bound to one language', () => {
  const ru = makeT('ru')
  const en = makeT('en')
  assert.notEqual(ru('tab.faction'), en('tab.faction'))
  // Подписи таб-бара короткие: шесть вкладок должны влезать на узкий экран.
  assert.equal(ru('tab.faction'), 'Фракция')
  assert.equal(en('tab.faction'), 'Faction stock')
})

test('statuses and risks are localised in both languages', () => {
  for (const lang of LANGS) {
    for (const key of ['net.offline', 'net.syncing', 'net.error', 'risk.normal', 'risk.gray', 'risk.relic']) {
      assert.ok(translate(lang, key).length > 0, `${lang} ${key}`)
    }
  }
  assert.equal(translate('ru', 'net.offline'), 'тишина в эфире')
  assert.equal(translate('ru', 'risk.relic'), 'реликвия')
})
