import { SetMetadata } from '@nestjs/common';

export const ACESSA_PACIENTE = 'pep:acessa-paciente';

/**
 * Marca uma rota que lê ou grava dado de paciente. A rota precisa chamar
 * AuditoriaService.registrar(); se não chamar, a requisição falha (500)
 * e a transação é desfeita.
 */
export const AcessaPaciente = () => SetMetadata(ACESSA_PACIENTE, true);
