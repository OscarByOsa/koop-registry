/**
 * Проверка настроек Supabase.
 *
 * Важно понимать разделение:
 *
 *  - **Анонимный запрос (только publishable-ключ) ОБЯЗАН получать 401.**
 *    Ключ `sb_publishable_...` — не JWT, поэтому PostgREST видит роль `anon`,
 *    а у неё нет прав на таблицы. Это защита, а не поломка.
 *  - **Запрос с токеном пользователя** идёт как `authenticated`, и уже RLS
 *    решает, что ему можно.
 *
 * Поэтому здесь проверяется: проект жив, auth настроен, схема создана
 * (таблицы существуют — 404 значит «нет таблицы», 401 значит «есть, но
 * закрыта»), функция apply_op объявлена. Права проверяются отдельно,
 * с настоящим пользователем: scripts/test-supabase.mjs.
 *
 * Запуск: node scripts/check-supabase.mjs
 */
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')

function readEnv() {
  const path = join(mobileDir, '.env')
  if (!existsSync(path)) {
    console.error('Нет mobile/.env — создайте его (см. docs/SUPABASE.md)')
    process.exit(1)
  }
  const env = {}
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return env
}

const env = readEnv()
const url = (env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '')
const key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''

if (!url || !key) {
  console.error('В .env нет EXPO_PUBLIC_SUPABASE_URL или EXPO_PUBLIC_SUPABASE_ANON_KEY')
  process.exit(1)
}

console.log(`проект: ${url}`)
console.log(`ключ:   ${key.slice(0, 16)}… (${key.length} символов)\n`)

let problems = 0
const fail = (m) => {
  console.log(`[!] ${m}`)
  problems++
}

const get = async (path, headers = {}) => {
  const res = await fetch(`${url}${path}`, { headers: { apikey: key, ...headers } })
  return { status: res.status, body: await res.text() }
}

/* --- 1. Проект жив и auth настроен --- */
const auth = await get('/auth/v1/settings')
if (auth.status !== 200) {
  fail(`проект недоступен: ${auth.status}`)
} else {
  console.log('[ok] проект доступен, auth отвечает')
  try {
    const s = JSON.parse(auth.body)
    if (s.mailer_autoconfirm === true) {
      console.log('[ok] подтверждение email выключено — регистрация сразу даёт вход')
    } else {
      fail('подтверждение email включено: после регистрации нужно перейти по ссылке из письма')
    }
    if (s.external?.email) console.log('[ok] вход по email включён')
    else fail('вход по email выключен')
  } catch {
    /* настройки не критичны */
  }
}

/* --- 2. Схема создана --- */
const TABLES = ['profiles', 'registry_ops', 'stock', 'prices']
let missing = 0
for (const table of TABLES) {
  const r = await get(`/rest/v1/${table}?select=*&limit=1`, { Authorization: `Bearer ${key}` })
  if (r.status === 404) {
    fail(`${table}: таблицы нет`)
    missing++
  } else {
    // 401 здесь ожидаем: анонимная роль не имеет прав, RLS закрывает доступ.
    console.log(`[ok] ${table}: существует (${r.status} для анонима — так и должно быть)`)
  }
}

/* --- 3. Функция apply_op --- */
// Вызываем с полным набором аргументов: пустой {} даёт PGRST202 «нет функции
// с такими аргументами» даже когда функция есть — это сбивает с толку.
const rpcRes = await fetch(`${url}/rest/v1/rpc/apply_op`, {
  method: 'POST',
  headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    p_op_id: '00000000-0000-0000-0000-000000000000',
    p_at: new Date(0).toISOString(),
    p_kind: 'stock',
    p_target: 'probe',
    p_target_id: 'probe',
    p_payload: {},
    p_risk: 'normal',
  }),
})
const rpcBody = await rpcRes.text()
// PGRST202 — «функции нет». Всё остальное (forbidden, 401, 403) значит, что
// функция объявлена: аноним просто не имеет права её вызывать.
if (rpcBody.includes('PGRST202')) {
  fail('функция apply_op: не создана')
} else {
  console.log(`[ok] функция apply_op: существует (${rpcRes.status})`)
}

/* --- 4. Анонимный доступ закрыт (это хорошо) --- */
const anon = await get('/rest/v1/profiles?select=*&limit=1', { Authorization: `Bearer ${key}` })
if (anon.status === 200 && anon.body !== '[]') {
  fail('анонимный ключ ЧИТАЕТ профили — RLS не защищает данные')
} else {
  console.log('[ok] анонимный доступ к данным закрыт')
}

console.log('')
if (missing === TABLES.length) {
  console.log('СХЕМА НЕ ПРИМЕНЕНА.')
  console.log('  node scripts/apply-schema.mjs   (нужен SUPABASE_ACCESS_TOKEN)')
  console.log('или вставьте mobile/supabase/schema.sql в SQL Editor.')
  process.exit(1)
}

if (problems) {
  console.log(`проблем: ${problems} — см. отметки [!] выше`)
  process.exit(1)
}

console.log('НАСТРОЙКИ В ПОРЯДКЕ.')
console.log('Права проверяются с живым пользователем:')
console.log('  node scripts/test-supabase.mjs <email> <пароль>')
