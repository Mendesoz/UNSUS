-- CNS do paciente: um número ativo por tenant, um principal por paciente,
-- e a aplicação não apaga nem troca o número (só o principal e a desativação).
begin;

insert into tenant (id, nome, tipo)
values ('a0000000-0000-0000-0000-000000000001', 'Teste A', 'clinica');
insert into paciente (id, tenant_id, nome, data_nascimento, sexo) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Paciente Sintético 1', '1990-05-05', 'F'),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Paciente Sintético 2', '1991-06-06', 'M');

set local role pep_app;
select set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true);

insert into paciente_cns (id, tenant_id, paciente_id, cns, principal) values
  ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', '700000000000005', true),
  ('30000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', '700000000000013', false);

-- O mesmo número ativo em outro paciente do tenant é recusado
do $$
begin
  begin
    insert into paciente_cns (tenant_id, paciente_id, cns)
    values ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '700000000000005');
    raise exception 'O mesmo CNS ativo ficou em dois pacientes';
  exception when unique_violation then
    null;
  end;
end;
$$;

-- Dois principais no mesmo paciente são recusados
do $$
begin
  begin
    update paciente_cns set principal = true where id = '30000000-0000-0000-0000-000000000002';
    raise exception 'O paciente ficou com dois CNS principais';
  exception when unique_violation then
    null;
  end;
end;
$$;

-- A aplicação não apaga CNS
do $$
begin
  begin
    delete from paciente_cns where id = '30000000-0000-0000-0000-000000000002';
    raise exception 'A aplicação apagou um CNS';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

-- A aplicação não troca o número de um CNS
do $$
begin
  begin
    update paciente_cns set cns = '700000000000021' where id = '30000000-0000-0000-0000-000000000002';
    raise exception 'A aplicação trocou o número de um CNS';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

-- Desativar exige motivo, e um CNS desativado não pode ser o principal
do $$
begin
  begin
    update paciente_cns set desativado_em = now() where id = '30000000-0000-0000-0000-000000000002';
    raise exception 'Desativou sem motivo';
  exception when check_violation then
    null;
  end;
  begin
    update paciente_cns set desativado_em = now(), motivo_desativacao = 'teste'
     where id = '30000000-0000-0000-0000-000000000001';
    raise exception 'Desativou o CNS principal';
  exception when check_violation then
    null;
  end;
end;
$$;

-- Desativado, o número fica livre para o paciente certo
update paciente_cns set desativado_em = now(), motivo_desativacao = 'CNS de outra pessoa'
 where id = '30000000-0000-0000-0000-000000000002';
insert into paciente_cns (tenant_id, paciente_id, cns, principal)
values ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '700000000000013', true);

rollback;
