// Carga de terminologia pela linha de comando (make terminologia).
// Conecta como dono do banco: terminologia é global e a aplicação só lê.
//   node dist/cli.js <CID10|CIAP2|CBO|SIGTAP> [--vigente-de AAAA-MM-DD] <arquivos ou pasta...>
import pg from 'pg';
import { aplicarCarga } from './carga.js';
import { leitores, type Sistema } from './formatos.js';

const [sistema, ...resto] = process.argv.slice(2);
const i = resto.indexOf('--vigente-de');
const vigenteInformada = i >= 0 ? resto[i + 1] : undefined;
const arquivos = i >= 0 ? resto.filter((_, j) => j !== i && j !== i + 1) : resto;

if (!sistema || !(sistema in leitores) || arquivos.length === 0) {
  console.error('uso: cli.js <CID10|CIAP2|CBO|SIGTAP> [--vigente-de AAAA-MM-DD] <arquivos...>');
  process.exit(2);
}

const versao = leitores[sistema as Sistema](arquivos);
const vigenteDe = versao.vigenteDe ?? vigenteInformada;
if (!vigenteDe) {
  console.error(`${sistema}: informe --vigente-de (a data em que esta versão passa a valer)`);
  process.exit(2);
}
if (versao.vigenteDe && vigenteInformada && vigenteInformada !== versao.vigenteDe) {
  console.error(`${sistema}: o arquivo é da competência ${versao.vigenteDe}, mas foi informado ${vigenteInformada}`);
  process.exit(2);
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
  const relatorio = await aplicarCarga(cliente, sistema as Sistema, vigenteDe, versao.itens);
  await cliente.query('commit');
  console.log(`  ${relatorio.sistema} vigente desde ${relatorio.vigenteDe}: ${relatorio.novos} novo(s), ` +
    `${relatorio.alterados} alterado(s), ${relatorio.encerrados} encerrado(s), ${relatorio.inalterados} sem mudança`);
} catch (erro) {
  await cliente.query('rollback');
  console.error(`  ${erro instanceof Error ? erro.message : String(erro)}`);
  process.exitCode = 1;
} finally {
  await cliente.end();
}
