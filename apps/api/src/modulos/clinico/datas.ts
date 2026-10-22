/** Dia (AAAA-MM-DD) em que um instante caiu, no fuso de São Paulo. */
export function diaEmSaoPaulo(instante: string): string {
  return new Date(instante).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
}
