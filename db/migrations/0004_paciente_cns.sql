-- 0004 — CNS do paciente em tabela própria (decisão D5 de docs/decisoes.md).
-- O CPF é o identificador principal. Um paciente pode ter vários CNS
-- (o CADSUS gerou números duplicados ao longo dos anos), um deles principal.
-- O sistema guarda todos, porque cada destino (LEDI, BPA, AIH, RNDS) tem a
-- sua regra de documento com vigência (D7).

create table paciente_cns (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references tenant(id),
  paciente_id         uuid not null,
  cns                 char(15) not null,
  principal           boolean not null default false,
  origem_sistema      text,                          -- null = digitado aqui
  importado_em        timestamptz,
  desativado_em       timestamptz,                   -- null = ativo
  motivo_desativacao  text,
  criado_em           timestamptz not null default now(),
  foreign key (tenant_id, paciente_id) references paciente (tenant_id, id),
  check (desativado_em is null or motivo_desativacao is not null),
  check (desativado_em is null or not principal)
);

-- Um CNS ativo pertence a um único paciente no tenant. Desativar um CNS
-- atribuído ao paciente errado libera o número para o paciente certo.
create unique index paciente_cns_numero_uk on paciente_cns (tenant_id, cns)
  where desativado_em is null;
-- No máximo um principal por paciente
create unique index paciente_cns_principal_uk on paciente_cns (tenant_id, paciente_id)
  where principal;
create index paciente_cns_paciente_ix on paciente_cns (tenant_id, paciente_id);

alter table paciente_cns enable row level security;
alter table paciente_cns force row level security;
create policy isolamento_tenant on paciente_cns
  using (tenant_id = current_setting('app.tenant_id')::uuid)
  with check (tenant_id = current_setting('app.tenant_id')::uuid);

-- CNS não se apaga nem muda de número: o histórico de identificação do
-- paciente fica. A aplicação só troca o principal e desativa, com motivo.
revoke delete, update on paciente_cns from pep_app;
grant update (principal, desativado_em, motivo_desativacao) on paciente_cns to pep_app;

-- Os CNS que já existem passam para a tabela nova como principais
insert into paciente_cns (tenant_id, paciente_id, cns, principal, origem_sistema, importado_em)
select tenant_id, id, cns, true, origem_sistema, importado_em
  from paciente
 where cns is not null;

drop index paciente_cns_uk;
alter table paciente drop column cns;
