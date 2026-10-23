// Tabelas que pertencem a este módulo. Só este arquivo importa tabelas do
// @pep/db; outro módulo que precise destes dados usa os serviços do index.
import { tabelas } from '@pep/db';

export const { regra, regraConfigTenant, avaliacaoRegra, avaliacaoRegraItem } = tabelas;
