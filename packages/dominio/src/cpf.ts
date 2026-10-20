// CPF: 11 dígitos sem máscara; os dois últimos são dígitos verificadores.

function digitoVerificador(base: string): number {
  // Pesos decrescentes, terminando em 2: 10..2 para o 1º dígito, 11..2 para o 2º
  let soma = 0;
  for (let i = 0; i < base.length; i++) {
    soma += Number(base[i]) * (base.length + 1 - i);
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

export function validarCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf)) return false;
  // Sequências repetidas (000..., 111...) passam no cálculo, mas não são CPFs
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  const d1 = digitoVerificador(cpf.slice(0, 9));
  const d2 = digitoVerificador(cpf.slice(0, 9) + String(d1));
  return cpf.endsWith(`${d1}${d2}`);
}

/** Gera um CPF com dígitos verificadores válidos, só para dados sintéticos. */
export function gerarCpf(aleatorio: () => number = Math.random): string {
  let base: string;
  do {
    base = Array.from({ length: 9 }, () => Math.floor(aleatorio() * 10)).join('');
  } while (/^(\d)\1{8}$/.test(base));
  const d1 = digitoVerificador(base);
  const d2 = digitoVerificador(base + String(d1));
  return `${base}${d1}${d2}`;
}
