// Gerado por "make db-tipos" a partir do banco. Não edite à mão.
import { bytea } from '../tipos.js';
import { pgTable, foreignKey, unique, pgPolicy, uuid, char, text, date, uniqueIndex, timestamp, check, integer, bigint, inet, jsonb, boolean, interval, index, primaryKey } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const estabelecimento = pgTable("estabelecimento", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	cnes: char({ length: 7 }),
	nome: text().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "estabelecimento_tenant_id_fkey"
		}),
	unique("estabelecimento_tenant_id_uk").on(table.id, table.tenantId),
	unique("estabelecimento_tenant_id_cnes_key").on(table.tenantId, table.cnes),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
]);

export const equipe = pgTable("equipe", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	estabelecimentoId: uuid("estabelecimento_id").notNull(),
	ine: char({ length: 10 }).notNull(),
	tipo: text().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "equipe_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.estabelecimentoId],
			foreignColumns: [estabelecimento.id, estabelecimento.tenantId],
			name: "equipe_estabelecimento_fk"
		}),
	unique("equipe_tenant_id_uk").on(table.id, table.tenantId),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
]);

export const profissional = pgTable("profissional", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	cpf: char({ length: 11 }).notNull(),
	cns: char({ length: 15 }),
	nome: text().notNull(),
	conselho: text(),
	registroConselho: text("registro_conselho"),
	ufConselho: char("uf_conselho", { length: 2 }),
}, (table) => [
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "profissional_tenant_id_fkey"
		}),
	unique("profissional_tenant_id_uk").on(table.id, table.tenantId),
	unique("profissional_tenant_id_cpf_key").on(table.tenantId, table.cpf),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
]);

export const lotacao = pgTable("lotacao", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	profissionalId: uuid("profissional_id").notNull(),
	estabelecimentoId: uuid("estabelecimento_id").notNull(),
	equipeId: uuid("equipe_id"),
	cbo: char({ length: 6 }).notNull(),
	inicio: date().notNull(),
	fim: date(),
}, (table) => [
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "lotacao_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.profissionalId],
			foreignColumns: [profissional.id, profissional.tenantId],
			name: "lotacao_profissional_fk"
		}),
	foreignKey({
			columns: [table.tenantId, table.estabelecimentoId],
			foreignColumns: [estabelecimento.id, estabelecimento.tenantId],
			name: "lotacao_estabelecimento_fk"
		}),
	foreignKey({
			columns: [table.tenantId, table.equipeId],
			foreignColumns: [equipe.id, equipe.tenantId],
			name: "lotacao_equipe_fk"
		}),
	unique("lotacao_tenant_id_uk").on(table.id, table.tenantId),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
]);

export const paciente = pgTable("paciente", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	nome: text().notNull(),
	nomeSocial: text("nome_social"),
	dataNascimento: date("data_nascimento").notNull(),
	sexo: char({ length: 1 }).notNull(),
	cpf: char({ length: 11 }),
	nomeMae: text("nome_mae"),
	equipeReferenciaId: uuid("equipe_referencia_id"),
	unificadoEm: uuid("unificado_em"),
	origemSistema: text("origem_sistema"),
	origemId: text("origem_id"),
	importadoEm: timestamp("importado_em", { withTimezone: true, mode: 'string' }),
	criadoEm: timestamp("criado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	uniqueIndex("paciente_cpf_uk").using("btree", table.tenantId.asc().nullsLast().op("bpchar_ops"), table.cpf.asc().nullsLast().op("bpchar_ops")).where(sql`(cpf IS NOT NULL)`),
	uniqueIndex("paciente_origem_uk").using("btree", table.tenantId.asc().nullsLast().op("uuid_ops"), table.origemSistema.asc().nullsLast().op("text_ops"), table.origemId.asc().nullsLast().op("text_ops")).where(sql`(origem_sistema IS NOT NULL)`),
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "paciente_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.equipeReferenciaId],
			foreignColumns: [equipe.id, equipe.tenantId],
			name: "paciente_equipe_referencia_fk"
		}),
	foreignKey({
			columns: [table.tenantId, table.unificadoEm],
			foreignColumns: [table.id, table.tenantId],
			name: "paciente_unificado_em_fk"
		}),
	unique("paciente_tenant_id_uk").on(table.id, table.tenantId),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
]);

