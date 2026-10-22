-- Registro clínico não muda, log de acesso não apaga, registro tardio é marcado.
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
insert into atendimento (id, tenant_id, paciente_id, lotacao_id, tipo, fonte_pagamento, status, inicio)
values ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
        '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
        'consulta', 'particular', 'em_andamento', now() - interval '3 days');
insert into registro_clinico (id, tenant_id, atendimento_id, autor_lotacao_id, tipo, conteudo, hash_sha256)
values ('40000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
        '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
        'soap', '{"s": "texto original"}', repeat('0', 64));

-- O trigger bloqueia alteração até para o dono do banco
do $$
begin
  begin
    update registro_clinico set conteudo = '{"s": "alterado"}';
    raise exception 'O registro clínico foi alterado';
  exception when raise_exception then
    if sqlerrm not like 'registro_clinico é imutável%' then raise; end if;
  end;

  begin
    delete from registro_clinico;
    raise exception 'O registro clínico foi apagado';
  exception when raise_exception then
    if sqlerrm not like 'registro_clinico é imutável%' then raise; end if;
  end;
end;
$$;

-- Registro tardio: atendimento lançado 3 dias depois sai marcado
do $$
begin
  if not (select registro_tardio from atendimento where id = '30000000-0000-0000-0000-000000000001') then
    raise exception 'Atendimento de 3 dias atrás deveria estar marcado como registro tardio';
  end if;
end;
$$;

set local role pep_app;
select set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true);

-- A aplicação consegue registrar um adendo
insert into registro_clinico (tenant_id, atendimento_id, autor_lotacao_id, tipo, conteudo, substitui_id, hash_sha256)
values ('a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
        '10000000-0000-0000-0000-000000000001', 'adendo', '{"s": "correção"}',
        '40000000-0000-0000-0000-000000000001', repeat('1', 64));

-- A aplicação grava no log, mas não altera nem apaga
insert into log_acesso (tenant_id, usuario_id, paciente_id, acao, recurso)
values ('a0000000-0000-0000-0000-000000000001', gen_random_uuid(),
        '20000000-0000-0000-0000-000000000001', 'ler', 'registro_clinico');

do $$
begin
  begin
    delete from log_acesso;
    raise exception 'A aplicação apagou o log de acesso';
  exception when insufficient_privilege then
    null;
  end;

  begin
    update log_acesso set acao = 'nada';
    raise exception 'A aplicação alterou o log de acesso';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

rollback;
