-- Um tenant não lê nem grava usuários de outro, e a aplicação não apaga usuário.
begin;

insert into tenant (id, nome, tipo) values
  ('a0000000-0000-0000-0000-000000000001', 'Teste A', 'clinica'),
  ('b0000000-0000-0000-0000-000000000002', 'Teste B', 'clinica');

set local role pep_app;

-- Tenant A grava um usuário
select set_config('app.tenant_id', 'a0000000-0000-0000-0000-000000000001', true);
insert into usuario (tenant_id, keycloak_sub, perfil)
values ('a0000000-0000-0000-0000-000000000001', 'sub-sintetico-a', 'recepcao');

do $$
begin
  if (select count(*) from usuario) <> 1 then
    raise exception 'Tenant A deveria ver o próprio usuário';
  end if;
end;
$$;

-- A aplicação desativa, mas não apaga
do $$
begin
  begin
    delete from usuario;
    raise exception 'A aplicação apagou um usuário';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

-- Tenant B não vê o usuário de A (é assim que a API recusa login em tenant alheio)
select set_config('app.tenant_id', 'b0000000-0000-0000-0000-000000000002', true);

do $$
begin
  if exists (select 1 from usuario where keycloak_sub = 'sub-sintetico-a') then
    raise exception 'Tenant B enxergou usuário do tenant A';
  end if;
end;
$$;

-- Tenant B não consegue gravar no tenant A
do $$
begin
  begin
    insert into usuario (tenant_id, keycloak_sub, perfil)
    values ('a0000000-0000-0000-0000-000000000001', 'intruso', 'gestor');
    raise exception 'Tenant B conseguiu gravar no tenant A';
  exception when insufficient_privilege then
    null;  -- esperado: violação da política RLS
  end;
end;
$$;

-- Tenant B não consegue alterar dados de A (as linhas ficam invisíveis)
do $$
declare
  afetadas int;
begin
  update usuario set perfil = 'gestor' where tenant_id = 'a0000000-0000-0000-0000-000000000001';
  get diagnostics afetadas = row_count;
  if afetadas <> 0 then
    raise exception 'Tenant B alterou % usuário(s) de A', afetadas;
  end if;
end;
$$;

rollback;
