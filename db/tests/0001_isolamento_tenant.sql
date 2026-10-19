-- Um tenant não lê nem grava dados de outro. Modelo para os testes de
-- isolamento de tabelas novas (o comando /nova-tabela usa este arquivo).
begin;

insert into tenant (id, nome, tipo) values
  ('a0000000-0000-0000-0000-000000000001', 'Teste A', 'clinica'),
  ('b0000000-0000-0000-0000-000000000002', 'Teste B', 'clinica');

set local role pep_app;

-- Tenant A grava um paciente
select set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true);
insert into paciente (tenant_id, nome, data_nascimento, sexo)
values ('a0000000-0000-0000-0000-000000000001', 'Paciente Sintético A', '2000-01-01', 'F');

do $$
begin
  if (select count(*) from paciente) <> 1 then
    raise exception 'Tenant A deveria ver o próprio paciente';
  end if;
end;
$$;

-- Tenant B não vê o paciente de A
select set_config('app.tenant_id', 'b0000000-0000-0000-0000-000000000002', true);

do $$
begin
  if (select count(*) from paciente) <> 0 then
    raise exception 'Tenant B enxergou paciente do tenant A';
  end if;
end;
$$;

-- Tenant B não consegue gravar no tenant A
do $$
begin
  begin
    insert into paciente (tenant_id, nome, data_nascimento, sexo)
    values ('a0000000-0000-0000-0000-000000000001', 'Intruso', '2000-01-01', 'M');
    raise exception 'Tenant B conseguiu gravar no tenant A';
  exception when insufficient_privilege then
    null;  -- esperado: violação da política RLS
  end;
end;
$$;

-- Tenant B não consegue alterar nem apagar dados de A (as linhas ficam invisíveis)
do $$
declare
  afetadas int;
begin
  update paciente set nome = 'Alterado' where tenant_id = 'a0000000-0000-0000-0000-000000000001';
  get diagnostics afetadas = row_count;
  if afetadas <> 0 then
    raise exception 'Tenant B alterou % paciente(s) de A', afetadas;
  end if;
end;
$$;

-- Sem tenant definido, a consulta falha em vez de devolver tudo
select set_config('app.tenant_id', '', true);
do $$
begin
  begin
    perform count(*) from paciente;
    raise exception 'Consulta sem tenant definido deveria falhar';
  exception when invalid_text_representation then
    null;  -- esperado: '' não é um uuid
  end;
end;
$$;

rollback;
