export { criarBanco, type Banco } from './conexao.js';
export { comTenant, type TransacaoTenant } from './tenant.js';
// Provisório: na etapa da API, cada módulo passa a reexportar só as próprias tabelas
export * as tabelas from './gerado/schema.js';
