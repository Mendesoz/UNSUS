// Gerado por "make db-tipos" a partir do banco. Não edite à mão.
import { relations } from "drizzle-orm/relations";
import { tenant, estabelecimento, equipe, profissional, lotacao, paciente, assinatura, envioLote, registroClinico, atendimento, usuario, regraConfigTenant, pacienteCns, avaliacaoRegra, registroCodigo, avaliacaoRegraItem, regra } from "./schema.js";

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
	assinaturas: many(assinatura),
	envioLotes: many(envioLote),
	registroClinicos: many(registroClinico),
	atendimentos: many(atendimento),
	usuarios: many(usuario),
	regraConfigTenants: many(regraConfigTenant),
	pacienteCns: many(pacienteCns),
	avaliacaoRegras: many(avaliacaoRegra),
	registroCodigos: many(registroCodigo),
	avaliacaoRegraItems: many(avaliacaoRegraItem),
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
	registroClinicos: many(registroClinico),
	atendimentos: many(atendimento),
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

export const atendimentoRelations = relations(atendimento, ({one, many}) => ({
	registroClinicos: many(registroClinico),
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
}));

export const usuarioRelations = relations(usuario, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [usuario.tenantId],
		references: [tenant.id]
	}),
	profissional: one(profissional, {
		fields: [usuario.tenantId],
		references: [profissional.id]
	}),
	regraConfigTenants: many(regraConfigTenant),
	avaliacaoRegras: many(avaliacaoRegra),
}));

export const regraConfigTenantRelations = relations(regraConfigTenant, ({one}) => ({
	tenant: one(tenant, {
		fields: [regraConfigTenant.tenantId],
		references: [tenant.id]
	}),
	usuario: one(usuario, {
		fields: [regraConfigTenant.tenantId],
		references: [usuario.id]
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

export const avaliacaoRegraRelations = relations(avaliacaoRegra, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [avaliacaoRegra.tenantId],
		references: [tenant.id]
	}),
	usuario: one(usuario, {
		fields: [avaliacaoRegra.tenantId],
		references: [usuario.id]
	}),
	avaliacaoRegraItems: many(avaliacaoRegraItem),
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

export const avaliacaoRegraItemRelations = relations(avaliacaoRegraItem, ({one}) => ({
	tenant: one(tenant, {
		fields: [avaliacaoRegraItem.tenantId],
		references: [tenant.id]
	}),
	regra: one(regra, {
		fields: [avaliacaoRegraItem.regraId],
		references: [regra.id]
	}),
	avaliacaoRegra: one(avaliacaoRegra, {
		fields: [avaliacaoRegraItem.tenantId],
		references: [avaliacaoRegra.id]
	}),
}));

export const regraRelations = relations(regra, ({many}) => ({
	avaliacaoRegraItems: many(avaliacaoRegraItem),
}));