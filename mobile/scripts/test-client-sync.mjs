/**
 * Проверка КЛИЕНТСКОГО кода синхронизации на живом сервере.
 *
 * Отличие от test-write-live.mjs: там проверялся сервер прямыми запросами,
 * здесь — настоящий путь приложения: `createSupabaseTransport` + `flush` из
 * src/services/supabase.ts и src/services/sync.ts, с реальным JWT из входа.
 *
 * Это ловит ошибки именно в клиенте: неверный URL RPC, не тот заголовок,
 * неправильный разбор ответа, потеря операции в очереди.
 *
 * Запуск:
 *   $env:SUPABASE_ACCESS_TOKEN="sbp_..."
 *   node scripts/test-client-sync.mjs
 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSupabaseTransport, interpretRpc, configFromEnv } from '../src/services/supabase.ts'
import { flush, nextBatch, describeStatus } from '../src/services/sync.ts'

const here = dirname(fileURLToPath(import.meta.url))
const mobileDir = resolve(here, '..')

const env = {}
for (const line of readFileSync(join(mobileDir, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

const token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) {
  console.error('Нужен SUPABASE_ACCESS_TOKEN')
  process.exit(1)
}

const ref = 'tuwfeongqmbicvkomuzu'
const url = `https://${ref}.supabase.co`
const anon = env.EXPO_PUBLIC_SUPABASE_ANON_KEY
const PASSWORD = 'KoopTest123456'

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${res.status}: ${text.slice(0, 300)}`)
  return JSON.parse(text)
}

let problems = 0
const bad = (m) => {
  console.log(`[!] ${m}`)
  problems++
}

try {
  /* --- Готовим Глав --- */
  const email = 'zzz-client@koop.local'
  await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  await sql(`update profiles set role='chief' where id in (select id from auth.users where email='${email}')`)

  /* --- Вход, как в приложении --- */
  const loginRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  const session = await loginRes.json()
  console.log(`[ok] вход: ${email}`)

  /* --- Конфиг из .env, как в приложении --- */
  const config = configFromEnv(env, session.access_token)
  if (!config) {
    bad('configFromEnv вернул null — .env не читается приложением')
    process.exit(1)
  }
  console.log('[ok] configFromEnv собрал конфиг из .env')

  /* --- Настоящий транспорт приложения --- */
  const transport = createSupabaseTransport(config, fetch)

  const opId = crypto.randomUUID()
  const op = {
    opId,
    at: new Date().toISOString(),
    actorId: session.user.id,
    actorRole: 'chief',
    kind: 'price',
    target: 'Железо',
    targetId: 'iron',
    payload: { resourceId: 'iron', price: 4321, risk: 'normal' },
    attempts: 0,
  }

  console.log('\nотправляем операцию через транспорт приложения…')
  const outcomes = await transport.push([op])
  console.log(`  ответ: ${JSON.stringify(outcomes[0])}`)

  if (outcomes[0].status !== 'applied') {
    bad(`транспорт вернул "${outcomes[0].status}" вместо applied`)
  } else {
    console.log('[ok] транспорт: applied')
  }

  /* --- Повтор: идемпотентность --- */
  const again = await transport.push([op])
  if (again[0].status === 'duplicate') console.log('[ok] повтор: duplicate')
  else bad(`повтор: "${again[0].status}"`)

  /* --- Полный цикл flush --- */
  // targetId обязан совпадать с payload.resourceId: сервер пишет цену по
  // p_target_id, а не по payload. В приложении это всегда так (setPrice
  // передаёт resourceId и как targetId).
  const op2 = {
    ...op,
    opId: crypto.randomUUID(),
    targetId: 'gold',
    payload: { resourceId: 'gold', price: 555, risk: 'normal' },
  }
  const result = await flush([op2], transport)
  console.log(`\nflush: очередь после = ${result.queue.length}, убрано = ${result.dropped.length}`)
  if (result.queue.length !== 0) bad('flush не убрал применённую операцию из очереди')
  else console.log('[ok] flush убрал применённую операцию')
  if (result.dropped.some((d) => d.reason === 'applied')) console.log('[ok] причина удаления: applied')

  /* --- Статус для интерфейса --- */
  const label = describeStatus(result.state)
  console.log(`[ok] статус в интерфейсе: «${label.label}»`)

  /* --- Что реально в базе --- */
  const prices = await sql(`select resource_id, price from prices where resource_id in ('iron','gold') order by resource_id`)
  console.log('\nцены в базе:')
  for (const row of prices) console.log(`  ${row.resource_id} = ${row.price}`)

  const iron = prices.find((p) => p.resource_id === 'iron')
  const gold = prices.find((p) => p.resource_id === 'gold')
  if (iron?.price !== 4321) bad(`iron = ${iron?.price}, ожидалось 4321`)
  if (gold?.price !== 555) bad(`gold = ${gold?.price}, ожидалось 555`)

  /* --- nextBatch не отправит застрявшее --- */
  const stuck = [{ ...op, opId: crypto.randomUUID(), attempts: 8 }]
  if (nextBatch(stuck).length === 0) console.log('\n[ok] застрявшая операция не отправляется повторно')
  else bad('застрявшая операция всё ещё в партии')
} finally {
  console.log('\nуборка…')
  await sql(`
    delete from prices where resource_id in ('iron','gold');
    delete from registry_ops;
    delete from auth.users where email like 'zzz-%@koop.local';
  `)
}

console.log('')
console.log(problems ? `проблем: ${problems}` : 'КЛИЕНТСКАЯ СИНХРОНИЗАЦИЯ РАБОТАЕТ')
process.exit(problems ? 1 : 0)
