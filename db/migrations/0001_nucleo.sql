-- 0001 — núcleo: identidade, cidadão, atendimento, registro clínico, outbox e auditoria
-- Regras: RLS em toda tabela com tenant_id, registro clínico imutável, log de acesso append-only.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Papel da aplicação: sem BYPASSRLS, não é dono de nenhuma tabela.
-- No ambiente local a senha é definida em db/init/00-papeis.sh.
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'pep_app') then
    create role pep_app login nobypassrls;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Tabelas globais (sem tenant_id). Marque sempre com o comentário [global]:
-- o teste db/tests/0000 exige tenant_id em toda tabela sem essa marca.
-- ---------------------------------------------------------------------
create table terminologia (
  sistema      text not null check (sistema in ('CID10','CIAP2','CBO','SIGTAP')),
  codigo       text not null,
  descricao    text not null,
  vigente_de   date not null,
  vigente_ate  date,
  primary key (sistema, codigo, vigente_de)
);
comment on table terminologia is '[global] Tabelas oficiais de codificação, iguais para todos os clientes';

create table tenant (
  id                      uuid primary key default gen_random_uuid(),
  nome                    text not null,
  tipo                    text not null check (tipo in ('municipio','clinica','hospital')),
  ibge_municipio          char(7),
  prazo_registro_tardio   interval not null default interval '7 days',
  criado_em               timestamptz not null default now()
);
comment on table tenant is '[global] Clientes do sistema; a raiz do isolamento';

-- ---------------------------------------------------------------------
-- Núcleo e identidade
-- ---------------------------------------------------------------------
create table estabelecimento (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenant(id),
  cnes       char(7),                                -- clínica privada pode não ter CNES
  nome       text not null,
  unique (tenant_id, cnes)
);

create table equipe (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references tenant(id),
  estabelecimento_id  uuid not null references estabelecimento(id),
  ine                 char(10) not null,
  tipo                text not null                  -- eSF, eAP, eMulti, eSB...
);

create table profissional (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references tenant(id),
  cpf                char(11) not null,
  cns                char(15),
  nome               text not null,
  conselho           text,                           -- CRM, COREN, CRO...
  registro_conselho  text,
  uf_conselho        char(2),
  unique (tenant_id, cpf)
);

create table lotacao (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references tenant(id),
  profissional_id     uuid not null references profissional(id),
  estabelecimento_id  uuid not null references estabelecimento(id),
  equipe_id           uuid references equipe(id),
  cbo                 char(6) not null,
  inicio              date not null,
  fim                 date
);

-- ---------------------------------------------------------------------
-- Cidadão
-- ---------------------------------------------------------------------
create table paciente (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null references tenant(id),
  nome                  text not null,
  nome_social           text,
  data_nascimento       date not null,
  sexo                  char(1) not null,
  cpf                   char(11),
  cns                   char(15),
  nome_mae              text,
  equipe_referencia_id  uuid references equipe(id),
  unificado_em          uuid references paciente(id),   -- deduplicação
  origem_sistema        text,                           -- null = criado aqui
  origem_id             text,                           -- ID no sistema anterior
  importado_em          timestamptz,
  criado_em             timestamptz not null default now()
);
create unique index paciente_cpf_uk    on paciente (tenant_id, cpf) where cpf is not null;
create unique index paciente_cns_uk    on paciente (tenant_id, cns) where cns is not null;
create unique index paciente_origem_uk on paciente (tenant_id, origem_sistema, origem_id)
  where origem_sistema is not null;

-- ---------------------------------------------------------------------
-- Atendimento e registro clínico
-- ---------------------------------------------------------------------
create table atendimento (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references tenant(id),
  paciente_id        uuid not null references paciente(id),
  lotacao_id         uuid not null references lotacao(id),
  tipo               text not null,                  -- consulta, escuta_inicial, visita...
  fonte_pagamento    text not null check (fonte_pagamento in ('sus','convenio','particular')),
  status             text not null check (status in ('em_andamento','finalizado','cancelado')),
  inicio             timestamptz not null,           -- quando aconteceu
  fim                timestamptz,
  registrado_em      timestamptz not null default now(),   -- quando foi digitado
  registro_tardio    boolean generated always as (registrado_em - inicio > interval '24 hours') stored,
  exportado_ledi_em  timestamptz
  -- o prazo máximo (tenant.prazo_registro_tardio) é validado na API
);

