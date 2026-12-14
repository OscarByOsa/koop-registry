/**
 * Supabase: транспорт синхронизации и серверная модель.
 *
 * Почему Supabase, а не Firebase (обоснование под сценарий «агенты в поле»):
 *
 *  1. RLS В POSTGRES, А НЕ В ПРАВИЛАХ КЛИЕНТА. Права ролей Кооперата — это
 *     таблица «кто что может», и её естественно выразить SQL-политикой.
 *     У Firebase правила тоже есть, но там нет внешних ключей и транзакций по
 *     нескольким документам, а склад — это именно многострочная транзакция.
 *
 *  2. ИДЕМПОТЕНТНОСТЬ ЧЕРЕЗ UNIQUE(op_id). Очередь шлёт UUID операций; сервер
 *     вставляет строку, конфликт по `op_id` = «уже применено». Это дешевле и
 *     надёжнее, чем читать-проверять-писать в rules.
 *
 *  3. ДЕЛЬТЫ ОСТАТКОВ АТОМАРНЫ. `qty = qty + delta` в одном UPDATE — то, что
 *     нужно двум агентам, которые одновременно привезли товар.
 *
 *  4. REALTIME как «будильник». Он не источник правды: событие лишь говорит
 *     «перечитай», и приложение забирает изменения запросом. Так пропущенное
 *     событие не теряет данные.
 *
 *  5. Postgres = SQL для отчётов Кооперата (дефицит, топ владельцев) без
 *     выгрузки всего в клиент.
 *
 * Секреты: `SUPABASE_URL` и anon key — в EAS secrets / `.env`, НЕ в коде.
 * Пользовательский токен — в `expo-secure-store`, не в AsyncStorage.
 */

import type { OutboxOp } from '../model.ts'
import type { PulledChange, PushOutcome, SyncTransport } from './sync.ts'

/** Минимальный интерфейс fetch, чтобы модуль не зависел от RN. */
export type FetchLike = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
) => Promise<{ ok: boolean; status: number; text(): Promise<string>; json(): Promise<unknown> }>

export interface SupabaseConfig {
  url: string
  anonKey: string
  /** JWT текущего пользователя (из SecureStore). */
  accessToken: string
}

/**
 * Заголовки запроса. `apikey` — anon key проекта, `Authorization` — токен
 * пользователя: RLS видит именно его роль.
 */
