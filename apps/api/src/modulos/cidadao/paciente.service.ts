import { Inject, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { TransacaoTenant } from '@pep/db';
import { and, asc, desc, eq, ilike, inArray, isNull, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { Contexto } from '../../infra/contexto.js';
import { erroPostgres } from '../../infra/erros.js';
import { esquemas, problemas } from '../../infra/esquemas.js';
import { AuditoriaService } from '../auditoria/index.js';
import { paciente, pacienteCns } from './tabelas.js';

export const dadosPaciente = z.strictObject({
  nome: esquemas.texto(),
  nomeSocial: esquemas.texto().optional(),
  dataNascimento: esquemas.dataPassada,
  /** M, F ou I (indeterminado) */
  sexo: z.enum(['M', 'F', 'I']),
  /** Identificador principal do paciente (D5 de docs/decisoes.md) */
  cpf: esquemas.cpf.optional(),
  /** Todos os CNS do paciente; o primeiro é o principal */
  cns: z
    .array(esquemas.cns)
    .max(10)
    .refine((l) => new Set(l).size === l.length, 'CNS repetido na lista')
    .default([]),
  nomeMae: esquemas.texto().optional(),
});

export const novoCns = z.strictObject({ cns: esquemas.cns, principal: z.boolean().default(false) });
export const desativacaoCns = z.strictObject({ motivo: esquemas.texto(500) });

export const buscaPaciente = z
  .strictObject({ cpf: esquemas.cpf.optional(), cns: esquemas.cns.optional(), nome: esquemas.texto().min(3).optional() })
  .refine((b) => b.cpf ?? b.cns ?? b.nome, { message: 'Informe CPF, CNS ou nome' });

export const importacao = z.strictObject({
  /** Sistema de origem, ex.: pec_esus, planilha_clinica_x */
  origemSistema: z.string().regex(/^[a-z0-9_-]{2,50}$/, 'Use letras minúsculas, dígitos, _ ou - (2 a 50)'),
  itens: z.array(z.unknown()).min(1).max(1000),
});

const itemImportado = dadosPaciente.extend({ origemId: esquemas.texto() });

const campos = {
  id: paciente.id,
  nome: paciente.nome,
  nomeSocial: paciente.nomeSocial,
  dataNascimento: paciente.dataNascimento,
  sexo: paciente.sexo,
  cpf: paciente.cpf,
  nomeMae: paciente.nomeMae,
  origemSistema: paciente.origemSistema,
  origemId: paciente.origemId,
  importadoEm: paciente.importadoEm,
  criadoEm: paciente.criadoEm,
};

type DadosPaciente = z.output<typeof dadosPaciente>;

export type ResultadoItem =
  | { origemId: string; situacao: 'criado' | 'ja_existia'; pacienteId: string }
  | { origemId: string | null; situacao: 'conflito'; motivo: string; pacienteExistenteId: string | null }
  | { origemId: string | null; situacao: 'rejeitado'; problemas: { campo: string; mensagem: string }[] };

const colunas = (d: DadosPaciente) => ({
  nome: d.nome,
  nomeSocial: d.nomeSocial ?? null,
  dataNascimento: d.dataNascimento,
  sexo: d.sexo,
  cpf: d.cpf ?? null,
  nomeMae: d.nomeMae ?? null,
});

export interface CnsDoPaciente {
  numero: string;
  principal: boolean;
}

/**
 * Cadastro de pacientes (índice mestre do cidadão). Toda leitura e escrita
 * grava em log_acesso pela auditoria. O CPF é o identificador principal; os
 * CNS ficam em paciente_cns, vários por paciente, um deles principal. CNS
 * não se apaga: o errado é desativado, com motivo.
 */
@Injectable()
export class PacienteService {
  constructor(
    @Inject(Contexto) private readonly contexto: Contexto,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  async criar(dados: DadosPaciente) {
    const { tx, tenantId } = this.contexto.atual;
    // CPF ou CNS repetido no tenant: o índice único responde 409
    const [criado] = await tx.insert(paciente).values({ tenantId, ...colunas(dados) }).returning(campos);
    const cns = await this.gravarCns(tx, criado!.id, dados.cns);
    await this.auditoria.registrar({ acao: 'criar', recurso: 'paciente', pacienteId: criado!.id });
    return { ...criado!, cns };
  }

  /** Só confirma que o paciente existe no tenant; quem chama registra o acesso. */
  async existe(id: string): Promise<boolean> {
    const [achado] = await this.contexto.atual.tx.select({ id: paciente.id }).from(paciente).where(eq(paciente.id, id));
    return Boolean(achado);
  }

  async buscarPorId(id: string) {
    const [encontrado] = await this.contexto.atual.tx.select(campos).from(paciente).where(eq(paciente.id, id));
    if (!encontrado) throw new NotFoundException('Paciente não encontrado');
    await this.auditoria.registrar({ acao: 'ler', recurso: 'paciente', pacienteId: id });
    return (await this.comCns([encontrado]))[0]!;
  }

  /**
   * Paciente com todos os CNS, inclusive os desativados (exportação do
   * prontuário: nada é descartado). Não registra acesso; quem chama registra.
   */
  async paraExportacao(id: string) {
    const { tx } = this.contexto.atual;
    const [encontrado] = await tx.select(campos).from(paciente).where(eq(paciente.id, id));
    if (!encontrado) throw new NotFoundException('Paciente não encontrado');
    const cns = await tx
      .select({
        numero: pacienteCns.cns,
        principal: pacienteCns.principal,
        criadoEm: pacienteCns.criadoEm,
        desativadoEm: pacienteCns.desativadoEm,
      })
      .from(pacienteCns)
      .where(eq(pacienteCns.pacienteId, id))
      .orderBy(desc(pacienteCns.principal), asc(pacienteCns.criadoEm), asc(pacienteCns.cns));
    return { ...encontrado, cns };
  }

  async buscar(filtro: z.output<typeof buscaPaciente>) {
    const condicoes: SQL[] = [];
    if (filtro.cpf) condicoes.push(eq(paciente.cpf, filtro.cpf));
    // Qualquer CNS ativo do paciente, principal ou não
    if (filtro.cns) condicoes.push(inArray(paciente.id, this.comCnsAtivo(filtro.cns)));
    if (filtro.nome) condicoes.push(ilike(paciente.nome, `%${filtro.nome.replace(/[\\%_]/g, '\\$&')}%`));
    const encontrados = await this.contexto.atual.tx
      .select(campos)
      .from(paciente)
      .where(and(...condicoes))
      .orderBy(asc(paciente.nome))
      .limit(50);
    // A busca fica registrada mesmo sem resultado; cada paciente devolvido também
    await this.auditoria.registrar({ acao: 'ler', recurso: 'paciente_busca' });
    for (const p of encontrados) await this.auditoria.registrar({ acao: 'ler', recurso: 'paciente', pacienteId: p.id });
    return this.comCns(encontrados);
  }

  /**
   * Importação idempotente por (origem_sistema, origem_id): reimportar não
   * duplica. Nada some em silêncio: item que não mapeia volta como rejeitado,
   * com os problemas, e CPF/CNS já usado por outro paciente volta como conflito.
   */
  async importar(origemSistema: string, itens: unknown[]) {
    const { tx, tenantId } = this.contexto.atual;
    await this.auditoria.registrar({ acao: 'criar', recurso: `importacao:${origemSistema}` });
    const resultados: ResultadoItem[] = [];

    for (const bruto of itens) {
      const origemDoBruto = typeof bruto === 'object' && bruto && 'origemId' in bruto ? String(bruto.origemId) : null;
      const item = itemImportado.safeParse(bruto);
      if (!item.success) {
        resultados.push({ origemId: origemDoBruto, situacao: 'rejeitado', problemas: problemas(item.error) });
        continue;
      }
      const { origemId, ...dados } = item.data;

      const existente = await this.porOrigem(origemSistema, origemId);
      if (existente) {
        resultados.push({ origemId, situacao: 'ja_existia', pacienteId: existente });
        continue;
      }

      try {
        // Savepoint por item: um conflito não derruba a importação inteira
        const importadoEm = new Date().toISOString();
        const id = await tx.transaction(async (sp) => {
          const [criado] = await sp
            .insert(paciente)
            .values({ tenantId, ...colunas(dados), origemSistema, origemId, importadoEm })
            .returning({ id: paciente.id });
          await this.gravarCns(sp, criado!.id, dados.cns, { origemSistema, importadoEm });
          return criado!.id;
        });
        await this.auditoria.registrar({ acao: 'criar', recurso: 'paciente_importado', pacienteId: id });
        resultados.push({ origemId, situacao: 'criado', pacienteId: id });
      } catch (erro) {
        const pg = erroPostgres(erro);
        if (pg?.code !== '23505') throw erro;
        if (pg.constraint === 'paciente_origem_uk') {
          // Outra importação simultânea criou o mesmo item
          resultados.push({ origemId, situacao: 'ja_existia', pacienteId: (await this.porOrigem(origemSistema, origemId))! });
          continue;
        }
        const porCpf = pg.constraint === 'paciente_cpf_uk';
        const [outro] = porCpf
          ? await tx.select({ id: paciente.id }).from(paciente).where(eq(paciente.cpf, dados.cpf!))
          : await tx
              .select({ id: pacienteCns.pacienteId })
              .from(pacienteCns)
              .where(and(inArray(pacienteCns.cns, dados.cns), isNull(pacienteCns.desativadoEm)))
              .limit(1);
        resultados.push({
          origemId,
          situacao: 'conflito',
          motivo: porCpf ? 'CPF já cadastrado em outro paciente' : 'CNS já cadastrado em outro paciente',
          pacienteExistenteId: outro?.id ?? null,
        });
      }
    }

    const contar = (s: ResultadoItem['situacao']) => resultados.filter((r) => r.situacao === s).length;
    return {
      origemSistema,
      total: itens.length,
      criados: contar('criado'),
      jaExistiam: contar('ja_existia'),
      conflitos: contar('conflito'),
      rejeitados: contar('rejeitado'),
      itens: resultados,
    };
  }

  /** Acrescenta um CNS. Vira o principal se for pedido ou se o paciente ainda não tiver nenhum. */
  async adicionarCns(pacienteId: string, dados: z.output<typeof novoCns>) {
    const { tx, tenantId } = this.contexto.atual;
    await this.exigirPaciente(pacienteId);
    const atuais = await this.cnsAtivos([pacienteId]);
    const principal = dados.principal || atuais.length === 0;
    if (principal) await this.tirarPrincipal(pacienteId);
    await tx.insert(pacienteCns).values({ tenantId, pacienteId, cns: dados.cns, principal });
    await this.auditoria.registrar({ acao: 'criar', recurso: 'paciente_cns', pacienteId });
    return this.listaCns(pacienteId);
  }

  async definirPrincipal(pacienteId: string, numero: string) {
    const { tx } = this.contexto.atual;
    const alvo = await this.exigirCnsAtivo(pacienteId, numero);
    if (!alvo.principal) {
      await this.tirarPrincipal(pacienteId);
      await tx.update(pacienteCns).set({ principal: true }).where(eq(pacienteCns.id, alvo.id));
    }
    await this.auditoria.registrar({ acao: 'alterar', recurso: 'paciente_cns', pacienteId });
    return this.listaCns(pacienteId);
  }

  /**
   * Desativa um CNS digitado errado ou de outra pessoa. O número sai da busca
   * e fica livre para o paciente certo; a linha continua no histórico.
   */
  async desativarCns(pacienteId: string, numero: string, motivo: string) {
    const { tx } = this.contexto.atual;
    const alvo = await this.exigirCnsAtivo(pacienteId, numero);
    if (alvo.principal && (await this.cnsAtivos([pacienteId])).length > 1) {
      throw new UnprocessableEntityException('Este é o CNS principal: defina outro como principal antes de desativá-lo');
    }
    await tx
      .update(pacienteCns)
      .set({ principal: false, desativadoEm: new Date().toISOString(), motivoDesativacao: motivo })
      .where(eq(pacienteCns.id, alvo.id));
    await this.auditoria.registrar({ acao: 'alterar', recurso: 'paciente_cns', pacienteId });
    return this.listaCns(pacienteId);
  }

  /** Grava a lista de CNS de um paciente novo; o primeiro é o principal. */
  private async gravarCns(
    tx: TransacaoTenant,
    pacienteId: string,
    numeros: string[],
    procedencia: { origemSistema: string; importadoEm: string } | null = null,
  ): Promise<CnsDoPaciente[]> {
    if (!numeros.length) return [];
    const { tenantId } = this.contexto.atual;
    await tx
      .insert(pacienteCns)
      .values(numeros.map((cns, i) => ({ tenantId, pacienteId, cns, principal: i === 0, ...procedencia })));
    return numeros.map((numero, i) => ({ numero, principal: i === 0 }));
  }

  /** Pacientes com a lista de CNS ativos (o principal primeiro). */
  private async comCns<T extends { id: string }>(pacientes: T[]): Promise<(T & { cns: CnsDoPaciente[] })[]> {
    const todos = await this.cnsAtivos(pacientes.map((p) => p.id));
    return pacientes.map((p) => ({
      ...p,
      cns: todos.filter((c) => c.pacienteId === p.id).map(({ numero, principal }) => ({ numero, principal })),
    }));
  }

  private async listaCns(pacienteId: string): Promise<{ cns: CnsDoPaciente[] }> {
    return { cns: (await this.cnsAtivos([pacienteId])).map(({ numero, principal }) => ({ numero, principal })) };
  }

  private async cnsAtivos(pacienteIds: string[]) {
    if (!pacienteIds.length) return [];
    return this.contexto.atual.tx
      .select({ id: pacienteCns.id, pacienteId: pacienteCns.pacienteId, numero: pacienteCns.cns, principal: pacienteCns.principal })
      .from(pacienteCns)
      .where(and(inArray(pacienteCns.pacienteId, pacienteIds), isNull(pacienteCns.desativadoEm)))
      .orderBy(desc(pacienteCns.principal), asc(pacienteCns.criadoEm), asc(pacienteCns.cns));
  }

  /** Subconsulta: ids dos pacientes com este CNS ativo. */
  private comCnsAtivo(numero: string) {
    return this.contexto.atual.tx
      .select({ id: pacienteCns.pacienteId })
      .from(pacienteCns)
      .where(and(eq(pacienteCns.cns, numero), isNull(pacienteCns.desativadoEm)));
  }

  private async exigirPaciente(id: string) {
    if (!(await this.existe(id))) throw new NotFoundException('Paciente não encontrado');
  }

  private async exigirCnsAtivo(pacienteId: string, numero: string) {
    await this.exigirPaciente(pacienteId);
    const alvo = (await this.cnsAtivos([pacienteId])).find((c) => c.numero === numero);
    if (!alvo) throw new NotFoundException('CNS não encontrado neste paciente');
    return alvo;
  }

  private async tirarPrincipal(pacienteId: string) {
    await this.contexto.atual.tx
      .update(pacienteCns)
      .set({ principal: false })
      .where(and(eq(pacienteCns.pacienteId, pacienteId), eq(pacienteCns.principal, true)));
  }

  private async porOrigem(origemSistema: string, origemId: string): Promise<string | null> {
    const [achado] = await this.contexto.atual.tx
      .select({ id: paciente.id })
      .from(paciente)
      .where(and(eq(paciente.origemSistema, origemSistema), eq(paciente.origemId, origemId)));
    return achado?.id ?? null;
  }
}