export const assinatura = pgTable("assinatura", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	tipo: text().notNull(),
	titularCpf: char("titular_cpf", { length: 11 }).notNull(),
	hashAssinado: char("hash_assinado", { length: 64 }).notNull(),
		pacote: bytea("pacote"),
	carimboTempo: timestamp("carimbo_tempo", { withTimezone: true, mode: 'string' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "assinatura_tenant_id_fkey"
		}),
	unique("assinatura_tenant_id_uk").on(table.id, table.tenantId),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
	check("assinatura_tipo_check", sql`tipo = ANY (ARRAY['interna'::text, 'icp_a1'::text, 'icp_a3'::text, 'icp_nuvem'::text])`),
]);

export const envioLote = pgTable("envio_lote", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	destino: text().notNull(),
	referencia: text().notNull(),
	status: text().default('pendente').notNull(),
	tentativas: integer().default(0).notNull(),
	protocolo: text(),
	erro: text(),
	criadoEm: timestamp("criado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	atualizadoEm: timestamp("atualizado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "envio_lote_tenant_id_fkey"
		}),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
	check("envio_lote_destino_check", sql`destino = ANY (ARRAY['LEDI'::text, 'RNDS'::text, 'TISS'::text])`),
	check("envio_lote_status_check", sql`status = ANY (ARRAY['pendente'::text, 'enviado'::text, 'aceito'::text, 'rejeitado'::text, 'erro'::text])`),
]);

export const logAcesso = pgTable("log_acesso", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "log_acesso_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	tenantId: uuid("tenant_id").notNull(),
	usuarioId: uuid("usuario_id").notNull(),
	pacienteId: uuid("paciente_id"),
	acao: text().notNull(),
	recurso: text().notNull(),
	motivo: text(),
	ip: inet(),
	ocorridoEm: timestamp("ocorrido_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
]);

export const registroClinico = pgTable("registro_clinico", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	atendimentoId: uuid("atendimento_id").notNull(),
	autorLotacaoId: uuid("autor_lotacao_id").notNull(),
	tipo: text().notNull(),
	conteudo: jsonb().notNull(),
	substituiId: uuid("substitui_id"),
	hashSha256: char("hash_sha256", { length: 64 }).notNull(),
	assinaturaId: uuid("assinatura_id"),
	origemSistema: text("origem_sistema"),
	origemId: text("origem_id"),
	importadoEm: timestamp("importado_em", { withTimezone: true, mode: 'string' }),
	criadoEm: timestamp("criado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	uniqueIndex("registro_clinico_substitui_uk").using("btree", table.substituiId.asc().nullsLast().op("uuid_ops")).where(sql`(substitui_id IS NOT NULL)`),
	uniqueIndex("registro_origem_uk").using("btree", table.tenantId.asc().nullsLast().op("uuid_ops"), table.origemSistema.asc().nullsLast().op("uuid_ops"), table.origemId.asc().nullsLast().op("uuid_ops")).where(sql`(origem_sistema IS NOT NULL)`),
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "registro_clinico_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.atendimentoId],
			foreignColumns: [atendimento.id, atendimento.tenantId],
			name: "registro_clinico_atendimento_fk"
		}),
	foreignKey({
			columns: [table.tenantId, table.autorLotacaoId],
			foreignColumns: [lotacao.id, lotacao.tenantId],
			name: "registro_clinico_autor_lotacao_fk"
		}),
	foreignKey({
			columns: [table.tenantId, table.substituiId],
			foreignColumns: [table.id, table.tenantId],
			name: "registro_clinico_substitui_fk"
		}),
	foreignKey({
			columns: [table.tenantId, table.assinaturaId],
			foreignColumns: [assinatura.id, assinatura.tenantId],
			name: "registro_clinico_assinatura_fk"
		}),
	unique("registro_clinico_tenant_id_uk").on(table.id, table.tenantId),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
]);

