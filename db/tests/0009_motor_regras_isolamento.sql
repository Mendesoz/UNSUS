-- Um tenant não lê nem grava configuração de regra nem avaliação de outro.
begin;

insert into tenant (id, nome, tipo) values
  ('a0000000-0000-0000-0000-000000000001', 'Teste A', 'clinica'),
  ('b0000000-0000-0000-0000-000000000002', 'Teste B', 'clinica');
insert into usuario (id, tenant_id, keycloak_sub, perfil) values
  ('90000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'sub-a', 'gestor'),
  ('90000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'sub-b', 'gestor');
insert into regra (id, codigo, versao, contexto, nivel, severidade, vigente_de, condicao, mensagem) values
  ('80000000-0000-0000-0000-000000000001', 'teste.padrao', 1, 'finalizar_atendimento', 'padrao', 'aviso',
   '2026-01-01', '{"campo": "x", "vazio": true}', 'Falta x');

set local role pep_app;

-- Tenant A configura a regra e grava uma avaliação
select set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true);
insert into regra_config_tenant (tenant_id, regra_codigo, ligada, vigente_de, usuario_id)
values ('a0000000-0000-0000-0000-000000000001', 'teste.padrao', false, '2026-01-01', '90000000-0000-0000-0000-000000000001');
insert into avaliacao_regra (id, tenant_id, contexto, alvo_tipo, alvo_id, data_fato, resultado, usuario_id)
values ('70000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'finalizar_atendimento',
        'atendimento', gen_random_uuid(), '2026-10-01', 'liberado', '90000000-0000-0000-0000-000000000001');
insert into avaliacao_regra_item (tenant_id, avaliacao_id, regra_id, severidade)
values ('a0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001',
        '80000000-0000-0000-0000-000000000001', 'aviso');

do $$
begin
  if (select count(*) from regra_config_tenant) <> 1
     or (select count(*) from avaliacao_regra) <> 1
     or (select count(*) from avaliacao_regra_item) <> 1 then
    raise exception 'Tenant A deveria ver a própria configuração e avaliação';
  end if;
end;
$$;

-- Tenant B não vê nada de A, mas lê a regra global
select set_config('app.tenant_id', 'b0000000-0000-0000-0000-000000000002', true);

do $$
begin
  if (select count(*) from regra_config_tenant) <> 0
     or (select count(*) from avaliacao_regra) <> 0
     or (select count(*) from avaliacao_regra_item) <> 0 then
    raise exception 'Tenant B enxergou configuração ou avaliação do tenant A';
  end if;
  if (select count(*) from regra) <> 1 then
    raise exception 'A regra é global: todo tenant lê';
  end if;
end;
$$;

-- Tenant B não grava no tenant A
do $$
begin
  begin
    insert into regra_config_tenant (tenant_id, regra_codigo, ligada, vigente_de, usuario_id)
    values ('a0000000-0000-0000-0000-000000000001', 'teste.padrao', true, '2026-02-01', '90000000-0000-0000-0000-000000000001');
    raise exception 'Tenant B gravou configuração no tenant A';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into avaliacao_regra (tenant_id, contexto, alvo_tipo, alvo_id, data_fato, resultado, usuario_id)
    values ('a0000000-0000-0000-0000-000000000001', 'finalizar_atendimento', 'atendimento', gen_random_uuid(),
            '2026-10-01', 'liberado', '90000000-0000-0000-0000-000000000001');
    raise exception 'Tenant B gravou avaliação no tenant A';
  exception when insufficient_privilege then null;
  end;
  -- Item de B apontando para a avaliação de A: a FK composta não fecha
  begin
    insert into avaliacao_regra_item (tenant_id, avaliacao_id, regra_id, severidade)
    values ('b0000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000001',
            '80000000-0000-0000-0000-000000000001', 'aviso');
    raise exception 'Tenant B ligou item à avaliação do tenant A';
  exception when foreign_key_violation then null;
  end;
end;
$$;

rollback;
