import { SetMetadata } from '@nestjs/common';

export const PUBLICO = 'pep:publico';

/** Rota sem login e sem tenant (só para saúde do serviço). Nunca use em rota com dado de negócio. */
export const Publico = () => SetMetadata(PUBLICO, true);