export const atendimento = pgTable("atendimento", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	pacienteId: uuid("paciente_id").notNull(),
	lotacaoId: uuid("lotacao_id").notNull(),
	tipo: text().notNull(),
	fontePagamento: text("fonte_pagamento").notNull(),
	status: text().notNull(),
	inicio: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
	fim: timestamp({ withTimezone: true, mode: 'string' }),
	registradoEm: timestamp("registrado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	registroTardio: boolean("registro_tardio").generatedAlwaysAs(sql`((registrado_em - inicio) > '24:00:00'::interval)`),
	exportadoLediEm: timestamp("exportado_ledi_em", { withTimezone: true, mode: 'string' }),
	canceladoEm: timestamp("cancelado_em", { withTimezone: true, mode: 'string' }),
	motivoCancelamento: text("motivo_cancelamento"),
}, (table) => [
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "atendimento_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.pacienteId],
			foreignColumns: [paciente.id, paciente.tenantId],
			name: "atendimento_paciente_fk"
		}),
	foreignKey({
			columns: [table.tenantId, table.lotacaoId],
			foreignColumns: [lotacao.id, lotacao.tenantId],
			name: "atendimento_lotacao_fk"
		}),
	unique("atendimento_tenant_id_uk").on(table.id, table.tenantId),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
	check("atendimento_fonte_pagamento_check", sql`fonte_pagamento = ANY (ARRAY['sus'::text, 'convenio'::text, 'particular'::text])`),
	check("atendimento_status_check", sql`status = ANY (ARRAY['em_andamento'::text, 'finalizado'::text, 'cancelado'::text])`),
	check("atendimento_status_campos_ck", sql`CHECK (
CASE status
    WHEN 'em_andamento'::text THEN ((fim IS NULL) AND (cancelado_em IS NULL))
    WHEN 'finalizado'::text THEN ((fim IS NOT NULL) AND (cancelado_em IS NULL))
    WHEN 'cancelado'::text THEN ((cancelado_em IS NOT NULL) AND (motivo_cancelamento IS NOT NULL))
    ELSE NULL::boolean
END)`),
]);

export const usuario = pgTable("usuario", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	keycloakSub: text("keycloak_sub").notNull(),
	profissionalId: uuid("profissional_id"),
	perfil: text().notNull(),
	desativadoEm: timestamp("desativado_em", { withTimezone: true, mode: 'string' }),
	criadoEm: timestamp("criado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	uniqueIndex("usuario_profissional_uk").using("btree", table.tenantId.asc().nullsLast().op("uuid_ops"), table.profissionalId.asc().nullsLast().op("uuid_ops")).where(sql`(profissional_id IS NOT NULL)`),
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "usuario_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.profissionalId],
			foreignColumns: [profissional.id, profissional.tenantId],
			name: "usuario_tenant_id_profissional_id_fkey"
		}),
	unique("usuario_tenant_id_id_key").on(table.id, table.tenantId),
	unique("usuario_tenant_id_keycloak_sub_key").on(table.tenantId, table.keycloakSub),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
	check("usuario_perfil_check", sql`perfil = ANY (ARRAY['medico'::text, 'enfermeiro'::text, 'acs'::text, 'recepcao'::text, 'gestor'::text])`),
]);

export const tenant = pgTable("tenant", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	nome: text().notNull(),
	tipo: text().notNull(),
	ibgeMunicipio: char("ibge_municipio", { length: 7 }),
	prazoRegistroTardio: interval("prazo_registro_tardio").default('7 days').notNull(),
	criadoEm: timestamp("criado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(id = (current_setting('app.tenant_id'::text))::uuid)` }),
	check("tenant_tipo_check", sql`tipo = ANY (ARRAY['municipio'::text, 'clinica'::text, 'hospital'::text])`),
]);

