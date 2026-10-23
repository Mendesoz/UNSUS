-- Motor de regras (#47): a regra é só leitura para a aplicação, a lei trava,
-- a mensagem é clínica, vigências não se sobrepõem, o gestor não desliga lei
-- nem destino, e configuração e avaliação não mudam.
begin;

insert into tenant (id, nome, tipo)
values ('a0000000-0000-0000-0000-000000000001', 'Teste A', 'clinica');
insert into usuario (id, tenant_id, keycloak_sub, perfil)
values ('90000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'sub-a', 'gestor');

-- Como dono do banco (a carga): o que o banco recusa
do $$
begin
  begin
    insert into regra (codigo, versao, contexto, nivel, severidade, vigente_de, condicao, mensagem)
    values ('teste.lei', 1, 'finalizar_atendimento', 'lei', 'aviso', '2026-01-01', '{}', 'Falta assinatura');
    raise exception 'Regra de lei aceitou severidade aviso';
  exception when check_violation then null;
  end;
  begin
    insert into regra (codigo, versao, contexto, nivel, severidade, vigente_de, condicao, mensagem)
    values ('teste.destino', 1, 'finalizar_atendimento', 'destino', 'trava', '2026-01-01', '{}', 'Falta CPF');
    raise exception 'Regra de destino aceitou trava ao finalizar';
  exception when check_violation then null;
  end;
  begin
    insert into regra (codigo, versao, contexto, nivel, severidade, vigente_de, condicao, mensagem)
    values ('teste.dinheiro', 1, 'finalizar_atendimento', 'padrao', 'aviso', '2026-01-01', '{}', 'Perde R$ 8.000 por mês');
    raise exception 'Mensagem com valor em dinheiro foi aceita';
  exception when check_violation then null;
  end;
  begin
    insert into regra (codigo, versao, contexto, nivel, severidade, vigente_de, condicao, mensagem)
    values ('teste.indicador', 1, 'finalizar_atendimento', 'padrao', 'aviso', '2026-01-01', '{}', 'Não conta no C3');
    raise exception 'Mensagem com código de indicador foi aceita';
  exception when check_violation then null;
  end;
end;
$$;

insert into regra (codigo, versao, contexto, nivel, severidade, vigente_de, vigente_ate, condicao, mensagem) values
  ('teste.lei', 1, 'finalizar_atendimento', 'lei', 'trava', '2026-01-01', '2026-06-30', '{}', 'Falta assinatura'),
  ('teste.padrao', 1, 'finalizar_atendimento', 'padrao', 'aviso', '2026-01-01', null, '{}', 'Falta queixa principal');

do $$
begin
  -- Duas versões do mesmo código no mesmo dia
  begin
    insert into regra (codigo, versao, contexto, nivel, severidade, vigente_de, condicao, mensagem)
    values ('teste.lei', 2, 'finalizar_atendimento', 'lei', 'trava', '2026-06-30', '{}', 'Falta assinatura');
    raise exception 'Vigências sobrepostas foram aceitas';
  exception when exclusion_violation then null;
  end;
end;
$$;

-- A versão seguinte, sem sobreposição, entra
insert into regra (codigo, versao, contexto, nivel, severidade, vigente_de, condicao, mensagem)
values ('teste.lei', 2, 'finalizar_atendimento', 'lei', 'trava', '2026-07-01', '{}', 'Falta assinatura digital');

set local role pep_app;
select set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true);

do $$
begin
  -- A aplicação só lê a regra
  begin
    insert into regra (codigo, versao, contexto, nivel, severidade, vigente_de, condicao, mensagem)
    values ('teste.app', 1, 'finalizar_atendimento', 'padrao', 'aviso', '2026-01-01', '{}', 'x');
    raise exception 'A aplicação gravou regra';
  exception when insufficient_privilege then null;
  end;
  begin
    update regra set mensagem = 'outra' where codigo = 'teste.padrao';
    raise exception 'A aplicação alterou regra';
  exception when insufficient_privilege then null;
  end;

  -- O gestor não desliga a lei, nem configura regra que não existe
  begin
    insert into regra_config_tenant (tenant_id, regra_codigo, ligada, vigente_de, usuario_id)
    values ('a0000000-0000-0000-0000-000000000001', 'teste.lei', false, '2026-01-01', '90000000-0000-0000-0000-000000000001');
    raise exception 'O gestor desligou uma regra de lei';
  exception when check_violation then null;
  end;
  begin
    insert into regra_config_tenant (tenant_id, regra_codigo, ligada, vigente_de, usuario_id)
    values ('a0000000-0000-0000-0000-000000000001', 'nao.existe', false, '2026-01-01', '90000000-0000-0000-0000-000000000001');
    raise exception 'Configuração de regra inexistente foi aceita';
  exception when check_violation then null;
  end;
end;
$$;

-- Regra de nível padrao, sim
insert into regra_config_tenant (tenant_id, regra_codigo, ligada, vigente_de, usuario_id)
values ('a0000000-0000-0000-0000-000000000001', 'teste.padrao', false, '2026-01-01', '90000000-0000-0000-0000-000000000001');
insert into avaliacao_regra (tenant_id, contexto, alvo_tipo, alvo_id, data_fato, resultado, usuario_id)
values ('a0000000-0000-0000-0000-000000000001', 'finalizar_atendimento', 'atendimento', gen_random_uuid(),
        '2026-10-01', 'liberado', '90000000-0000-0000-0000-000000000001');

do $$
begin
  begin
    update regra_config_tenant set ligada = true;
    raise exception 'Configuração foi alterada';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from avaliacao_regra;
    raise exception 'Avaliação foi apagada';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
