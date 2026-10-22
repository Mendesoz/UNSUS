// Gerado por "make db-tipos" a partir do banco. Não edite à mão.
import { relations } from "drizzle-orm/relations";
import { tenant, estabelecimento, equipe, profissional, lotacao, paciente, atendimento, assinatura, envioLote, registroClinico, usuario, pacienteCns, registroCodigo } from "./schema.js";

export const estabelecimentoRelations = relations(estabelecimento, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [estabelecimento.tenantId],
		references: [tenant.id]
	}),
	equipes: many(equipe),
	lotacaos: many(lotacao),
}));

export const tenantRelations = relations(tenant, ({many}) => ({
	estabelecimentos: many(estabelecimento),
	equipes: many(equipe),
	profissionals: many(profissional),
	lotacaos: many(lotacao),
	pacientes: many(paciente),
	atendimentos: many(atendimento),
	assinaturas: many(assinatura),
	envioLotes: many(envioLote),
	registroClinicos: many(registroClinico),
	usuarios: many(usuario),
	pacienteCns: many(pacienteCns),
	registroCodigos: many(registroCodigo),
}));

export const equipeRelations = relations(equipe, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [equipe.tenantId],
		references: [tenant.id]
	}),
	estabelecimento: one(estabelecimento, {
		fields: [equipe.tenantId],
		references: [estabelecimento.id]
	}),
	lotacaos: many(lotacao),
	pacientes: many(paciente),
}));

export const profissionalRelations = relations(profissional, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [profissional.tenantId],
		references: [tenant.id]
	}),
	lotacaos: many(lotacao),
	usuarios: many(usuario),
}));

export const lotacaoRelations = relations(lotacao, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [lotacao.tenantId],
		references: [tenant.id]
	}),
	profissional: one(profissional, {
		fields: [lotacao.tenantId],
		references: [profissional.id]
	}),
	estabelecimento: one(estabelecimento, {
		fields: [lotacao.tenantId],
		references: [estabelecimento.id]
	}),
	equipe: one(equipe, {
		fields: [lotacao.tenantId],
		references: [equipe.id]
	}),
	atendimentos: many(atendimento),
	registroClinicos: many(registroClinico),
}));

export const pacienteRelations = relations(paciente, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [paciente.tenantId],
		references: [tenant.id]
	}),
	equipe: one(equipe, {
		fields: [paciente.tenantId],
		references: [equipe.id]
	}),
	paciente: one(paciente, {
		fields: [paciente.tenantId],
		references: [paciente.id],
		relationName: "paciente_tenantId_paciente_id"
	}),
	pacientes: many(paciente, {
		relationName: "paciente_tenantId_paciente_id"
	}),
	atendimentos: many(atendimento),
	pacienteCns: many(pacienteCns),
}));

export const atendimentoRelations = relations(atendimento, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [atendimento.tenantId],
		references: [tenant.id]
	}),
	paciente: one(paciente, {
		fields: [atendimento.tenantId],
		references: [paciente.id]
	}),
	lotacao: one(lotacao, {
		fields: [atendimento.tenantId],
		references: [lotacao.id]
	}),
	registroClinicos: many(registroClinico),
}));

export const assinaturaRelations = relations(assinatura, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [assinatura.tenantId],
		references: [tenant.id]
	}),
	registroClinicos: many(registroClinico),
}));

export const envioLoteRelations = relations(envioLote, ({one}) => ({
	tenant: one(tenant, {
		fields: [envioLote.tenantId],
		references: [tenant.id]
	}),
}));

export const registroClinicoRelations = relations(registroClinico, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [registroClinico.tenantId],
		references: [tenant.id]
	}),
	atendimento: one(atendimento, {
		fields: [registroClinico.tenantId],
		references: [atendimento.id]
	}),
	lotacao: one(lotacao, {
		fields: [registroClinico.tenantId],
		references: [lotacao.id]
	}),
	registroClinico: one(registroClinico, {
		fields: [registroClinico.tenantId],
		references: [registroClinico.id],
		relationName: "registroClinico_tenantId_registroClinico_id"
	}),
	registroClinicos: many(registroClinico, {
		relationName: "registroClinico_tenantId_registroClinico_id"
	}),
	assinatura: one(assinatura, {
		fields: [registroClinico.tenantId],
		references: [assinatura.id]
	}),
	registroCodigos: many(registroCodigo),
}));

export const usuarioRelations = relations(usuario, ({one}) => ({
	tenant: one(tenant, {
		fields: [usuario.tenantId],
		references: [tenant.id]
	}),
	profissional: one(profissional, {
		fields: [usuario.tenantId],
		references: [profissional.id]
	}),
}));

export const pacienteCnsRelations = relations(pacienteCns, ({one}) => ({
	tenant: one(tenant, {
		fields: [pacienteCns.tenantId],
		references: [tenant.id]
	}),
	paciente: one(paciente, {
		fields: [pacienteCns.tenantId],
		references: [paciente.id]
	}),
}));

export const registroCodigoRelations = relations(registroCodigo, ({one}) => ({
	tenant: one(tenant, {
		fields: [registroCodigo.tenantId],
		references: [tenant.id]
	}),
	registroClinico: one(registroClinico, {
		fields: [registroCodigo.tenantId],
		references: [registroClinico.id]
	}),
}));