export const regraConfigTenant = pgTable("regra_config_tenant", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	regraCodigo: text("regra_codigo").notNull(),
	ligada: boolean().notNull(),
	vigenteDe: date("vigente_de").notNull(),
	usuarioId: uuid("usuario_id").notNull(),
	criadoEm: timestamp("criado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("regra_config_tenant_ix").using("btree", table.tenantId.asc().nullsLast().op("date_ops"), table.regraCodigo.asc().nullsLast().op("uuid_ops"), table.vigenteDe.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "regra_config_tenant_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.usuarioId],
			foreignColumns: [usuario.id, usuario.tenantId],
			name: "regra_config_tenant_tenant_id_usuario_id_fkey"
		}),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
]);

export const pacienteCns = pgTable("paciente_cns", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	pacienteId: uuid("paciente_id").notNull(),
	cns: char({ length: 15 }).notNull(),
	principal: boolean().default(false).notNull(),
	origemSistema: text("origem_sistema"),
	importadoEm: timestamp("importado_em", { withTimezone: true, mode: 'string' }),
	desativadoEm: timestamp("desativado_em", { withTimezone: true, mode: 'string' }),
	motivoDesativacao: text("motivo_desativacao"),
	criadoEm: timestamp("criado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	uniqueIndex("paciente_cns_numero_uk").using("btree", table.tenantId.asc().nullsLast().op("bpchar_ops"), table.cns.asc().nullsLast().op("bpchar_ops")).where(sql`(desativado_em IS NULL)`),
	index("paciente_cns_paciente_ix").using("btree", table.tenantId.asc().nullsLast().op("uuid_ops"), table.pacienteId.asc().nullsLast().op("uuid_ops")),
	uniqueIndex("paciente_cns_principal_uk").using("btree", table.tenantId.asc().nullsLast().op("uuid_ops"), table.pacienteId.asc().nullsLast().op("uuid_ops")).where(sql`principal`),
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "paciente_cns_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.pacienteId],
			foreignColumns: [paciente.id, paciente.tenantId],
			name: "paciente_cns_tenant_id_paciente_id_fkey"
		}),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
	check("paciente_cns_check", sql`(desativado_em IS NULL) OR (motivo_desativacao IS NOT NULL)`),
	check("paciente_cns_check1", sql`(desativado_em IS NULL) OR (NOT principal)`),
]);

export const regra = pgTable("regra", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	codigo: text().notNull(),
	versao: integer().notNull(),
	contexto: text().notNull(),
	nivel: text().notNull(),
	severidade: text().notNull(),
	destino: text(),
	vigenteDe: date("vigente_de").notNull(),
	vigenteAte: date("vigente_ate"),
	condicao: jsonb().notNull(),
	mensagem: text().notNull(),
	correcao: text(),
	criadoEm: timestamp("criado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("regra_contexto_ix").using("btree", table.contexto.asc().nullsLast().op("text_ops"), table.vigenteDe.asc().nullsLast().op("date_ops")),
	unique("regra_codigo_versao_key").on(table.codigo, table.versao),
	check("regra_codigo_check", sql`codigo ~ '^[a-z0-9_.]+$'::text`),
	check("regra_versao_check", sql`versao > 0`),
	check("regra_contexto_check", sql`contexto = ANY (ARRAY['finalizar_atendimento'::text, 'emitir_documento'::text, 'enviar_tiss'::text])`),
	check("regra_nivel_check", sql`nivel = ANY (ARRAY['lei'::text, 'destino'::text, 'padrao'::text, 'opcional'::text])`),
	check("regra_severidade_check", sql`severidade = ANY (ARRAY['trava'::text, 'aviso'::text])`),
	check("regra_vigencia_ck", sql`(vigente_ate IS NULL) OR (vigente_ate >= vigente_de)`),
	check("regra_nivel_severidade_ck", sql`((nivel = 'lei'::text) AND (severidade = 'trava'::text)) OR ((nivel = 'destino'::text) AND (severidade = 'aviso'::text)) OR (nivel = ANY (ARRAY['padrao'::text, 'opcional'::text]))`),
	check("regra_mensagem_clinica_ck", sql`(mensagem !~ 'R\$'::text) AND (mensagem !~ '\mC[1-7]\M'::text) AND (COALESCE(correcao, ''::text) !~ 'R\$'::text) AND (COALESCE(correcao, ''::text) !~ '\mC[1-7]\M'::text)`),
]);

