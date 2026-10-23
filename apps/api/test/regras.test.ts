// Motor de regras pela API (#47): avaliação gravada, pendência da última
// avaliação, configuração só do gestor e só de regra configurável.
// As regras de teste usam o contexto enviar_tiss e códigos próprios, para
// não interferir nos testes que avaliam outros contextos ao mesmo tempo.
import { randomUUID } from 'node:crypto';
import { Body, Controller, Get, Inject, type INestApplication, Param, Post } from '@nestjs/common';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RegrasModule, RegrasService } from '../src/modulos/regras/index.js';
import { clienteDe, conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal, limparTenants } from './apoio.js';

/** Só de teste: expõe a avaliação, que na aplicação é chamada pelos outros módulos. */
@Controller('teste-regras')
class AvaliacaoTesteController {
  constructor(@Inject(RegrasService) private readonly regras: RegrasService) {}

  @Post(':alvo')
  avaliar(@Param('alvo') alvo: string, @Body() corpo: { dataFato: string; fato: unknown; destinos?: string[] }) {
    return this.regras.avaliar({ contexto: 'enviar_tiss', alvo: { tipo: 'teste', id: alvo }, ...corpo });
  }

  @Get(':alvo')
  pendencias(@Param('alvo') alvo: string) {
    return this.regras.pendencias({ tipo: 'teste', id: alvo });
  }
}

let app: INestApplication;
let dono: pg.Pool;
let tenantA: string;
let tenantB: string;
let gestorA: ReturnType<typeof clienteDe>;
let recepcaoA: ReturnType<typeof clienteDe>;
let gestorB: ReturnType<typeof clienteDe>;

const REGRAS = [
  ['teste_api.lei', 1, 'lei', 'trava', '2026-01-01', '2026-10-14', { campo: 'guia', vazio: true }, 'Falta a guia'],
  ['teste_api.lei', 2, 'lei', 'trava', '2026-10-15', null, { campo: 'guia', vazio: true }, 'Falta a guia do convênio'],
  ['teste_api.padrao', 1, 'padrao', 'aviso', '2026-01-01', null, { campo: 'carteirinha', vazio: true }, 'Falta a carteirinha'],
] as const;

beforeAll(async () => {
  const { chaves, assinar } = await emissorLocal();
  app = await criarApp(configuracaoTeste(), chaves, { controllers: [AvaliacaoTesteController], imports: [RegrasModule] });
  dono = conexaoDono();
  for (const [codigo, versao, nivel, severidade, de, ate, condicao, mensagem] of REGRAS) {
    await dono.query(
      `insert into regra (codigo, versao, contexto, nivel, severidade, vigente_de, vigente_ate, condicao, mensagem)
       values ($1, $2, 'enviar_tiss', $3, $4, $5, $6, $7, $8) on conflict do nothing`,
      [codigo, versao, nivel, severidade, de, ate, JSON.stringify(condicao), mensagem],
    );
  }
  tenantA = await criarTenant(dono);
  tenantB = await criarTenant(dono);
  gestorA = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'gestor' }), tenantA);
  recepcaoA = clienteDe(app, assinar, await criarUsuario(dono, tenantA), tenantA);
  gestorB = clienteDe(app, assinar, await criarUsuario(dono, tenantB, { perfil: 'gestor' }), tenantB);
});

afterAll(async () => {
  await limparTenants(dono, [tenantA, tenantB]);
  await dono.query(`delete from regra where codigo like 'teste_api.%'`);
  await dono.end();
  await app.close();
});

const codigos = (lista: unknown) => (lista as { codigo: string }[]).map((d) => d.codigo);

