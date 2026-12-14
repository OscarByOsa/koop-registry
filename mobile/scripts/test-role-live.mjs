/**
 * Проверка роли на живом проекте: каждый видит СВОЮ роль.
 *
 * Воспроизводит баг, из-за которого Глава получал «Наблюдатель»:
 * политика `read_profile` разрешает читать ВСЕ профили Кооперата, поэтому
 * запрос без фильтра `id=eq.<uid>` возвращал первую строку таблицы — чужой
 * профиль. Здесь рядом показаны оба запроса, чтобы разница была видна.
 *
 * Запуск:
 *   $env:SUPABASE_ACCESS_TOKEN="sbp_..."
 *   node scripts/test-role-live.mjs
 *
 * Аккаунты создаются через обычный signup (как в приложении) и удаляются
 * в конце.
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

const USERS = [
  { email: 'zzz-observer@koop.local', role: 'observer' },
  { email: 'zzz-chief@koop.local', role: 'chief' },
]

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

/** Регистрация через GoTrue — так же, как это делает приложение. */
async function signup(email) {
  const res = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`signup ${email}: ${res.status} ${text.slice(0, 200)}`)
  return JSON.parse(text)
}

async function login(email) {
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`login ${email}: ${res.status} ${text.slice(0, 200)}`)
  return JSON.parse(text)
}

let problems = 0

try {
  console.log('создаём тестовые аккаунты через signup…')
  for (const u of USERS) await signup(u.email)

  // Роли выдаём в базе — как это делает Глава в Table Editor.
  await sql(`update profiles set role='chief' where id in (
    select id from auth.users where email='zzz-chief@koop.local')`)

  const all = await sql(`
    select u.email, p.role, p.created_at
    from profiles p join auth.users u on u.id = p.id
    order by p.created_at`)
  console.log('\nвсе профили в порядке created_at:')
  for (const row of all) console.log(`  ${row.email.padEnd(26)} -> ${row.role}`)
  console.log('  (запрос без фильтра вернёт ПЕРВУЮ строку — это и был баг)')

  for (const user of USERS) {
    const session = await login(user.email)
    const uid = session.user.id
    const H = { apikey: anon, Authorization: `Bearer ${session.access_token}` }

    const naive = (await (await fetch(`${url}/rest/v1/profiles?select=id,role&limit=1`, { headers: H })).json())[0]
    const mine = (await (
      await fetch(`${url}/rest/v1/profiles?select=id,role&id=eq.${uid}&limit=1`, { headers: H })
    ).json())[0]

    console.log(`\n${user.email}`)
    console.log(`  без фильтра -> ${naive?.role}`)
    console.log(`  с фильтром  -> ${mine?.role}`)

    if (!mine || mine.id !== uid) {
      console.log('  [!] вернулся чужой профиль')
      problems++
    } else if (mine.role !== user.role) {
      console.log(`  [!] роль ${mine.role}, ожидалась ${user.role}`)
      problems++
    } else {
      console.log(`  [ok] своя роль: ${mine.role}`)
    }

    if (naive && naive.role !== mine.role) {
      console.log(`  [!] БЕЗ ФИЛЬТРА пришло бы ${naive.role} вместо ${mine.role}`)
    }
  }
} finally {
  console.log('\nубираем тестовые аккаунты…')
  await sql(`delete from auth.users where email like 'zzz-%@koop.local'`)
}

console.log('')
console.log(problems ? `проблем: ${problems}` : 'РОЛЬ ЧИТАЕТСЯ ВЕРНО ДЛЯ КАЖДОГО')
process.exit(problems ? 1 : 0)