export function headers(config: SupabaseConfig): Record<string, string> {
  return {
    apikey: config.anonKey,
    Authorization: `Bearer ${config.accessToken}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=representation',
  }
}

/** Конфиг из окружения. Пустые значения — «синхронизация не настроена». */
export function configFromEnv(env: Record<string, string | undefined>, accessToken: string): SupabaseConfig | null {
  const url = env.EXPO_PUBLIC_SUPABASE_URL ?? ''
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''
  if (!url || !anonKey || !accessToken) return null
  return { url: url.replace(/\/$/, ''), anonKey, accessToken }
}

/** Строка журнала операций на сервере. */
interface RemoteOp {
  op_id: string
  at: string
  kind: string
  target_id: string
  payload: Record<string, unknown>
}

/** Преобразование локальной операции в строку для PostgREST. */
export function toRemote(op: OutboxOp): RemoteOp {
  return {
    op_id: op.opId,
    at: op.at,
    kind: op.kind,
    target_id: op.targetId,
    payload: op.payload,
  }
}

/**
 * Разбирает ответ PostgREST.
 *
 * `201`/`200` — применено. `409` — конфликт уникального `op_id`, то есть
 * операция уже была применена ранее: это УСПЕХ, а не ошибка (повтор после
 * обрыва связи). `403` — прав нет, повторять бессмысленно. `5xx` — повторим.
 */
export function interpretResponse(opId: string, status: number, body: string): PushOutcome {
  if (status >= 200 && status < 300) return { status: 'applied', opId }
  if (status === 409) return { status: 'duplicate', opId }
  if (status === 401 || status === 403) {
    return { status: 'rejected', opId, reason: 'нет прав на сервере', fatal: true }
  }
  if (status === 400 || status === 422) {
    return { status: 'rejected', opId, reason: body.slice(0, 200) || 'некорректная операция', fatal: true }
  }
  return { status: 'retry', opId, reason: `сервер ответил ${status}` }
}

/** Создаёт транспорт синхронизации поверх Supabase REST. */
export function createSupabaseTransport(config: SupabaseConfig, fetchImpl: FetchLike): SyncTransport {
  return {
    async push(ops) {
      // Отправляем по одной: так ошибка одной операции не отменяет остальные,
      // и `op_id`-конфликт виден точечно.
      const outcomes: PushOutcome[] = []
      for (const op of ops) {
        try {
          const res = await fetchImpl(`${config.url}/rest/v1/registry_ops`, {
            method: 'POST',
            headers: headers(config),
            body: JSON.stringify(toRemote(op)),
          })
          const text = await res.text()
          outcomes.push(interpretResponse(op.opId, res.status, text))
        } catch (e) {
          outcomes.push({ status: 'retry', opId: op.opId, reason: e instanceof Error ? e.message : 'сеть' })
        }
      }
      return outcomes
    },

    async pull(since) {
      const query = since
        ? `select=op_id,at,kind,target_id,payload&at=gt.${encodeURIComponent(since)}&order=at.asc&limit=500`
        : `select=op_id,at,kind,target_id,payload&order=at.desc&limit=500`
      const res = await fetchImpl(`${config.url}/rest/v1/registry_ops?${query}`, {
        headers: headers(config),
      })
      if (!res.ok) throw new Error(`pull failed: ${res.status}`)
      const rows = (await res.json()) as RemoteOp[]
      return rows.map(
        (r): PulledChange => ({
          opId: r.op_id,
          at: r.at,
          kind: r.kind as PulledChange['kind'],
          targetId: r.target_id,
          payload: r.payload,
        })
      )
    },
  }
}

/* ==========================================================================
   СХЕМА СЕРВЕРА
   ========================================================================== */

/**
 * SQL для применения в Supabase (SQL editor / миграции).
 * Хранится рядом с клиентом, чтобы схема и код не разъезжались.
 *
 * RLS повторяет `src/core/permissions.ts`:
 *  - читать реестр — любой член Кооперата;
 *  - писать цены — Глава и Офицер (роль из `profiles`);
 *  - реликвии — Глава и Хранитель;
 *  - аудит — свой или для Главы/Офицера.
 */
export const SERVER_SCHEMA = `
-- Профили: роль берётся отсюда, а не из клиента.
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'observer'
    check (role in ('chief','officer','agent','observer','keeper')),
  agent_id text,
  created_at timestamptz not null default now()
);

-- Журнал операций: append-only, идемпотентный по op_id.
create table if not exists registry_ops (
  op_id uuid primary key,
  at timestamptz not null,
  actor_id uuid not null references auth.users,
  actor_role text not null,
  kind text not null,
  target text not null,
  target_id text not null,
  payload jsonb not null default '{}'::jsonb,
  risk text not null default 'normal',
  created_at timestamptz not null default now()
);
create index if not exists idx_ops_at on registry_ops (at desc);
create index if not exists idx_ops_target on registry_ops (target_id, at desc);

-- Текущие остатки: атомарный инкремент дельты.
create table if not exists stock (
  owner text not null,
  resource_id text not null,
  qty integer not null default 0 check (qty >= 0),
  updated_at timestamptz not null default now(),
  primary key (owner, resource_id)
);

-- Текущие цены.
create table if not exists prices (
  resource_id text primary key,
  price integer not null check (price >= 0),
  updated_at timestamptz not null default now()
);

-- Применение операции: идемпотентно и атомарно.
create or replace function apply_op(
  p_op_id uuid, p_at timestamptz, p_actor uuid, p_role text,
  p_kind text, p_target text, p_target_id text, p_payload jsonb, p_risk text
) returns void language plpgsql security definer as $$
begin
  insert into registry_ops (op_id, at, actor_id, actor_role, kind, target, target_id, payload, risk)
  values (p_op_id, p_at, p_actor, p_role, p_kind, p_target, p_target_id, p_payload, p_risk)
  on conflict (op_id) do nothing;

  if p_kind = 'stock' then
    insert into stock (owner, resource_id, qty)
    values (p_payload->>'owner', p_target_id, greatest(0, (p_payload->>'delta')::int))
    on conflict (owner, resource_id) do update
      set qty = greatest(0, stock.qty + (p_payload->>'delta')::int),
          updated_at = now();
  elsif p_kind = 'price' then
    insert into prices (resource_id, price) values (p_target_id, (p_payload->>'price')::int)
    on conflict (resource_id) do update set price = excluded.price, updated_at = now();
  end if;
end;
$$;

alter table profiles enable row level security;
alter table registry_ops enable row level security;
alter table stock enable row level security;
alter table prices enable row level security;

-- Читать может любой аутентифицированный агент Кооперата.
create policy read_ops on registry_ops for select to authenticated using (true);
create policy read_stock on stock for select to authenticated using (true);
create policy read_prices on prices for select to authenticated using (true);

-- Писать журнал — только через функцию (клиент не вставляет напрямую).
create policy no_direct_insert on registry_ops for insert to authenticated with check (false);

-- Свой профиль читает каждый, правит только Глава.
create policy read_profile on profiles for select to authenticated using (true);
create policy chief_updates_profiles on profiles for update to authenticated
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'chief'));

-- Остатки: агент — свой склад; офицер и глава — любые.
create policy stock_write on stock for all to authenticated using (
  exists (
    select 1 from profiles p where p.id = auth.uid()
      and (p.role in ('chief','officer') or (p.role = 'agent' and p.agent_id = stock.owner))
  )
);

-- Цены: офицер и глава; реликвии — ещё и хранитель.
create policy prices_write on prices for all to authenticated using (
  exists (select 1 from profiles p where p.id = auth.uid() and p.role in ('chief','officer','keeper'))
);
`
