// Regras de domínio sem I/O, usadas pela API e pela web.
// O hash fica em "@pep/dominio/hash" porque depende de node:crypto.
export { validarCpf, gerarCpf } from './cpf.js';
export { validarCns, gerarCns } from './cns.js';
export { jsonCanonico } from './json-canonico.js';
export { ehUuid } from './uuid.js';
