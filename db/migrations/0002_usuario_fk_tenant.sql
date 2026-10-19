-- 0002 — usuário por tenant, chaves estrangeiras amarradas ao tenant e RLS na tabela tenant.

-- ---------------------------------------------------------------------
-- Chaves estrangeiras por tenant.
-- O Postgres confere FK sem passar pela RLS: com FK só no id, o tenant A
-- conseguia apontar para uma linha do tenant B (e descobrir se o id existe).
-- Com (tenant_id, x_id) a referência só fecha dentro do mesmo tenant.
-- ---------------------------------------------------------------------
alter table estabelecimento  add constraint estabelecimento_tenant_id_uk  unique (tenant_id, id);
alter table equipe           add constraint equipe_tenant_id_uk           unique (tenant_id, id);
alter table profissional     add constraint profissional_tenant_id_uk     unique (tenant_id, id);
alter table lotacao          add constraint lotacao_tenant_id_uk          unique (tenant_id, id);
alter table paciente         add constraint paciente_tenant_id_uk         unique (tenant_id, id);
alter table atendimento      add constraint atendimento_tenant_id_uk      unique (tenant_id, id);
alter table assinatura       add constraint assinatura_tenant_id_uk       unique (tenant_id, id);
alter table registro_clinico add constraint registro_clinico_tenant_id_uk unique (tenant_id, id);

alter table equipe
  drop constraint equipe_estabelecimento_id_fkey,
  add constraint equipe_estabelecimento_fk
    foreign key (tenant_id, estabelecimento_id) references estabelecimento (tenant_id, id);

alter table lotacao
  drop constraint lotacao_profissional_id_fkey,
  drop constraint lotacao_estabelecimento_id_fkey,
  drop constraint lotacao_equipe_id_fkey,
  add constraint lotacao_profissional_fk
    foreign key (tenant_id, profissional_id) references profissional (tenant_id, id),
  add constraint lotacao_estabelecimento_fk
    foreign key (tenant_id, estabelecimento_id) references estabelecimento (tenant_id, id),
  add constraint lotacao_equipe_fk
    foreign key (tenant_id, equipe_id) references equipe (tenant_id, id);

alter table paciente
  drop constraint paciente_equipe_referencia_id_fkey,
  drop constraint paciente_unificado_em_fkey,
  add constraint paciente_equipe_referencia_fk
    foreign key (tenant_id, equipe_referencia_id) references equipe (tenant_id, id),
  add constraint paciente_unificado_em_fk
    foreign key (tenant_id, unificado_em) references paciente (tenant_id, id);

alter table atendimento
  drop constraint atendimento_paciente_id_fkey,
  drop constraint atendimento_lotacao_id_fkey,
  add constraint atendimento_paciente_fk
    foreign key (tenant_id, paciente_id) references paciente (tenant_id, id),
  add constraint atendimento_lotacao_fk
    foreign key (tenant_id, lotacao_id) references lotacao (tenant_id, id);

alter table registro_clinico
  drop constraint registro_clinico_atendimento_id_fkey,
  drop constraint registro_clinico_autor_lotacao_id_fkey,
  drop constraint registro_clinico_substitui_id_fkey,
  drop constraint registro_clinico_assinatura_id_fkey,
  add constraint registro_clinico_atendimento_fk
    foreign key (tenant_id, atendimento_id) references atendimento (tenant_id, id),
  add constraint registro_clinico_autor_lotacao_fk
    foreign key (tenant_id, autor_lotacao_id) references lotacao (tenant_id, id),
  add constraint registro_clinico_substitui_fk
    foreign key (tenant_id, substitui_id) references registro_clinico (tenant_id, id),
  add constraint registro_clinico_assinatura_fk
    foreign key (tenant_id, assinatura_id) references assinatura (tenant_id, id);

alter table registro_codigo
  drop constraint registro_codigo_registro_id_fkey,
  add constraint registro_codigo_registro_fk
    foreign key (tenant_id, registro_id) references registro_clinico (tenant_id, id);

-- ---------------------------------------------------------------------
-- Usuário: liga o login do Keycloak a um tenant e, se for o caso, a um
-- profissional. Uma pessoa em dois tenants tem duas linhas.
-- A API define app.tenant_id com o tenant pedido e procura o keycloak_sub:
-- se a RLS não devolver a linha, o usuário não pertence àquele tenant.
-- Não se apaga usuário (log_acesso aponta para ele): desativa-se.
-- ---------------------------------------------------------------------
create table usuario (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references tenant(id),
  keycloak_sub     text not null,                    -- claim "sub" do token OIDC
  profissional_id  uuid,                             -- null = recepção, gestão...
  perfil           text not null check (perfil in ('medico','enfermeiro','acs','recepcao','gestor')),
  desativado_em    timestamptz,                      -- null = ativo
  criado_em        timestamptz not null default now(),
  unique (tenant_id, keycloak_sub),
  unique (tenant_id, id),
  foreign key (tenant_id, profissional_id) references profissional (tenant_id, id)
);
create unique index usuario_profissional_uk on usuario (tenant_id, profissional_id)
  where profissional_id is not null;

alter table usuario enable row level security;
alter table usuario force row level security;
create policy isolamento_tenant on usuario
  using (tenant_id = current_setting('app.tenant_id')::uuid)
  with check (tenant_id = current_setting('app.tenant_id')::uuid);

-- log_acesso.usuario_id precisa continuar identificando quem acessou
revoke delete on usuario from pep_app;

-- ---------------------------------------------------------------------
-- RLS na tabela tenant: a aplicação só enxerga o próprio cliente
-- (antes lia o nome de todos). As FKs para tenant(id) não passam pela RLS.
-- ---------------------------------------------------------------------
alter table tenant enable row level security;
alter table tenant force row level security;
create policy isolamento_tenant on tenant
  using (id = current_setting('app.tenant_id')::uuid);