describe('avaliação', () => {
  it('trava, avisa e grava a avaliação com a versão da data do fato', async () => {
    const alvo = randomUUID();
    const antes = await recepcaoA.post(`/teste-regras/${alvo}`, { dataFato: '2026-10-14', fato: {} });
    expect(antes.status).toBe(201);
    expect(antes.body).toMatchObject({ liberado: false, travas: [{ codigo: 'teste_api.lei', versao: 1 }] });
    expect(codigos((antes.body as { avisos: unknown }).avisos)).toEqual(['teste_api.padrao']);

    const depois = await recepcaoA.post(`/teste-regras/${alvo}`, { dataFato: '2026-10-15', fato: { carteirinha: '123' } });
    expect(depois.body).toMatchObject({ travas: [{ versao: 2, mensagem: 'Falta a guia do convênio' }], avisos: [] });

    const { rows } = await dono.query<{ resultado: string; itens: number }>(
      `select a.resultado, count(i.regra_id)::int as itens from avaliacao_regra a
         left join avaliacao_regra_item i on i.avaliacao_id = a.id
        where a.alvo_id = $1 group by a.id, a.resultado, a.avaliado_em order by a.avaliado_em`,
      [alvo],
    );
    expect(rows).toEqual([{ resultado: 'travado', itens: 2 }, { resultado: 'travado', itens: 1 }]);
  });

  it('a pendência é o que disparou na última avaliação', async () => {
    const alvo = randomUUID();
    expect((await recepcaoA.get(`/teste-regras/${alvo}`)).body).toEqual([]);
    await recepcaoA.post(`/teste-regras/${alvo}`, { dataFato: '2026-10-20', fato: { guia: 'G1' } });
    expect(codigos((await recepcaoA.get(`/teste-regras/${alvo}`)).body)).toEqual(['teste_api.padrao']);
    await recepcaoA.post(`/teste-regras/${alvo}`, { dataFato: '2026-10-20', fato: { guia: 'G1', carteirinha: '1' } });
    expect((await recepcaoA.get(`/teste-regras/${alvo}`)).body).toEqual([]);
  });

  it('um tenant não vê a avaliação de outro', async () => {
    const alvo = randomUUID();
    await recepcaoA.post(`/teste-regras/${alvo}`, { dataFato: '2026-10-20', fato: {} });
    expect((await gestorB.get(`/teste-regras/${alvo}`)).body).toEqual([]);
  });
});

describe('configuração do gestor', () => {
  it('desliga regra de nível padrao a partir da data, só no próprio tenant', async () => {
    const r = await gestorA.post('/regras/teste_api.padrao/configuracao', { ligada: false, vigenteDe: '2026-10-01' });
    expect(r.status).toBe(201);

    const listaA = (await gestorA.get('/regras?contexto=enviar_tiss&data=2026-10-20')).body as { codigo: string; ligada: boolean }[];
    expect(listaA.find((x) => x.codigo === 'teste_api.padrao')).toMatchObject({ ligada: false, configuravel: true });
    const listaB = (await gestorB.get('/regras?contexto=enviar_tiss&data=2026-10-20')).body as { codigo: string; ligada: boolean }[];
    expect(listaB.find((x) => x.codigo === 'teste_api.padrao')).toMatchObject({ ligada: true });

    const alvo = randomUUID();
    const depois = await recepcaoA.post(`/teste-regras/${alvo}`, { dataFato: '2026-10-20', fato: { guia: 'G' } });
    expect(depois.body).toMatchObject({ liberado: true, avisos: [] });
    const antes = await recepcaoA.post(`/teste-regras/${alvo}`, { dataFato: '2026-09-30', fato: { guia: 'G' } });
    expect(codigos((antes.body as { avisos: unknown }).avisos)).toEqual(['teste_api.padrao']);
  });

  it('não liga nem desliga regra de lei: 422', async () => {
    const r = await gestorA.post('/regras/teste_api.lei/configuracao', { ligada: false });
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ message: 'Regra exigida por lei ou pelo destino não pode ser ligada nem desligada' });
    const lista = (await gestorA.get('/regras?contexto=enviar_tiss')).body as { codigo: string; configuravel: boolean }[];
    expect(lista.find((x) => x.codigo === 'teste_api.lei')).toMatchObject({ configuravel: false });
  });

  it('regra inexistente: 422; outro perfil: 403; contexto inválido: 400', async () => {
    expect((await gestorA.post('/regras/nao.existe/configuracao', { ligada: true })).status).toBe(422);
    expect((await recepcaoA.post('/regras/teste_api.padrao/configuracao', { ligada: true })).status).toBe(403);
    expect((await gestorA.get('/regras?contexto=qualquer')).status).toBe(400);
  });
});
