-- Um tenant não lê nem grava CNS de paciente de outro.
begin;

insert into tenant (id, nome, tipo) values
  ('a0000000-0000-0000-0000-000000000001', 'Teste A', 'clinica'),
  ('b0000000-0000-0000-0000-000000000002', 'Teste B', 'clinica');
insert into paciente (id, tenant_id, nome, data_nascimento, sexo) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Paciente Sintético A', '1990-05-05', 'F'),
  ('20000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'Paciente Sintético B', '1990-05-05', 'M');

set local role pep_app;

-- Tenant A grava um CNS
select set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true);
insert into paciente_cns (tenant_id, paciente_id, cns, principal)
values ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '700000000000005', true);

do $$
begin
  if (select count(*) from paciente_cns) <> 1 then
    raise exception 'Tenant A deveria ver o próprio CNS';
  end if;
end;
$$;

-- Tenant B não vê o CNS de A
select set_config('app.tenant_id', 'b0000000-0000-0000-0000-000000000002', true);

do $$
begin
  if (select count(*) from paciente_cns) <> 0 then
    raise exception 'Tenant B enxergou CNS do tenant A';
  end if;
end;
$$;

-- Tenant B não grava no tenant A
do $$
begin
  begin
    insert into paciente_cns (tenant_id, paciente_id, cns)
    values ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '700000000000013');
    raise exception 'Tenant B conseguiu gravar no tenant A';
  exception when insufficient_privilege then
    null;  -- esperado: violação da política RLS
  end;
end;
$$;

-- Tenant B não liga um CNS seu a paciente de A (a FK composta não fecha)
do $$
begin
  begin
    insert into paciente_cns (tenant_id, paciente_id, cns)
    values ('b0000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '700000000000013');
    raise exception 'Tenant B ligou CNS a paciente do tenant A';
  exception when foreign_key_violation then
    null;
  end;
end;
$$;

-- Tenant B não altera o CNS de A (a linha fica invisível)
do $$
declare
  afetadas int;
begin
  update paciente_cns set principal = false where tenant_id = 'a0000000-0000-0000-0000-000000000001';
  get diagnostics afetadas = row_count;
  if afetadas <> 0 then
    raise exception 'Tenant B alterou % CNS de A', afetadas;
  end if;
end;
$$;

-- O mesmo número pode existir em outro tenant (outro cliente, outro cadastro)
insert into paciente_cns (tenant_id, paciente_id, cns, principal)
values ('b0000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', '700000000000005', true);

rollback;
