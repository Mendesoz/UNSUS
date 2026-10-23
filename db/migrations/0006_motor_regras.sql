-- 0006 — motor de regras com vigência e severidade (#47; regra 12, D4, D26).
-- As regras externas mudam por norma e entram como dado, nunca como código.
-- Cada avaliação guarda quais regras, em qual versão, dispararam: é a base
-- da pré-crítica ao finalizar e da pendência que vai para o painel.

create extension if not exists btree_gist;

-- Regra: global, igual para todos os clientes, como a terminologia.
-- nivel segue a D4 com a divisão da D26: a lei trava; a regra de destino
-- avisa ao finalizar (e trava só no envio); padrao e opcional o gestor liga
-- ou desliga (D4) e avisam (#89).
create table regra (
  id           uuid primary key default gen_random_uuid(),
  codigo       text not null check (codigo ~ '^[a-z0-9_.]+$'),
  versao       int  not null check (versao > 0),
  contexto     text not null check (contexto in ('finalizar_atendimento', 'emitir_documento', 'enviar_tiss')),
  nivel        text not null check (nivel in ('lei', 'destino', 'padrao', 'opcional')),
  severidade   text not null check (severidade in ('trava', 'aviso')),
  destino      text,                                -- null = vale para todos
  vigente_de   date not null,
  vigente_ate  date,                                -- inclusivo: o último dia em que vale
  condicao     jsonb not null,                      -- declarativa; ver packages/regras
  mensagem     text not null,
  correcao     text,                                -- o que fazer, em uma linha
  criado_em    timestamptz not null default now(),
  unique (codigo, versao),
  constraint regra_vigencia_ck check (vigente_ate is null or vigente_ate >= vigente_de),
  -- D26: a lei trava; a regra de destino avisa ao finalizar
  constraint regra_nivel_severidade_ck check (
    (nivel = 'lei' and severidade = 'trava')
    or (nivel = 'destino' and severidade = 'aviso')
    or nivel in ('padrao', 'opcional')),
  -- Princípio 2: linguagem clínica, sem dinheiro e sem código de indicador
  constraint regra_mensagem_clinica_ck check (
    mensagem !~ 'R\$' and mensagem !~ '\mC[1-7]\M'
    and coalesce(correcao, '') !~ 'R\$' and coalesce(correcao, '') !~ '\mC[1-7]\M'),
  -- Duas versões do mesmo código nunca valem no mesmo dia
  constraint regra_vigencia_sem_sobreposicao
    exclude using gist (codigo with =, daterange(vigente_de, vigente_ate, '[]') with &&)
);
comment on table regra is '[global] Regras externas (lei, destino) e padrões do produto, com vigência; iguais para todos os clientes';
create index regra_contexto_ix on regra (contexto, vigente_de);

-- A aplicação só lê; a carga é feita pelo dono do banco (make regras)
revoke insert, update, delete on regra from pep_app;

-- Configuração do gestor: liga ou desliga uma regra de nível padrao ou
-- opcional a partir de uma data. Append-only: vale a última linha vigente,
-- e o histórico mostra quem mudou e quando.
create table regra_config_tenant (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenant(id),
  regra_codigo text not null,
  ligada       boolean not null,
  vigente_de   date not null,
  usuario_id   uuid not null,
  criado_em    timestamptz not null default now(),
  foreign key (tenant_id, usuario_id) references usuario (tenant_id, id)
);
create index regra_config_tenant_ix on regra_config_tenant (tenant_id, regra_codigo, vigente_de);

alter table regra_config_tenant enable row level security;
alter table regra_config_tenant force row level security;
create policy isolamento_tenant on regra_config_tenant
  using (tenant_id = current_setting('app.tenant_id')::uuid)
  with check (tenant_id = current_setting('app.tenant_id')::uuid);

-- Histórico da configuração não muda
revoke update, delete on regra_config_tenant from pep_app;

-- O gestor não desliga o que a lei ou o destino exigem (D4)
create function conferir_config_regra() returns trigger
language plpgsql as $$
declare
  niveis text[];
begin
  select array_agg(distinct nivel) into niveis from regra where codigo = new.regra_codigo;
  if niveis is null then
    raise exception 'Regra % não existe', new.regra_codigo
      using errcode = 'check_violation', constraint = 'regra_config_regra_existe';
  end if;
  if niveis && array['lei', 'destino'] then
    raise exception 'Regra % é exigida por lei ou pelo destino e não pode ser configurada', new.regra_codigo
      using errcode = 'check_violation', constraint = 'regra_config_nivel';
  end if;
  return new;
end;
$$;

create trigger regra_config_nivel
  before insert on regra_config_tenant
  for each row execute function conferir_config_regra();

-- Avaliação: cada vez que um contexto é avaliado (por exemplo, ao finalizar
-- um atendimento), mesmo que nada dispare. A pendência de um alvo é o que
-- disparou na última avaliação dele. Append-only.
create table avaliacao_regra (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenant(id),
  contexto     text not null,
  alvo_tipo    text not null,                       -- atendimento, documento...
  alvo_id      uuid not null,
  data_fato    date not null,                       -- a versão das regras sai desta data (D10)
  resultado    text not null check (resultado in ('liberado', 'travado')),
  usuario_id   uuid not null,
  avaliado_em  timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, usuario_id) references usuario (tenant_id, id)
);
create index avaliacao_regra_alvo_ix on avaliacao_regra (tenant_id, alvo_tipo, alvo_id, avaliado_em desc);

create table avaliacao_regra_item (
  tenant_id     uuid not null references tenant(id),
  avaliacao_id  uuid not null,
  regra_id      uuid not null references regra(id),
  severidade    text not null check (severidade in ('trava', 'aviso')),
  -- Com tenant_id na chave, a unicidade não revela item de outro tenant
  primary key (tenant_id, avaliacao_id, regra_id),
  foreign key (tenant_id, avaliacao_id) references avaliacao_regra (tenant_id, id)
);

alter table avaliacao_regra enable row level security;
alter table avaliacao_regra force row level security;
create policy isolamento_tenant on avaliacao_regra
  using (tenant_id = current_setting('app.tenant_id')::uuid)
  with check (tenant_id = current_setting('app.tenant_id')::uuid);

alter table avaliacao_regra_item enable row level security;
alter table avaliacao_regra_item force row level security;
create policy isolamento_tenant on avaliacao_regra_item
  using (tenant_id = current_setting('app.tenant_id')::uuid)
  with check (tenant_id = current_setting('app.tenant_id')::uuid);

-- O resultado de uma avaliação é um fato: não muda nem some
revoke update, delete on avaliacao_regra, avaliacao_regra_item from pep_app;
