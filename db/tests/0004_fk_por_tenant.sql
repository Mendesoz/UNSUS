-- Referências não cruzam tenants, e a aplicação só enxerga o próprio tenant.

-- 1. Estrutural: toda FK entre duas tabelas com tenant_id inclui tenant_id
--    nos dois lados. Vale para as tabelas que ainda vão ser criadas.
do $$
declare
  falhas text;
begin
  select string_agg(format('%s.%s', c.conrelid::regclass, c.conname), ', ' order by 1) into falhas
  from pg_constraint c
  join pg_attribute origem  on origem.attrelid  = c.conrelid  and origem.attname  = 'tenant_id' and not origem.attisdropped
  join pg_attribute destino on destino.attrelid = c.confrelid and destino.attname = 'tenant_id' and not destino.attisdropped
  where c.contype = 'f'
    and c.connamespace = 'public'::regnamespace
    and not exists (
      select 1 from generate_subscripts(c.conkey, 1) i
      where c.conkey[i] = origem.attnum and c.confkey[i] = destino.attnum);

  if falhas is not null then
    raise exception 'FKs sem tenant_id (deixam um tenant apontar para outro): %', falhas;
  end if;
end;
$$;

begin;

insert into tenant (id, nome, tipo) values
  ('a0000000-0000-0000-0000-000000000001', 'Teste A', 'clinica'),
  ('b0000000-0000-0000-0000-000000000002', 'Teste B', 'clinica');

-- Tenant B tem um paciente, uma lotação e um registro clínico
insert into estabelecimento (id, tenant_id, nome)
values ('e0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000002', 'Consultório B');
insert into profissional (id, tenant_id, cpf, nome)
values ('f0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000002', '00000000002', 'Profissional B');
insert into lotacao (id, tenant_id, profissional_id, estabelecimento_id, cbo, inicio)
values ('10000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000002',
        'f0000000-0000-0000-0000-00000000000b', 'e0000000-0000-0000-0000-00000000000b', '225125', '2026-01-01');
insert into paciente (id, tenant_id, nome, data_nascimento, sexo)
values ('20000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000002', 'Paciente Sintético B', '1990-05-05', 'F');
insert into atendimento (id, tenant_id, paciente_id, lotacao_id, tipo, fonte_pagamento, status, inicio)
values ('30000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000002',
        '20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b',
        'consulta', 'particular', 'em_andamento', now());
insert into registro_clinico (id, tenant_id, atendimento_id, autor_lotacao_id, tipo, conteudo, hash_sha256)
values ('40000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000002',
        '30000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b',
        'soap', '{"s": "texto"}', repeat('0', 64));

-- Tenant A tem a própria lotação
insert into estabelecimento (id, tenant_id, nome)
values ('e0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Consultório A');
insert into profissional (id, tenant_id, cpf, nome)
values ('f0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', '00000000001', 'Profissional A');
insert into lotacao (id, tenant_id, profissional_id, estabelecimento_id, cbo, inicio)
values ('10000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001',
        'f0000000-0000-0000-0000-00000000000a', 'e0000000-0000-0000-0000-00000000000a', '225125', '2026-01-01');

set local role pep_app;
select set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true);

-- 2. Tenant A não consegue apontar para linhas do tenant B
do $$
begin
  begin
    insert into atendimento (tenant_id, paciente_id, lotacao_id, tipo, fonte_pagamento, status, inicio)
    values ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000b',
            '10000000-0000-0000-0000-00000000000a', 'consulta', 'particular', 'em_andamento', now());
    raise exception 'Tenant A criou atendimento com paciente do tenant B';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into lotacao (tenant_id, profissional_id, estabelecimento_id, cbo, inicio)
    values ('a0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-00000000000b',
            'e0000000-0000-0000-0000-00000000000a', '225125', '2026-01-01');
    raise exception 'Tenant A criou lotação com profissional do tenant B';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into registro_codigo (tenant_id, registro_id, sistema, codigo)
    values ('a0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000000b', 'CID10', 'Z000');
    raise exception 'Tenant A codificou registro clínico do tenant B';
  exception when foreign_key_violation then
    null;
  end;
end;
$$;

-- 3. A aplicação só enxerga o próprio tenant
do $$
begin
  if (select count(*) from tenant) <> 1
     or not exists (select 1 from tenant where id = 'a0000000-0000-0000-0000-000000000001') then
    raise exception 'A aplicação deveria ver só o próprio tenant';
  end if;
end;
$$;

rollback;
