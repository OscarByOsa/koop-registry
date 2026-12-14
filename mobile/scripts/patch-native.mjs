/**
 * Нативные правки после `expo prebuild`.
 *
 * `prebuild` пересоздаёт папку `android/` из `app.json` и стирает всё, что
 * правилось вручную. Эти правки нужны, но в `app.json` их не выразить:
 *
 *  1. **Подпись release-сборки.** По умолчанию Expo подписывает release
 *     debug-ключом. Со своим ключом APK обновляется поверх установленного,
 *     а не требует переустановки.
 *  2. **Одна архитектура.** Сборка под все четыре ABI занимает вчетверо
 *     больше времени и не нужна для телефона.
 *
 * Скрипт идемпотентен: повторный запуск ничего не ломает.
 *
 * Осторожно с регулярками: первая версия вставила `release` ВНУТРЬ `debug`,
 * потому что жадный `[\s\S]*?` захватил тело debug-блока. Здесь блок
 * signingConfigs заменяется целиком — так вложенность исключена.
 *
 * Запуск: node scripts/patch-native.mjs
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const androidDir = join(mobileDir, 'android')

if (!existsSync(androidDir)) {
  console.error('Нет папки android/. Сначала: npx expo prebuild --platform android')
  process.exit(1)
}

/* ---------- 1. Keystore ---------- */

const keystoreSrc = join(mobileDir, 'credentials', 'koop-release.keystore')
const keystoreDst = join(androidDir, 'app', 'koop-release.keystore')
if (existsSync(keystoreSrc)) {
  copyFileSync(keystoreSrc, keystoreDst)
  console.log('[ok] keystore скопирован в android/app/')
} else {
  console.log('[!] credentials/koop-release.keystore не найден — release подпишется debug-ключом')
}

/* ---------- 2. signingConfigs ---------- */

const gradlePath = join(androidDir, 'app', 'build.gradle')
if (!existsSync(gradlePath)) {
  console.error('Нет android/app/build.gradle')
  process.exit(1)
}

let gradle = readFileSync(gradlePath, 'utf8')

/** Готовый блок подписи: debug + release. */
const SIGNING_BLOCK = `signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        // Стабильный ключ Кооперата: APK обновляется поверх установленного,
        // а не требует переустановки. Для стора — EAS credentials.
        release {
            storeFile file('koop-release.keystore')
            storePassword 'koopcooperative'
            keyAlias 'koop'
            keyPassword 'koopcooperative'
        }
    }`

// Заменяем ВЕСЬ блок signingConfigs — так не бывает вложенности.
if (/signingConfigs\s*\{/.test(gradle)) {
  // Ищем парную закрывающую скобку, считая вложенность.
  const start = gradle.search(/signingConfigs\s*\{/)
  let depth = 0
  let end = -1
  for (let i = gradle.indexOf('{', start); i < gradle.length; i++) {
    if (gradle[i] === '{') depth++
    else if (gradle[i] === '}') {
      depth--
      if (depth === 0) {
        end = i
        break
      }
    }
  }
  if (end === -1) {
    console.error('[!] не удалось найти конец блока signingConfigs')
    process.exit(1)
  }
  gradle = gradle.slice(0, start) + SIGNING_BLOCK + gradle.slice(end + 1)
  console.log('[ok] signingConfigs заменён целиком')
} else {
  console.log('[!] блок signingConfigs не найден — проверьте build.gradle')
}

// debug-сборка должна подписываться debug-ключом, release — своим.
gradle = gradle.replace(/(debug\s*\{[\s\S]{0,120}?)signingConfig signingConfigs\.release/, '$1signingConfig signingConfigs.debug')
gradle = gradle.replace(/(release\s*\{[\s\S]{0,200}?)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.release')

const debugOk = /debug\s*\{[\s\S]{0,120}?signingConfig signingConfigs\.debug/.test(gradle)
const releaseOk = /release\s*\{[\s\S]{0,200}?signingConfig signingConfigs\.release/.test(gradle)
console.log(debugOk ? '[ok] debug -> debug-ключ' : '[!] debug подписывается не тем ключом')
console.log(releaseOk ? '[ok] release -> ключ Кооперата' : '[!] release подписывается не тем ключом')

writeFileSync(gradlePath, gradle, 'utf8')

/* ---------- 3. Одна архитектура ---------- */

const propsPath = join(androidDir, 'gradle.properties')
if (existsSync(propsPath)) {
  let props = readFileSync(propsPath, 'utf8')
  if (/reactNativeArchitectures=.*/.test(props)) {
    props = props.replace(/reactNativeArchitectures=.*/, 'reactNativeArchitectures=arm64-v8a')
  } else {
    props += '\nreactNativeArchitectures=arm64-v8a\n'
  }
  writeFileSync(propsPath, props, 'utf8')
  console.log('[ok] ABI: arm64-v8a')
}

console.log('\nнативные правки применены')