create table assinatura (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references tenant(id),
  tipo            text not null check (tipo in ('interna','icp_a1','icp_a3','icp_nuvem')),
  titular_cpf     char(11) not null,
  hash_assinado   char(64) not null,
  pacote          bytea,                             -- PKCS#7 / CAdES
  carimbo_tempo   timestamptz not null
);

create table registro_clinico (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references tenant(id),
  atendimento_id    uuid not null references atendimento(id),
  autor_lotacao_id  uuid not null references lotacao(id),
  tipo              text not null,                   -- soap, sinais_vitais, adendo, documento_historico...
  conteudo          jsonb not null,
  substitui_id      uuid references registro_clinico(id),
  hash_sha256       char(64) not null,               -- SHA-256 do JSON canônico
  assinatura_id     uuid references assinatura(id),
  origem_sistema    text,
  origem_id         text,
  importado_em      timestamptz,
  criado_em         timestamptz not null default now()
);
create unique index registro_origem_uk on registro_clinico (tenant_id, origem_sistema, origem_id)
  where origem_sistema is not null;

create table registro_codigo (
  tenant_id    uuid not null references tenant(id),
  registro_id  uuid not null references registro_clinico(id),
  sistema      text not null check (sistema in ('CID10','CIAP2','SIGTAP')),
  codigo       text not null,
  primary key (registro_id, sistema, codigo)
);

-- Imutabilidade: correção = nova linha com substitui_id
create function bloquear_alteracao_registro() returns trigger
language plpgsql as $$
begin
  raise exception 'registro_clinico é imutável: registre um adendo com substitui_id';
end;
$$;

create trigger registro_clinico_imutavel
  before update or delete on registro_clinico
  for each row execute function bloquear_alteracao_registro();

-- ---------------------------------------------------------------------
-- Integrações (outbox)
-- ---------------------------------------------------------------------
create table envio_lote (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references tenant(id),
  destino       text not null check (destino in ('LEDI','RNDS','TISS')),
  referencia    text not null,                       -- ex.: atendimento:<uuid>
  status        text not null default 'pendente'
                check (status in ('pendente','enviado','aceito','rejeitado','erro')),
  tentativas    int not null default 0,
  protocolo     text,
  erro          text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Auditoria (append-only)
-- ---------------------------------------------------------------------
create table log_acesso (
  id           bigint generated always as identity primary key,
  tenant_id    uuid not null,
  usuario_id   uuid not null,
  paciente_id  uuid,
  acao         text not null,                        -- ler, criar, imprimir, exportar, quebra_de_vidro...
  recurso      text not null,
  motivo       text,
  ip           inet,
  ocorrido_em  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- RLS em todas as tabelas com tenant_id
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'estabelecimento','equipe','profissional','lotacao','paciente',
    'atendimento','assinatura','registro_clinico','registro_codigo',
    'envio_lote','log_acesso'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format(
      'create policy isolamento_tenant on %I
         using (tenant_id = current_setting(''app.tenant_id'')::uuid)
         with check (tenant_id = current_setting(''app.tenant_id'')::uuid)', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões do papel da aplicação
-- ---------------------------------------------------------------------
grant usage on schema public to pep_app;
grant select, insert, update, delete on all tables in schema public to pep_app;
grant usage, select on all sequences in schema public to pep_app;

-- Tabelas futuras recebem as mesmas permissões automaticamente
alter default privileges in schema public
  grant select, insert, update, delete on tables to pep_app;
alter default privileges in schema public
  grant usage, select on sequences to pep_app;

-- Exceções: append-only e imutável
revoke update, delete on log_acesso from pep_app;
revoke update, delete on registro_clinico from pep_app;

-- Tabelas globais: a aplicação só lê
revoke insert, update, delete on terminologia, tenant from pep_app;
