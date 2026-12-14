/**
 * Применение SQL-схемы к проекту Supabase через Management API.
 *
 * Нужен personal access token (`sbp_...`) — secret key из проекта для
 * Management API не подходит (он даёт 401). Токен передаётся переменной
 * окружения SUPABASE_ACCESS_TOKEN и никогда не печатается.
 *
 * Запуск:
 *   $env:SUPABASE_ACCESS_TOKEN="sbp_..."
 *   node scripts/apply-schema.mjs
 *
 * Идемпотентно: схема написана через `if not exists` и `drop policy if exists`,
 * поэтому повторный запуск безопасен.
 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')

const token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) {
  console.error('Нет SUPABASE_ACCESS_TOKEN. Передайте personal access token (sbp_...) в переменной окружения.')
  process.exit(1)
}

/* --- Читаем .env, чтобы взять ref проекта --- */
function readEnv() {
  const env = {}
  for (const line of readFileSync(join(mobileDir, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return env
}

const env = readEnv()
const projectUrl = env.EXPO_PUBLIC_SUPABASE_URL ?? ''
const ref = projectUrl.replace(/^https:\/\//, '').split('.')[0]
if (!ref) {
  console.error('Не удалось определить ref проекта из EXPO_PUBLIC_SUPABASE_URL')
  process.exit(1)
}

const sql = readFileSync(join(mobileDir, 'supabase', 'schema.sql'), 'utf8')
console.log(`проект: ${ref}`)
console.log(`SQL: ${sql.length} символов\n`)

const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ query: sql }),
})

const body = await res.text()
console.log(`ответ: ${res.status}`)
if (!res.ok) {
  console.error(body.slice(0, 2000))
  process.exit(1)
}
console.log(body.slice(0, 500))
console.log('\nсхема применена')
