// Carga das regras pela linha de comando (make regras).
// Conecta como dono do banco: a regra é global e a aplicação só lê.
//   node dist/cli.js <arquivos.json...>
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { aplicarCarga, conferirRegras, type RegraArquivo } from './carga.js';

const arquivos = process.argv.slice(2);
if (arquivos.length === 0) {
  console.log('  nenhum arquivo de regras em data/regras/');
  process.exit(0);
}

let regras: RegraArquivo[];
try {
  regras = arquivos.flatMap((arquivo) => {
    try {
      return conferirRegras(JSON.parse(readFileSync(arquivo, 'utf8')));
    } catch (erro) {
      throw new Error(`${arquivo}: ${erro instanceof Error ? erro.message : String(erro)}`, { cause: erro });
    }
  });
} catch (erro) {
  console.error(`  ${erro instanceof Error ? erro.message : String(erro)}`);
  process.exit(1);
}

const cliente = new pg.Client({
  host: process.env.PGHOST ?? 'localhost',
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  database: process.env.PGDATABASE ?? process.env.POSTGRES_DB ?? 'pep',
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
});
await cliente.connect();
try {
  await cliente.query('begin');
  const r = await aplicarCarga(cliente, regras);
  await cliente.query('commit');
  console.log(`  regras: ${r.novas} nova(s), ${r.encerradas} encerrada(s), ${r.inalteradas} sem mudança`);
} catch (erro) {
  await cliente.query('rollback');
  console.error(`  ${erro instanceof Error ? erro.message : String(erro)}`);
  process.exitCode = 1;
} finally {
  await cliente.end();
}
