import { Inject, Injectable } from '@nestjs/common';
import { avaliar, type ConfigRegra, type Contexto, type Disparo, type Regra, regraLigada } from '@pep/regras';
import { and, asc, desc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import { Contexto as ContextoRequisicao } from '../../infra/contexto.js';
import { avaliacaoRegra, avaliacaoRegraItem, regra, regraConfigTenant } from './tabelas.js';

export interface AvaliacaoGravada {
  avaliacaoId: string;
  liberado: boolean;
  travas: Disparo[];
  avisos: Disparo[];
}

/** vigente_ate é inclusivo: o último dia em que a versão vale. */
const vigenteEm = (data: string) => and(lte(regra.vigenteDe, data), or(isNull(regra.vigenteAte), gte(regra.vigenteAte, data)));

/**
 * Motor de regras com vigência e severidade (#47). As regras são dado
 * global (make regras); o gestor só liga ou desliga as de nível padrao e
 * opcional. Cada avaliação fica gravada, mesmo sem nada disparado: a
 * pendência de um alvo é o que disparou na última avaliação dele.
 */
@Injectable()
export class RegrasService {
  constructor(@Inject(ContextoRequisicao) private readonly contexto: ContextoRequisicao) {}

  /** Regras do contexto vigentes na data do fato (D10). */
  private async vigentes(contexto: Contexto, data: string): Promise<Regra[]> {
    const linhas = await this.contexto.atual.tx
      .select()
      .from(regra)
      .where(and(eq(regra.contexto, contexto), vigenteEm(data)))
      .orderBy(asc(regra.codigo));
    return linhas.map((r) => ({ ...r, condicao: r.condicao }) as Regra);
  }

  /** Histórico de configuração do tenant, na ordem em que foi gravado. */
  private configuracoes(): Promise<ConfigRegra[]> {
    return this.contexto.atual.tx
      .select({ regraCodigo: regraConfigTenant.regraCodigo, ligada: regraConfigTenant.ligada, vigenteDe: regraConfigTenant.vigenteDe })
      .from(regraConfigTenant)
      .orderBy(asc(regraConfigTenant.criadoEm));
  }

  /**
   * Avalia o contexto para um alvo e grava o resultado na transação da
   * requisição. Quem chama decide o que fazer com as travas e os avisos.
   */
  async avaliar(entrada: {
    contexto: Contexto;
    alvo: { tipo: string; id: string };
    dataFato: string;
    fato: unknown;
    destinos?: string[];
  }): Promise<AvaliacaoGravada> {
    const { tx, tenantId, usuario } = this.contexto.atual;
    const resultado = avaliar(await this.vigentes(entrada.contexto, entrada.dataFato), {
      contexto: entrada.contexto,
      dataFato: entrada.dataFato,
      fato: entrada.fato,
      ...(entrada.destinos && { destinos: entrada.destinos }),
      configuracoes: await this.configuracoes(),
    });
    const [gravada] = await tx
      .insert(avaliacaoRegra)
      .values({
        tenantId,
        contexto: entrada.contexto,
        alvoTipo: entrada.alvo.tipo,
        alvoId: entrada.alvo.id,
        dataFato: entrada.dataFato,
        resultado: resultado.liberado ? 'liberado' : 'travado',
        usuarioId: usuario.id,
      })
      .returning({ id: avaliacaoRegra.id });
    const disparos = [...resultado.travas, ...resultado.avisos];
    if (disparos.length) {
      await tx.insert(avaliacaoRegraItem).values(
        disparos.map((d) => ({ tenantId, avaliacaoId: gravada!.id, regraId: d.regraId, severidade: d.severidade })),
      );
    }
    return { avaliacaoId: gravada!.id, ...resultado };
  }

  /** O que disparou na última avaliação do alvo (vazio se nunca foi avaliado ou se nada disparou). */
  async pendencias(alvo: { tipo: string; id: string }): Promise<Disparo[]> {
    const { tx } = this.contexto.atual;
    const [ultima] = await tx
      .select({ id: avaliacaoRegra.id })
      .from(avaliacaoRegra)
      .where(and(eq(avaliacaoRegra.alvoTipo, alvo.tipo), eq(avaliacaoRegra.alvoId, alvo.id)))
      .orderBy(desc(avaliacaoRegra.avaliadoEm))
      .limit(1);
    if (!ultima) return [];
    return tx
      .select({
        regraId: regra.id,
        codigo: regra.codigo,
        versao: regra.versao,
        severidade: avaliacaoRegraItem.severidade,
        mensagem: regra.mensagem,
        correcao: regra.correcao,
      })
      .from(avaliacaoRegraItem)
      .innerJoin(regra, eq(regra.id, avaliacaoRegraItem.regraId))
      .where(eq(avaliacaoRegraItem.avaliacaoId, ultima.id))
      .orderBy(asc(regra.codigo)) as Promise<Disparo[]>;
  }

  /** Regras do contexto na data, com o estado para o tenant e se o gestor pode mudar. */
  async listar(contexto: Contexto, data: string) {
    const configuracoes = await this.configuracoes();
    return (await this.vigentes(contexto, data)).map((r) => ({
      codigo: r.codigo,
      versao: r.versao,
      nivel: r.nivel,
      severidade: r.severidade,
      destino: r.destino,
      vigenteDe: r.vigenteDe,
      vigenteAte: r.vigenteAte,
      mensagem: r.mensagem,
      correcao: r.correcao,
      ligada: regraLigada(r, configuracoes, data),
      configuravel: r.nivel === 'padrao' || r.nivel === 'opcional',
    }));
  }

  /** O gestor liga ou desliga uma regra a partir de uma data. O banco recusa lei e destino (D4). */
  async configurar(codigo: string, dados: { ligada: boolean; vigenteDe: string }) {
    const { tx, tenantId, usuario } = this.contexto.atual;
    const [gravada] = await tx
      .insert(regraConfigTenant)
      .values({ tenantId, regraCodigo: codigo, ligada: dados.ligada, vigenteDe: dados.vigenteDe, usuarioId: usuario.id })
      .returning({
        regraCodigo: regraConfigTenant.regraCodigo,
        ligada: regraConfigTenant.ligada,
        vigenteDe: regraConfigTenant.vigenteDe,
        criadoEm: regraConfigTenant.criadoEm,
      });
    return gravada!;
  }
}
