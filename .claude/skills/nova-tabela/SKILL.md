---
name: nova-tabela
description: Cria uma tabela nova no banco seguindo as regras do projeto (tenant_id, RLS forçada, permissões, teste de isolamento). Use sempre que for criar uma tabela, mesmo que o pedido não cite este comando.
argument-hint: "[nome_da_tabela] [para que serve]"
---

Crie a tabela `$0` no banco. Contexto passado: $ARGUMENTS

Siga estes passos, nesta ordem:

1. **Descubra o próximo número de migração.** Liste `db/migrations/` e use o próximo número com 4 dígitos. O arquivo fica `db/migrations/NNNN_<descricao_curta>.sql`. Nunca edite uma migração existente.

2. **Escreva a migração** com:
   - `id uuid primary key default gen_random_uuid()`
   - `tenant_id uuid not null references tenant(id)`
   - as colunas do pedido, com nomes em português e sem acentos
   - `criado_em timestamptz not null default now()`
   - índices começando por `tenant_id` para as consultas mais comuns
   - RLS completa:
     ```sql
     alter table <tabela> enable row level security;
     alter table <tabela> force row level security;
     create policy isolamento_tenant on <tabela>
       using (tenant_id = current_setting('app.tenant_id')::uuid)
       with check (tenant_id = current_setting('app.tenant_id')::uuid);
     ```
   - Se a tabela guardar dados de paciente que não podem mudar (registro clínico, auditoria), revogue `update, delete` do `pep_app` e explique o motivo num comentário.
   - Se a tabela tiver procedência de importação, inclua `origem_sistema`, `origem_id`, `importado_em` e o índice único parcial `(tenant_id, origem_sistema, origem_id) where origem_sistema is not null`.
   - As permissões básicas do `pep_app` já vêm dos `default privileges` da migração 0001; não repita.

3. **Tabela global** (sem `tenant_id`) só com justificativa clara. Nesse caso, marque com `comment on table <tabela> is '[global] <motivo>'` e pergunte antes de seguir.

4. **Escreva o teste de isolamento** em `db/tests/NNNN_<tabela>_isolamento.sql`, copiando o modelo de `db/tests/0001_isolamento_tenant.sql`:
   - o tenant A grava uma linha
   - o tenant B não vê, não altera e não consegue gravar no tenant A
   - tudo dentro de `begin; ... rollback;`, com dados sintéticos

5. **Rode `make db-test`** e só considere pronto com todos os testes passando. O teste `0000_estrutura.sql` falha sozinho se a RLS ficar incompleta.

6. **Resuma** o que foi criado: nome do arquivo de migração, colunas, índices e o teste.
