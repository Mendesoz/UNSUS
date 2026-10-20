// Regra de lint das fronteiras entre módulos da API (regra 4 do CLAUDE.md):
// - um módulo usa outro só pelo index dele (os serviços que ele exporta);
// - só o tabelas.ts de cada módulo importa tabelas do @pep/db.
import path from 'node:path';

const MODULO = /[\\/]src[\\/]modulos[\\/]([^\\/]+)[\\/]/;

function moduloDe(arquivo) {
  return MODULO.exec(arquivo)?.[1] ?? null;
}

function ehIndexDoModulo(alvo, modulo) {
  return /^index\.[jt]s$/.test(path.basename(alvo)) && path.basename(path.dirname(alvo)) === modulo
    && path.basename(path.dirname(path.dirname(alvo))) === 'modulos';
}

function importaTabelas(no) {
  if (no.type === 'ExportAllDeclaration') return true;
  const especificadores = no.specifiers ?? [];
  return especificadores.some((e) =>
    e.type === 'ImportNamespaceSpecifier'
    || ((e.type === 'ImportSpecifier' || e.type === 'ExportSpecifier')
      && (e.imported?.name ?? e.local?.name) === 'tabelas'));
}

const fronteirasDeModulo = {
  meta: {
    type: 'problem',
    docs: { description: 'Módulos só se comunicam pelos serviços exportados no index' },
    messages: {
      porDentro: 'Use o módulo "{{alvo}}" pelo index dele (os serviços que ele exporta), não por dentro.',
      tabelas: 'Só o tabelas.ts de um módulo importa tabelas do @pep/db; os outros arquivos usam os serviços.',
    },
    schema: [],
  },
  create(context) {
    const arquivo = context.filename;
    const origem = moduloDe(arquivo);

    function verificar(no) {
      const fonte = no.source?.value;
      if (typeof fonte !== 'string') return;

      if (fonte === '@pep/db' && path.basename(arquivo) !== 'tabelas.ts' && importaTabelas(no)) {
        context.report({ node: no, messageId: 'tabelas' });
      }

      if (!fonte.startsWith('.')) return;
      const alvo = path.resolve(path.dirname(arquivo), fonte);
      const moduloAlvo = moduloDe(alvo);
      if (moduloAlvo && moduloAlvo !== origem && !ehIndexDoModulo(alvo, moduloAlvo)) {
        context.report({ node: no, messageId: 'porDentro', data: { alvo: moduloAlvo } });
      }
    }

    return {
      ImportDeclaration: verificar,
      ExportNamedDeclaration: verificar,
      ExportAllDeclaration: verificar,
      ImportExpression: (no) => verificar({ ...no, source: no.source, specifiers: [{ type: 'ImportNamespaceSpecifier' }] }),
    };
  },
};

export default { rules: { 'fronteiras-de-modulo': fronteirasDeModulo } };
