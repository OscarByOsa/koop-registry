-- ===========================================================================
--  РЕЕСТР КООПЕРАТА — схема Supabase
--
--  Куда вставить: Supabase → SQL Editor → New query → вставить целиком → Run.
--
--  Скрипт идемпотентен: повторный запуск не падает и не дублирует данные.
--  После правок схемы в приложении запустите заново — он обновит политики.
--
--  Что создаётся:
--    profiles      — роль пользователя (источник правды о правах)
--    registry_ops  — журнал операций, append-only
--    stock         — текущие остатки
--    prices        — текущие цены
--    apply_op()    — единственный путь записи
-- ===========================================================================

-- ===========================================================================
-- 1. ПРОФИЛИ: роль живёт здесь, а не в клиенте
-- ===========================================================================
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'observer'
    check (role in ('chief','officer','agent','observer','keeper')),
  agent_id text,
  display_name text,
  created_at timestamptz not null default now()
);

-- Новый пользователь сразу получает профиль. По умолчанию — Наблюдатель:
-- повышать роль должен Глава, а не сам пользователь при регистрации.
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, role, display_name)
  values (new.id, 'observer', coalesce(new.email, 'агент'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ===========================================================================
-- 2. ЖУРНАЛ ОПЕРАЦИЙ: append-only, идемпотентный по op_id
-- ===========================================================================
create table if not exists registry_ops (
  op_id uuid primary key,
  at timestamptz not null,
  actor_id uuid not null references auth.users,
  actor_role text not null,
  kind text not null,
  target text not null default '',
  target_id text not null,
  payload jsonb not null default '{}'::jsonb,
  risk text not null default 'normal',
  created_at timestamptz not null default now()
);
create index if not exists idx_ops_at on registry_ops (at desc);
create index if not exists idx_ops_target on registry_ops (target_id, at desc);

-- ===========================================================================
-- 3. ТЕКУЩЕЕ СОСТОЯНИЕ: остатки и цены
-- ===========================================================================
create table if not exists stock (
  owner text not null,
  resource_id text not null,
  qty integer not null default 0 check (qty >= 0),
  updated_at timestamptz not null default now(),
  primary key (owner, resource_id)
);

create table if not exists prices (
  resource_id text primary key,
  price integer not null check (price >= 0),
  updated_at timestamptz not null default now()
);

-- ===========================================================================
-- 4. ПРИМЕНЕНИЕ ОПЕРАЦИИ
-- ===========================================================================
-- Единственный путь записи. Клиент вызывает через POST /rest/v1/rpc/apply_op.
--
-- actor_id и роль НЕ принимаются от клиента: берутся из auth.uid() и profiles.
-- Иначе любой мог бы записать операцию от имени Главы.
--
-- Возвращает:
--   applied   — операция новая и применена
--   duplicate — op_id уже был (повтор после обрыва) — это успех
--   forbidden — у роли нет права на такую операцию
create or replace function apply_op(
  p_op_id uuid,
  p_at timestamptz,
  p_kind text,
  p_target text,
  p_target_id text,
  p_payload jsonb,
  p_risk text default 'normal'
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_agent text;
  v_exists boolean;
begin
  if v_actor is null then
    return 'forbidden';
  end if;

  select role, agent_id into v_role, v_agent from profiles where id = v_actor;
  if v_role is null then
    return 'forbidden';
  end if;

  -- Уже применяли? Повтор — это успех, а не ошибка.
  select exists(select 1 from registry_ops where op_id = p_op_id) into v_exists;
  if v_exists then
    return 'duplicate';
  end if;

  -- Права: та же таблица, что в src/core/permissions.ts.
  if p_kind = 'price' then
    if p_risk = 'relic' then
      if v_role not in ('chief','keeper') then return 'forbidden'; end if;
    elsif v_role not in ('chief','officer') then
      return 'forbidden';
    end if;

  elsif p_kind = 'stock' then
    if p_risk = 'relic' then
      if v_role not in ('chief','keeper') then return 'forbidden'; end if;
    end if;
    if coalesce(p_payload->>'owner','') = 'faction' then
      if v_role not in ('chief','officer','keeper') then return 'forbidden'; end if;
    else
      if v_role in ('chief','officer') then
        null;
      elsif v_role = 'agent' and v_agent = p_payload->>'owner' then
        null;
      else
        return 'forbidden';
      end if;
    end if;

  elsif p_kind = 'resource' then
    if v_role not in ('chief','officer','keeper') then return 'forbidden'; end if;

  elsif p_kind in ('agent','reset','import') then
    if v_role <> 'chief' then return 'forbidden'; end if;

  elsif p_kind = 'check' then
    if v_role not in ('chief','officer') then return 'forbidden'; end if;
  end if;

  insert into registry_ops (op_id, at, actor_id, actor_role, kind, target, target_id, payload, risk)
  values (p_op_id, p_at, v_actor, v_role, p_kind, p_target, p_target_id, p_payload, p_risk);

  if p_kind = 'stock' then
    insert into stock (owner, resource_id, qty)
    values (
      p_payload->>'owner',
      p_target_id,
      greatest(0, coalesce((p_payload->>'delta')::int, 0))
    )
    on conflict (owner, resource_id) do update
      set qty = greatest(0, stock.qty + coalesce((p_payload->>'delta')::int, 0)),
          updated_at = now();

  elsif p_kind = 'price' then
    insert into prices (resource_id, price)
    values (p_target_id, greatest(0, coalesce((p_payload->>'price')::int, 0)))
    on conflict (resource_id) do update
      set price = excluded.price, updated_at = now();
  end if;

  return 'applied';
end;
$$;

-- ===========================================================================
-- 5. RLS
-- ===========================================================================

-- Права на уровне таблиц. Без них PostgREST отвечает 401 «permission denied»,
-- даже когда RLS настроен верно: RLS фильтрует строки, а GRANT открывает
-- доступ к таблице вообще. Одно без другого не работает.
grant usage on schema public to anon, authenticated;
grant select on profiles, registry_ops, stock, prices to authenticated;
grant update (display_name) on profiles to authenticated;
grant execute on function apply_op to authenticated;

alter table profiles enable row level security;
alter table registry_ops enable row level security;
alter table stock enable row level security;
alter table prices enable row level security;

drop policy if exists read_profile on profiles;
create policy read_profile on profiles for select to authenticated using (true);

drop policy if exists update_own_name on profiles;
create policy update_own_name on profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()));

drop policy if exists read_ops on registry_ops;
create policy read_ops on registry_ops for select to authenticated using (true);

-- Прямой INSERT запрещён: только через apply_op, иначе подделка автора.
drop policy if exists no_direct_insert on registry_ops;
create policy no_direct_insert on registry_ops for insert to authenticated with check (false);

drop policy if exists read_stock on stock;
create policy read_stock on stock for select to authenticated using (true);

drop policy if exists read_prices on prices;
create policy read_prices on prices for select to authenticated using (true);

-- ===========================================================================
-- 6. REALTIME
-- ===========================================================================
do $$
begin
  begin
    alter publication supabase_realtime add table registry_ops;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table stock;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table prices;
  exception when duplicate_object then null;
  end;
end;
$$;
