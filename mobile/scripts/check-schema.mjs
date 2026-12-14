/**
 * Статическая проверка схемы Supabase.
 *
 * Живой Postgres недоступен в CI, но самые дорогие ошибки в SQL видны
 * статически: забытый `drop policy if exists` (падает при повторном запуске),
 * политика на запись мимо функции, отсутствие `security definer` у той,
 * что пишет в таблицу под RLS.
 *
 * Запуск: node scripts/check-schema.mjs
 */
import { SERVER_SCHEMA } from '../src/services/schema.ts'

const sql = SERVER_SCHEMA
let problems = 0
const fail = (msg) => {
  console.log(`[!] ${msg}`)
  problems++
}
const ok = (msg) => console.log(`[ok] ${msg}`)

/* --- Идемпотентность: повторный запуск не должен падать --- */

const createTables = [...sql.matchAll(/create table (if not exists )?(\w+)/g)]
for (const m of createTables) {
  if (!m[1]) fail(`create table ${m[2]} без "if not exists" — повторный запуск упадёт`)
}
if (createTables.every((m) => m[1])) ok(`таблиц с "if not exists": ${createTables.length}`)

const policies = [...sql.matchAll(/create policy (\w+)/g)].map((m) => m[1])
const drops = new Set([...sql.matchAll(/drop policy if exists (\w+)/g)].map((m) => m[1]))
for (const p of policies) {
  if (!drops.has(p)) fail(`политика ${p} создаётся без "drop policy if exists"`)
}
if (policies.every((p) => drops.has(p))) ok(`политик с drop: ${policies.length}`)

const indexes = [...sql.matchAll(/create index (if not exists )?/g)]
if (indexes.some((m) => !m[1])) fail('create index без "if not exists"')
else ok(`индексов с "if not exists": ${indexes.length}`)

/* --- Запись только через функцию --- */

if (!/no_direct_insert on registry_ops for insert to authenticated with check \(false\)/.test(sql)) {
  fail('нет политики, запрещающей прямой INSERT в registry_ops')
} else {
  ok('прямой INSERT в журнал запрещён')
}

if (!/security definer/.test(sql)) {
  fail('apply_op без "security definer" — не сможет писать под RLS')
} else {
  ok('apply_op объявлена как security definer')
}

/* --- Автор и роль не принимаются от клиента --- */

if (/p_actor/.test(sql) || /p_role/.test(sql)) {
  fail('функция принимает автора или роль от клиента — это подделка')
} else {
  ok('автор и роль берутся из auth.uid() и profiles')
}

if (!/auth\.uid\(\)/.test(sql)) fail('нет auth.uid() — нечем определить автора')
else ok('auth.uid() используется')

/* --- Идемпотентность операций --- */

if (!/op_id uuid primary key/.test(sql)) fail('op_id не первичный ключ — повторы удвоят приход')
else ok('op_id — первичный ключ')

if (!/return 'duplicate'/.test(sql)) fail('нет обработки повтора (duplicate)')
else ok('повтор возвращает duplicate')

/* --- Дельты и ограничения --- */

if (!/greatest\(0, stock\.qty \+/.test(sql)) fail('остаток не защищён от минуса')
else ok('остаток складывается и не уходит в минус')

if (!/check \(qty >= 0\)/.test(sql)) fail('нет ограничения qty >= 0 в таблице stock')
else ok('qty ограничен нулём на уровне таблицы')

/* --- RLS включён на всех таблицах --- */

const tables = createTables.map((m) => m[2])
for (const t of tables) {
  if (!new RegExp(`alter table ${t} enable row level security`).test(sql)) {
    fail(`RLS не включён для ${t}`)
  }
}
if (tables.every((t) => new RegExp(`alter table ${t} enable row level security`).test(sql))) {
  ok(`RLS включён на всех таблицах: ${tables.length}`)
}

/* --- Профиль создаётся автоматически --- */

if (!/create trigger on_auth_user_created/.test(sql)) fail('нет триггера создания профиля')
else ok('профиль создаётся при регистрации')

if (!/values \(new\.id, 'observer'/.test(sql)) fail('новый пользователь не получает роль observer')
else ok('новый пользователь — Наблюдатель (безопасный дефолт)')

/* --- Баланс BEGIN/END в plpgsql --- */

// `end if` — не закрывающая скобка блока, а часть конструкции IF.
// Поэтому считаем: begin + if против end if + end.
for (const fn of ['apply_op', 'handle_new_user']) {
  const start = sql.indexOf(`function ${fn}`)
  if (start === -1) {
    fail(`функция ${fn} не найдена`)
    continue
  }
  const end = sql.indexOf('$$;', start)
  const body = sql.slice(start, end === -1 ? undefined : end)

  // Считаем только ТЕЛО функции: до первого `$$` идёт сигнатура с
  // параметрами, а `if not exists` из DDL выше сюда попадать не должен.
  const bodyStart = body.indexOf('as $$')
  const inner = bodyStart === -1 ? body : body.slice(bodyStart)

  const begins = (inner.match(/\bbegin\b/g) ?? []).length
  const endIfs = (inner.match(/\bend\s+if\b/g) ?? []).length

  // Важно: `\bif\b` находит и `if` внутри `end if`. Поэтому считаем `if`,
  // перед которым НЕ стоит `end`: именно это открывающие конструкции.
  const ifs = (inner.match(/(?<!end\s)\bif\b(?!\s+not\s+exists)/g) ?? []).length
  // Все `end`, кроме тех, что относятся к `end if`.
  const plainEnds = (inner.match(/\bend\b(?!\s+if)/g) ?? []).length

  if (endIfs !== ifs) {
    fail(`${fn}: if=${ifs}, end if=${endIfs} — не сходится`)
  } else if (plainEnds !== begins) {
    fail(`${fn}: begin=${begins}, end=${plainEnds} — не сходится`)
  } else {
    ok(`${fn}: блоки сходятся (begin/end ${begins}, if/end if ${ifs})`)
  }
}

console.log(problems ? `\nпроблем: ${problems}` : '\nсхема в порядке')
process.exit(problems ? 1 : 0)
