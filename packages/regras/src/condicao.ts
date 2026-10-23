// Condição declarativa de uma regra (regra 12: regra é dado, nunca código).
// A regra dispara quando a condição é verdadeira sobre o fato avaliado.
//   { "campo": "paciente.cpf", "vazio": true }
//   { "todas": [ { "campo": "fontePagamento", "igual": "sus" }, { "campo": "paciente.cpf", "vazio": true } ] }

type Valor = string | number | boolean | null;

export type Condicao =
  | { todas: Condicao[] }
  | { alguma: Condicao[] }
  | { nao: Condicao }
  | { campo: string; vazio: boolean }
  | { campo: string; igual: Valor }
  | { campo: string; diferente: Valor }
  | { campo: string; em: Valor[] }
  | { campo: string; maior: number }
  | { campo: string; menor: number };

const OPERADORES = ['vazio', 'igual', 'diferente', 'em', 'maior', 'menor'] as const;
const CAMPO = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)*$/;

const ehObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const ehValor = (x: unknown): x is Valor => x === null || ['string', 'number', 'boolean'].includes(typeof x);

/** Confere a forma da condição antes da carga. Devolve os problemas encontrados (vazio = válida). */
export function problemasDaCondicao(c: unknown, caminho = 'condicao'): string[] {
  if (!ehObjeto(c)) return [`${caminho}: precisa ser um objeto`];
  const chaves = Object.keys(c);
  if ('todas' in c || 'alguma' in c) {
    const lista = c.todas ?? c.alguma;
    if (chaves.length !== 1 || !Array.isArray(lista) || lista.length === 0) {
      return [`${caminho}: "todas" ou "alguma" sozinho, com uma lista não vazia`];
    }
    return lista.flatMap((item, i) => problemasDaCondicao(item, `${caminho}.${chaves[0]}[${i}]`));
  }
  if ('nao' in c) {
    return chaves.length === 1 ? problemasDaCondicao(c.nao, `${caminho}.nao`) : [`${caminho}: "nao" sozinho`];
  }
  if (typeof c.campo !== 'string' || !CAMPO.test(c.campo)) return [`${caminho}: "campo" ausente ou fora do formato`];
  const ops = chaves.filter((k) => k !== 'campo');
  const op = ops[0];
  if (ops.length !== 1 || !OPERADORES.includes(op as (typeof OPERADORES)[number])) {
    return [`${caminho}: um operador entre ${OPERADORES.join(', ')}`];
  }
  const v = c[op!];
  const ok =
    (op === 'vazio' && typeof v === 'boolean') ||
    ((op === 'igual' || op === 'diferente') && ehValor(v)) ||
    (op === 'em' && Array.isArray(v) && v.length > 0 && v.every(ehValor)) ||
    ((op === 'maior' || op === 'menor') && typeof v === 'number');
  return ok ? [] : [`${caminho}: valor inválido para "${op}"`];
}

/** Valor de um campo com pontos ("paciente.cpf") dentro do fato. */
function ler(fato: unknown, campo: string): unknown {
  let atual = fato;
  for (const parte of campo.split('.')) {
    if (!ehObjeto(atual)) return undefined;
    atual = atual[parte];
  }
  return atual;
}

const vazio = (v: unknown) =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

/** A condição é verdadeira para o fato? Campo ausente conta como vazio e nunca é igual a nada. */
export function condicaoVerdadeira(c: Condicao, fato: unknown): boolean {
  if ('todas' in c) return c.todas.every((x) => condicaoVerdadeira(x, fato));
  if ('alguma' in c) return c.alguma.some((x) => condicaoVerdadeira(x, fato));
  if ('nao' in c) return !condicaoVerdadeira(c.nao, fato);
  const v = ler(fato, c.campo);
  if ('vazio' in c) return vazio(v) === c.vazio;
  if ('igual' in c) return v === c.igual;
  if ('diferente' in c) return v !== undefined && v !== c.diferente;
  if ('em' in c) return c.em.includes(v as Valor);
  if ('maior' in c) return typeof v === 'number' && v > c.maior;
  return typeof v === 'number' && v < c.menor;
}
