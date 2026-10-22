-- Cancelamento de atendimento (D8): só sem registro clínico, com motivo,
-- cancelado não muda de status e não recebe registro.
begin;

insert into tenant (id, nome, tipo)
values ('a0000000-0000-0000-0000-000000000001', 'Teste A', 'clinica');
insert into estabelecimento (id, tenant_id, nome)
values ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Consultório Teste');
insert into profissional (id, tenant_id, cpf, nome)
values ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '00000000001', 'Profissional Teste');
insert into lotacao (id, tenant_id, profissional_id, estabelecimento_id, cbo, inicio)
values ('10000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
        'f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '225125', '2026-01-01');
insert into paciente (id, tenant_id, nome, data_nascimento, sexo)
values ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Paciente Sintético', '1990-05-05', 'F');
insert into atendimento (id, tenant_id, paciente_id, lotacao_id, tipo, fonte_pagamento, status, inicio) values
  ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001', 'consulta', 'sus', 'em_andamento', now()),
  ('30000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001', 'consulta', 'sus', 'em_andamento', now());

set local role pep_app;
select set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true);

-- O atendimento 2 tem registro clínico
insert into registro_clinico (tenant_id, atendimento_id, autor_lotacao_id, tipo, conteudo, hash_sha256)
values ('a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002',
        '10000000-0000-0000-0000-000000000001', 'soap', '{"s": "x"}', repeat('0', 64));

do $$
begin
  -- Status sem os campos que ele exige
  begin
    update atendimento set status = 'cancelado', cancelado_em = now() where id = '30000000-0000-0000-0000-000000000001';
    raise exception 'Cancelou sem motivo';
  exception when check_violation then null;
  end;
  begin
    update atendimento set status = 'finalizado' where id = '30000000-0000-0000-0000-000000000001';
    raise exception 'Finalizou sem fim';
  exception when check_violation then null;
  end;

  -- Com registro clínico, não cancela
  begin
    update atendimento set status = 'cancelado', cancelado_em = now(), motivo_cancelamento = 'engano'
     where id = '30000000-0000-0000-0000-000000000002';
    raise exception 'Cancelou atendimento com registro clínico';
  exception when check_violation then null;
  end;
end;
$$;

-- Sem registro, cancela
update atendimento set status = 'cancelado', cancelado_em = now(), motivo_cancelamento = 'Iniciado no paciente errado'
 where id = '30000000-0000-0000-0000-000000000001';

do $$
begin
  -- Cancelado não volta atrás
  begin
    update atendimento set status = 'em_andamento', cancelado_em = null, motivo_cancelamento = null
     where id = '30000000-0000-0000-0000-000000000001';
    raise exception 'Atendimento cancelado mudou de status';
  exception when check_violation then null;
  end;

  -- Cancelado não recebe registro
  begin
    insert into registro_clinico (tenant_id, atendimento_id, autor_lotacao_id, tipo, conteudo, hash_sha256)
    values ('a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
            '10000000-0000-0000-0000-000000000001', 'soap', '{"s": "y"}', repeat('1', 64));
    raise exception 'Atendimento cancelado recebeu registro clínico';
  exception when check_violation then null;
  end;
end;
$$;

rollback;
