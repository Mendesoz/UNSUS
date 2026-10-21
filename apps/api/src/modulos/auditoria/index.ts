// Interface pública do módulo de auditoria: o que os outros módulos podem usar.
export { AuditoriaModule } from './auditoria.module.js';
export { type AcaoAuditada, AuditoriaService, type RegistroDeAcesso } from './auditoria.service.js';
export { AcessaPaciente } from '../../infra/acessa-paciente.js';
