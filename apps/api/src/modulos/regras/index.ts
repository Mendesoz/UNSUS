// Interface pública do módulo de regras: o que os outros módulos podem usar.
export { type AvaliacaoGravada, RegrasService } from './regras.service.js';
export { RegrasModule } from './regras.module.js';
export type { Contexto as ContextoRegra, Disparo } from '@pep/regras';
