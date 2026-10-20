// JSON canônico conforme a RFC 8785 (JCS): chaves ordenadas por unidade
// UTF-16, sem espaços, números no formato do ECMAScript. É a entrada do
// SHA-256 do registro clínico, então a mesma informação precisa gerar
// sempre os mesmos bytes, independentemente da ordem em que foi montada.

export function jsonCanonico(valor: unknown): string {
  if (valor === null || typeof valor === 'boolean') return JSON.stringify(valor);

  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) throw new TypeError(`Número não representável em JSON: ${valor}`);
    return JSON.stringify(valor); // -0 vira "0", como pede a RFC
  }

  if (typeof valor === 'string') {
    // A RFC exige texto bem formado: surrogate sem par é recusado
    if (!valor.isWellFormed()) throw new TypeError('Texto com surrogate UTF-16 sem par');
    return JSON.stringify(valor);
  }

  if (Array.isArray(valor)) {
    return `[${valor.map((item: unknown) => {
      if (item === undefined) throw new TypeError('Lista com item undefined');
      return jsonCanonico(item);
    }).join(',')}]`;
  }

  if (typeof valor === 'object' && Object.getPrototypeOf(valor) === Object.prototype) {
    // Como no JSON.stringify, propriedades undefined são omitidas.
    // Comparar strings com < em JS compara unidades UTF-16, como a RFC exige.
    const campos = Object.entries(valor as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([chave, v]) => `${jsonCanonico(chave)}:${jsonCanonico(v)}`);
    return `{${campos.join(',')}}`;
  }

  throw new TypeError(`Tipo não suportado no JSON canônico: ${Object.prototype.toString.call(valor)}`);
}
