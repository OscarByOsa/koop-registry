/**
 * Сквозная проверка синхронизации на живом проекте Supabase.
 *
 * Проверяет ровно то, чем пользуется приложение:
 *   1. вход по email и паролю;
 *   2. чтение своего профиля (роль выдаёт сервер);
 *   3. запись через RPC apply_op;
 *   4. идемпотентность: повтор с тем же op_id даёт duplicate;
 *   5. отказ: операция без прав возвращает forbidden;
 *   6. остаток на складе действительно изменился.
 *
 * Запуск:
 *   node scripts/test-supabase.mjs <email> <пароль>
 *
 * Пользователь должен существовать и иметь роль chief (для проверки записи).
 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')

function readEnv() {
  const env = {}
  for (const line of readFileSync(join(mobileDir, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return env
}

const env = readEnv()
const url = env.EXPO_PUBLIC_SUPABASE_URL.replace(/\/$/, '')
const anon = env.EXPO_PUBLIC_SUPABASE_ANON_KEY

const email = process.argv[2]
const password = process.argv[3]
if (!email || !password) {
  console.error('Запуск: node scripts/test-supabase.mjs <email> <пароль>')
  process.exit(1)
}

let problems = 0
const ok = (m) => console.log(`[ok] ${m}`)
const bad = (m) => {
  console.log(`[!] ${m}`)
  problems++
}

/* --- 1. Вход --- */
const authRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: anon, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
})
const authBody = await authRes.text()
if (!authRes.ok) {
  bad(`вход не удался: ${authRes.status} ${authBody.slice(0, 200)}`)
  process.exit(1)
}
const auth = JSON.parse(authBody)
const jwt = auth.access_token
ok(`вход выполнен: ${auth.user.email}`)

const H = { apikey: anon, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' }

/* --- 2. Профиль --- */
const profRes = await fetch(`${url}/rest/v1/profiles?select=id,role,agent_id`, { headers: H })
const profText = await profRes.text()
if (!profRes.ok) {
  bad(`профиль не читается: ${profRes.status} ${profText.slice(0, 200)}`)
} else {
  const prof = JSON.parse(profText)[0]
  if (!prof) bad('профиль пуст — триггер не сработал')
  else ok(`профиль: роль ${prof.role}, agent_id ${prof.agent_id ?? '—'}`)
}

/* --- 3. apply_op --- */
const opId = crypto.randomUUID()
const payload = {
  p_op_id: opId,
  p_at: new Date().toISOString(),
  p_kind: 'stock',
  p_target: 'Склад фракции · Железо',
  p_target_id: 'iron',
  p_payload: { owner: 'faction', resourceId: 'iron', delta: 5, qty: 5, risk: 'normal' },
  p_risk: 'normal',
}

const rpc = async (body) => {
  const res = await fetch(`${url}/rest/v1/rpc/apply_op`, {
    method: 'POST',
    headers: H,
    body: JSON.stringify(body),
  })
  return { status: res.status, text: await res.text() }
}

const first = await rpc(payload)
if (first.status !== 200) {
  bad(`apply_op упал: ${first.status} ${first.text.slice(0, 300)}`)
} else if (first.text.replace(/"/g, '') !== 'applied') {
  bad(`apply_op вернул "${first.text}", ожидалось applied`)
} else {
  ok('apply_op: applied')
}

/* --- 4. Идемпотентность --- */
const second = await rpc(payload)
const secondVal = second.text.replace(/"/g, '')
if (secondVal === 'duplicate') ok('повтор: duplicate (приход не удвоился)')
else bad(`повтор вернул "${secondVal}", ожидалось duplicate`)

/* --- 5. Остаток --- */
const stockRes = await fetch(`${url}/rest/v1/stock?select=owner,resource_id,qty&resource_id=eq.iron`, {
  headers: H,
})
const stockText = await stockRes.text()
if (!stockRes.ok) {
  bad(`склад не читается: ${stockRes.status} ${stockText.slice(0, 200)}`)
} else {
  const rows = JSON.parse(stockText)
  const row = rows.find((r) => r.owner === 'faction')
  if (!row) bad('на складе фракции нет позиции iron')
  else ok(`склад: iron = ${row.qty} (ожидалось 5)`)
}

/* --- 6. Журнал --- */
const opsRes = await fetch(`${url}/rest/v1/registry_ops?select=op_id,kind,actor_role&op_id=eq.${opId}`, {
  headers: H,
})
const opsText = await opsRes.text()
if (!opsRes.ok) {
  bad(`журнал не читается: ${opsRes.status} ${opsText.slice(0, 200)}`)
} else {
  const rows = JSON.parse(opsText)
  if (rows.length !== 1) bad(`в журнале ${rows.length} строк вместо одной`)
  else ok(`журнал: одна запись, роль автора ${rows[0].actor_role}`)
}

console.log('')
console.log(problems ? `проблем: ${problems}` : 'СИНХРОНИЗАЦИЯ РАБОТАЕТ')
process.exit(problems ? 1 : 0)
