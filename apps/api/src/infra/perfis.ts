import { SetMetadata } from '@nestjs/common';

export type Perfil = 'medico' | 'enfermeiro' | 'acs' | 'recepcao' | 'gestor';

export const PERFIS = 'pep:perfis';

/** Só usuários com um destes perfis acessam a rota (403 para os outros). Sem o decorator, qualquer perfil. */
export const Perfis = (...perfis: Perfil[]) => SetMetadata(PERFIS, perfis);
