// Regenera src/gerado a partir do banco (drizzle-kit pull) e guarda só o
// schema e as relações. O pull também escreve um SQL de migração e um
// snapshot, que descartamos: quem manda no schema é db/migrations.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const saida = '.drizzle-pull';
const destino = 'src/gerado';

rmSync(saida, { recursive: true, force: true });
execFileSync('drizzle-kit', ['pull'], { stdio: 'inherit' });
mkdirSync(destino, { recursive: true });

// bytea vira o tipo de src/tipos.ts
let schema = readFileSync(`${saida}/schema.ts`, 'utf8').replace(
  /\/\/ TODO: failed to parse database type 'bytea'\n(\s*\w+: )unknown\(/g,
  '$1bytea(',
);
if (schema.includes('bytea(')) {
  schema = schema.replace(/^/, "import { bytea } from '../tipos.js';\n");
}
// O pull troca a ordem das classes de operador dos índices (.op("...")) de
// uma execução para outra, e isso quebra a conferência do CI. Elas não
// servem às consultas, e quem manda no índice é a migração: saem daqui.
schema = schema.replace(/\.op\("\w+"\)/g, '');
// Qualquer outro tipo desconhecido precisa ser tratado aqui, não ignorado
if (/TODO|unknown\(/.test(schema)) {
  console.error('  o pull gerou tipos desconhecidos; trate em scripts/gerar-tipos.mjs:');
  console.error(schema.split('\n').filter((l) => /TODO|unknown\(/.test(l)).join('\n'));
  process.exit(1);
}
const aviso = '// Gerado por "make db-tipos" a partir do banco. Não edite à mão.\n';
writeFileSync(`${destino}/schema.ts`, aviso + schema);
// O TypeScript com NodeNext exige a extensão nos imports relativos
writeFileSync(
  `${destino}/relations.ts`,
  aviso + readFileSync(`${saida}/relations.ts`, 'utf8').replace('from "./schema"', 'from "./schema.js"'),
);
rmSync(saida, { recursive: true, force: true });
console.log(`  tipos atualizados em ${destino}`);
