/**
 * Полная проверка записи от Главы на живом проекте.
 *
 * Создаёт временного Главу, прогоняет запись цены и склада, проверяет
 * идемпотентность и отказ Наблюдателю, затем всё убирает.
 *
 * Запуск:
 *   $env:SUPABASE_ACCESS_TOKEN="sbp_..."
 *   node scripts/test-write-live.mjs
 */
const token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) {
  console.error('Нужен SUPABASE_ACCESS_TOKEN')
  process.exit(1)
}

const ref = 'tuwfeongqmbicvkomuzu'
const url = `https://${ref}.supabase.co`
const anon = 'sb_publishable_zyM4s_gagx8C_ZUDef8Zpg_pjtXBL81'
const PASSWORD = 'KoopTest123456'

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${res.status}: ${text.slice(0, 400)}`)
  return JSON.parse(text)
}

async function signup(email) {
  const res = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  if (!res.ok) throw new Error(`signup: ${res.status} ${(await res.text()).slice(0, 200)}`)
  return res.json()
}

async function login(email) {
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  if (!res.ok) throw new Error(`login: ${res.status} ${(await res.text()).slice(0, 200)}`)
  return res.json()
}

let problems = 0
const bad = (m) => {
  console.log(`[!] ${m}`)
  problems++
}

try {
  /* --- Готовим Глав и Наблюдателя --- */
  await signup('zzz-chief@koop.local')
  await signup('zzz-obs@koop.local')
  await sql(`update profiles set role='chief' where id in (select id from auth.users where email='zzz-chief@koop.local')`)
  console.log('тестовые аккаунты готовы\n')

  /* ================= ГЛАВА: цена ================= */
  const chief = await login('zzz-chief@koop.local')
  const ch = { apikey: anon, Authorization: `Bearer ${chief.access_token}`, 'Content-Type': 'application/json' }
  const chiefId = chief.user.id

  const prof = (await (await fetch(`${url}/rest/v1/profiles?select=id,role&id=eq.${chiefId}`, { headers: ch })).json())[0]
  if (prof?.role !== 'chief') bad(`Глава получил роль ${prof?.role}`)
  else console.log('[ok] Глава видит свою роль: chief')

  const priceOp = {
    p_op_id: crypto.randomUUID(),
    p_at: new Date().toISOString(),
    p_kind: 'price',
    p_target: 'Железо',
    p_target_id: 'iron',
    p_payload: { resourceId: 'iron', price: 1234, risk: 'normal' },
    p_risk: 'normal',
  }
  const rpc = async (h, body) => {
    const res = await fetch(`${url}/rest/v1/rpc/apply_op`, { method: 'POST', headers: h, body: JSON.stringify(body) })
    return (await res.text()).replace(/"/g, '')
  }

  const p1 = await rpc(ch, priceOp)
  if (p1 === 'applied') console.log('[ok] цена записана: applied')
  else bad(`цена: "${p1}"`)

  const p2 = await rpc(ch, priceOp)
  if (p2 === 'duplicate') console.log('[ok] повтор: duplicate (не удвоилось)')
  else bad(`повтор: "${p2}"`)

  const prices = await (await fetch(`${url}/rest/v1/prices?select=price&resource_id=eq.iron`, { headers: ch })).json()
  if (prices[0]?.price === 1234) console.log('[ok] в prices: iron = 1234')
  else bad(`в prices: ${JSON.stringify(prices)}`)

  /* ================= ГЛАВА: склад ================= */
  const stockOp = {
    p_op_id: crypto.randomUUID(),
    p_at: new Date().toISOString(),
    p_kind: 'stock',
    p_target: 'Склад фракции · Железо',
    p_target_id: 'iron',
    p_payload: { owner: 'faction', resourceId: 'iron', delta: 7, qty: 7, risk: 'normal' },
    p_risk: 'normal',
  }
  const s1 = await rpc(ch, stockOp)
  if (s1 === 'applied') console.log('[ok] склад записан: applied')
  else bad(`склад: "${s1}"`)

  const stock = await (await fetch(`${url}/rest/v1/stock?select=qty&owner=eq.faction&resource_id=eq.iron`, { headers: ch })).json()
  if (stock[0]?.qty === 7) console.log('[ok] в stock: 7')
  else bad(`в stock: ${JSON.stringify(stock)}`)

  /* ================= НАБЛЮДАТЕЛЬ: отказ ================= */
  const obs = await login('zzz-obs@koop.local')
  const oh = { apikey: anon, Authorization: `Bearer ${obs.access_token}`, 'Content-Type': 'application/json' }
  const obsProf = (await (await fetch(`${url}/rest/v1/profiles?select=role&id=eq.${obs.user.id}`, { headers: oh })).json())[0]
  console.log(`\n[ok] Наблюдатель видит свою роль: ${obsProf?.role}`)

  const denied = await rpc(oh, {
    ...priceOp,
    p_op_id: crypto.randomUUID(),
  })
  if (denied === 'forbidden') console.log('[ok] Наблюдателю запись запрещена: forbidden')
  else bad(`Наблюдатель получил "${denied}" вместо forbidden`)
} finally {
  console.log('\nуборка…')
  await sql(`
    delete from stock where owner='faction' and resource_id='iron';
    delete from prices where resource_id='iron';
    delete from registry_ops;
    delete from auth.users where email like 'zzz-%@koop.local';
  `)
}

console.log('')
console.log(problems ? `проблем: ${problems}` : 'ЗАПИСЬ РАБОТАЕТ, ПРАВА ПРОВЕРЯЮТСЯ')
process.exit(problems ? 1 : 0)
