/**
 * Сборка APK одной командой.
 *
 * Скрипт решает три проблемы, каждая из которых реально останавливала сборку
 * этого проекта на Windows:
 *
 *  1. JDK. Gradle из Expo SDK 54 требует Java 17–21, а в системе может стоять
 *     JDK 25. Ищем подходящий JDK и подставляем JAVA_HOME.
 *     Тонкость: `java -version` печатает версию в STDERR, поэтому читаем оба
 *     потока — иначе версия не находится вообще.
 *
 *  2. `node` в PATH. Если первым стоит обёртка Electron (DSH, VS Code и т.п.),
 *     codegen получает битый argv и падает на всех RN-модулях.
 *
 *  3. Длина пути Windows. CMake падает с «Filename longer than 260 characters»
 *     на путях вида C:\Users\...\node_modules\react-native-safe-area-context\...
 *     Решение — собирать с короткого диска (`subst K:`).
 *
 * Использование:
 *   node scripts/build-apk.mjs              # arm64-v8a, release
 *   node scripts/build-apk.mjs --all-abi    # все ABI (дольше вчетверо)
 *   node scripts/build-apk.mjs --debug      # debug-сборка
 */

import { execSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')
const projectDir = resolve(mobileDir, '..')

const args = process.argv.slice(2)
const allAbi = args.includes('--all-abi')
const isDebug = args.includes('--debug')
const variant = isDebug ? 'debug' : 'release'

const log = (msg) => console.log(msg)
const fail = (msg) => {
  console.error(`\n[ОШИБКА] ${msg}`)
  process.exit(1)
}

/** Ищет JDK 17–21. Читает stderr, потому что `java -version` пишет туда. */
function findJdk() {
  const candidates = [
    process.env.JAVA_HOME,
    'C:\\Users\\KZARENA\\jdk17',
    'C:\\Program Files\\Android\\Android Studio\\jbr',
    'C:\\Program Files\\Eclipse Adoptium\\jdk-17',
    'C:\\Program Files\\Java\\jdk-17',
    'C:\\Program Files\\Microsoft\\jdk-17',
  ].filter(Boolean)

  for (const dir of candidates) {
    const java = join(dir, 'bin', 'java.exe')
    if (!existsSync(java)) continue
    const res = spawnSync(java, ['-version'], { encoding: 'utf8' })
    const output = `${res.stderr ?? ''}${res.stdout ?? ''}`
    const version = output.match(/version "(\d+)/)?.[1]
    if (version && Number(version) >= 17 && Number(version) <= 21) {
      return { home: dir, version: Number(version) }
    }
  }
  return null
}

/** Каталог с настоящим node.exe (не обёртка Electron). */
function findNodeDir() {
  for (const dir of ['C:\\Program Files\\nodejs', 'C:\\Program Files (x86)\\nodejs']) {
    if (existsSync(join(dir, 'node.exe'))) return dir
  }
  return null
}

/** Короткий диск для сборки: спасает CMake от лимита 260 символов. */
function ensureShortDrive() {
  const drive = 'K:'
  try {
    const existing = execSync('subst', { encoding: 'utf8' })
    const line = existing.split(/\r?\n/).find((l) => l.toUpperCase().startsWith(drive))
    if (line) {
      if (line.includes(projectDir)) return { drive, dir: `${drive}\\mobile\\android` }
      execSync(`subst ${drive} /D`, { stdio: 'ignore' })
    }
    execSync(`subst ${drive} "${projectDir}"`, { stdio: 'ignore' })
    return { drive, dir: `${drive}\\mobile\\android` }
  } catch {
    return null
  }
}

/** Android SDK: local.properties, затем переменные окружения, затем типовой путь. */
function findAndroidSdk() {
  if (process.env.ANDROID_HOME) return process.env.ANDROID_HOME
  if (process.env.ANDROID_SDK_ROOT) return process.env.ANDROID_SDK_ROOT

  const localProps = join(mobileDir, 'android', 'local.properties')
  if (existsSync(localProps)) {
    const m = readFileSync(localProps, 'utf8').match(/sdk\.dir=(.+)/)
    if (m) return m[1].replace(/\\\\/g, '\\').replace(/\\:/g, ':').trim()
  }

  const guess = join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk')
  if (existsSync(guess)) return guess
  return null
}

function main() {
  log('=== Сборка APK «Реестр Кооперата» ===\n')

  const jdk = findJdk()
  if (!jdk) {
    fail(
      'Не найден JDK 17–21. Установите Temurin 17:\n' +
        '  https://adoptium.net/temurin/releases/?version=17\n' +
        'и повторите сборку.'
    )
  }
  log(`[ok] JDK ${jdk.version}: ${jdk.home}`)

  const nodeDir = findNodeDir()
  log(nodeDir ? `[ok] Node: ${nodeDir}` : '[!] Настоящий Node не найден, использую текущий')

  if (!existsSync(join(mobileDir, 'node_modules'))) fail('Нет node_modules. Выполните: npm install')

  const sdk = findAndroidSdk()
  if (!sdk || !existsSync(sdk)) {
    fail(
      'Не найден Android SDK. Укажите путь в mobile/android/local.properties:\n' +
        '  sdk.dir=C\\:\\\\Users\\\\<вы>\\\\AppData\\\\Local\\\\Android\\\\Sdk'
    )
  }
  log(`[ok] Android SDK: ${sdk}`)

  const short = ensureShortDrive()
  log(short ? `[ok] Короткий путь: ${short.drive} -> ${projectDir}` : '[!] subst недоступен, длинный путь')

  const androidDir = short ? short.dir : join(mobileDir, 'android')
  if (!existsSync(join(androidDir, 'gradlew.bat'))) {
    fail('Нет android/gradlew.bat. Выполните: npx expo prebuild --platform android')
  }

  // PATH: настоящий Node первым, обёртки Electron — вон.
  const pathParts = (process.env.PATH ?? '').split(';').filter(Boolean)
  const cleaned = pathParts.filter((p) => !/MASS AI[\\/]dsh[\\/]bin/i.test(p))
  const env = {
    ...process.env,
    JAVA_HOME: jdk.home,
    ANDROID_HOME: sdk,
    ANDROID_SDK_ROOT: sdk,
    PATH: [nodeDir, ...cleaned].filter(Boolean).join(';'),
    NODE_ENV: isDebug ? 'development' : 'production',
  }

  const abi = allAbi ? 'armeabi-v7a,arm64-v8a,x86,x86_64' : 'arm64-v8a'
  log(`\n> ABI: ${abi}`)
  log(`> Вариант: ${variant}`)
  log(`> Каталог: ${androidDir}\n`)

  const task = isDebug ? 'assembleDebug' : 'assembleRelease'
  const res = spawnSync(
    join(androidDir, 'gradlew.bat'),
    [task, '--no-daemon', `-PreactNativeArchitectures=${abi}`],
    { cwd: androidDir, env, stdio: 'inherit', shell: true }
  )

  if (res.status !== 0) fail(`Gradle завершился с кодом ${res.status}`)

  const apkPath = join(androidDir, 'app', 'build', 'outputs', 'apk', variant, `app-${variant}.apk`)
  if (!existsSync(apkPath)) fail(`APK не найден: ${apkPath}`)

  const outDir = join(projectDir, 'dist')
  mkdirSync(outDir, { recursive: true })
  const stamp = new Date().toISOString().slice(0, 10)
  const outFile = join(outDir, `koop-registry-${variant}-${stamp}.apk`)
  copyFileSync(apkPath, outFile)

  const size = (statSync(outFile).size / 1024 / 1024).toFixed(1)
  log('\n[ГОТОВО]')
  log(`  APK:    ${outFile}`)
  log(`  Размер: ${size} МБ`)
  log('\nУстановка на телефон (USB-отладка включена):')
  log(`  adb install -r "${outFile}"`)
}

main()