export const avaliacaoRegra = pgTable("avaliacao_regra", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tenantId: uuid("tenant_id").notNull(),
	contexto: text().notNull(),
	alvoTipo: text("alvo_tipo").notNull(),
	alvoId: uuid("alvo_id").notNull(),
	dataFato: date("data_fato").notNull(),
	resultado: text().notNull(),
	usuarioId: uuid("usuario_id").notNull(),
	avaliadoEm: timestamp("avaliado_em", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("avaliacao_regra_alvo_ix").using("btree", table.tenantId.asc().nullsLast().op("text_ops"), table.alvoTipo.asc().nullsLast().op("uuid_ops"), table.alvoId.asc().nullsLast().op("text_ops"), table.avaliadoEm.desc().nullsFirst().op("uuid_ops")),
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "avaliacao_regra_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.usuarioId],
			foreignColumns: [usuario.id, usuario.tenantId],
			name: "avaliacao_regra_tenant_id_usuario_id_fkey"
		}),
	unique("avaliacao_regra_tenant_id_id_key").on(table.id, table.tenantId),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
	check("avaliacao_regra_resultado_check", sql`resultado = ANY (ARRAY['liberado'::text, 'travado'::text])`),
]);

export const registroCodigo = pgTable("registro_codigo", {
	tenantId: uuid("tenant_id").notNull(),
	registroId: uuid("registro_id").notNull(),
	sistema: text().notNull(),
	codigo: text().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "registro_codigo_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.registroId],
			foreignColumns: [registroClinico.id, registroClinico.tenantId],
			name: "registro_codigo_registro_fk"
		}),
	primaryKey({ columns: [table.registroId, table.sistema, table.codigo], name: "registro_codigo_pkey"}),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
	check("registro_codigo_sistema_check", sql`sistema = ANY (ARRAY['CID10'::text, 'CIAP2'::text, 'SIGTAP'::text])`),
]);

export const avaliacaoRegraItem = pgTable("avaliacao_regra_item", {
	tenantId: uuid("tenant_id").notNull(),
	avaliacaoId: uuid("avaliacao_id").notNull(),
	regraId: uuid("regra_id").notNull(),
	severidade: text().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.tenantId],
			foreignColumns: [tenant.id],
			name: "avaliacao_regra_item_tenant_id_fkey"
		}),
	foreignKey({
			columns: [table.regraId],
			foreignColumns: [regra.id],
			name: "avaliacao_regra_item_regra_id_fkey"
		}),
	foreignKey({
			columns: [table.tenantId, table.avaliacaoId],
			foreignColumns: [avaliacaoRegra.id, avaliacaoRegra.tenantId],
			name: "avaliacao_regra_item_tenant_id_avaliacao_id_fkey"
		}),
	primaryKey({ columns: [table.tenantId, table.avaliacaoId, table.regraId], name: "avaliacao_regra_item_pkey"}),
	pgPolicy("isolamento_tenant", { as: "permissive", for: "all", to: ["public"], using: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`, withCheck: sql`(tenant_id = (current_setting('app.tenant_id'::text))::uuid)`  }),
	check("avaliacao_regra_item_severidade_check", sql`severidade = ANY (ARRAY['trava'::text, 'aviso'::text])`),
]);

export const terminologia = pgTable("terminologia", {
	sistema: text().notNull(),
	codigo: text().notNull(),
	descricao: text().notNull(),
	vigenteDe: date("vigente_de").notNull(),
	vigenteAte: date("vigente_ate"),
}, (table) => [
	primaryKey({ columns: [table.sistema, table.codigo, table.vigenteDe], name: "terminologia_pkey"}),
	check("terminologia_sistema_check", sql`sistema = ANY (ARRAY['CID10'::text, 'CIAP2'::text, 'CBO'::text, 'SIGTAP'::text])`),
]);
