-- Regras estruturais que valem para TODAS as tabelas, inclusive as que ainda
-- vão ser criadas. Se alguém esquecer RLS numa tabela nova, este teste falha.

-- 1. Toda tabela do schema public tem tenant_id, a não ser que seja marcada [global]
do $$
declare
  faltando text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into faltando
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and coalesce(obj_description(c.oid, 'pg_class'), '') not like '[global]%'
    and not exists (
      select 1 from pg_attribute a
      where a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped);

  if faltando is not null then
    raise exception 'Tabelas sem tenant_id (e sem a marca [global]): %', faltando;
  end if;
end;
$$;

-- 2. Toda tabela com tenant_id tem RLS ligada, forçada e com política
do $$
declare
  falhas text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into falhas
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and exists (
      select 1 from pg_attribute a
      where a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped)
    and (not c.relrowsecurity
         or not c.relforcerowsecurity
         or not exists (select 1 from pg_policy p where p.polrelid = c.oid));

  if falhas is not null then
    raise exception 'Tabelas com tenant_id sem RLS completa (enable + force + política): %', falhas;
  end if;
end;
$$;

-- 3. O papel da aplicação existe, não ignora RLS e não é dono de nada
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'pep_app') then
    raise exception 'O papel pep_app não existe';
  end if;

  if exists (select 1 from pg_roles where rolname = 'pep_app' and (rolbypassrls or rolsuper)) then
    raise exception 'pep_app não pode ter BYPASSRLS nem ser superusuário';
  end if;

  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_roles r on r.oid = c.relowner
    where n.nspname = 'public' and r.rolname = 'pep_app') then
    raise exception 'pep_app não pode ser dono de tabelas (o dono ignora RLS por padrão)';
  end if;
end;
$$;

-- 4. A aplicação não enxerga o controle de migrações
do $$
begin
  if has_schema_privilege('pep_app', 'controle', 'USAGE') then
    raise exception 'pep_app não deve ter acesso ao schema controle';
  end if;
end;
$$;
