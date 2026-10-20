// CNS (Cartão Nacional de Saúde): 15 dígitos sem máscara.
// - Definitivo (começa com 1 ou 2): os 11 primeiros dígitos são o PIS, e o
//   final é "000" + DV, ou "001" + DV quando o DV calculado dá 10.
// - Provisório (começa com 7, 8 ou 9): a soma ponderada dos 15 dígitos,
//   com pesos de 15 a 1, é múltipla de 11.

function somaPonderada(digitos: string): number {
  let soma = 0;
  for (let i = 0; i < digitos.length; i++) {
    soma += Number(digitos[i]) * (15 - i);
  }
  return soma;
}

function cnsDefinitivo(pis: string): string {
  const soma = somaPonderada(pis);
  let dv = 11 - (soma % 11);
  if (dv === 11) dv = 0;
  if (dv !== 10) return `${pis}000${dv}`;
  // DV 10: soma 2 (o "1" do "001" no peso 2) e recalcula
  dv = 11 - ((soma + 2) % 11);
  if (dv === 11) dv = 0;
  return `${pis}001${dv}`;
}

export function validarCns(cns: string): boolean {
  if (!/^\d{15}$/.test(cns)) return false;
  switch (cns[0]) {
    case '1':
    case '2':
      return cnsDefinitivo(cns.slice(0, 11)) === cns;
    case '7':
    case '8':
    case '9':
      return somaPonderada(cns) % 11 === 0;
    default:
      return false;
  }
}

/** Gera um CNS definitivo válido, só para dados sintéticos. */
export function gerarCns(aleatorio: () => number = Math.random): string {
  const primeiro = aleatorio() < 0.5 ? '1' : '2';
  const resto = Array.from({ length: 10 }, () => Math.floor(aleatorio() * 10)).join('');
  return cnsDefinitivo(primeiro + resto);
}
