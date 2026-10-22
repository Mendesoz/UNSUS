import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, ilike, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { Contexto } from '../../infra/contexto.js';
import { erroPostgres } from '../../infra/erros.js';
import { esquemas, problemas } from '../../infra/esquemas.js';
import { AuditoriaService } from '../auditoria/index.js';
import { paciente } from './tabelas.js';

export const dadosPaciente = z.strictObject({
  nome: esquemas.texto(),
  nomeSocial: esquemas.texto().optional(),
  dataNascimento: esquemas.dataPassada,
  /** M, F ou I (indeterminado) */
  sexo: z.enum(['M', 'F', 'I']),
  cpf: esquemas.cpf.optional(),
  cns: esquemas.cns.optional(),
  nomeMae: esquemas.texto().optional(),
});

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
  cns: paciente.cns,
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
  cns: d.cns ?? null,
  nomeMae: d.nomeMae ?? null,
});

/**
 * Cadastro de pacientes (índice mestre do cidadão). Toda leitura e escrita
 * grava em log_acesso pela auditoria.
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
    await this.auditoria.registrar({ acao: 'criar', recurso: 'paciente', pacienteId: criado!.id });
    return criado!;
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
    return encontrado;
  }

  async buscar(filtro: z.output<typeof buscaPaciente>) {
    const condicoes: SQL[] = [];
    if (filtro.cpf) condicoes.push(eq(paciente.cpf, filtro.cpf));
    if (filtro.cns) condicoes.push(eq(paciente.cns, filtro.cns));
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
    return encontrados;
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
        const id = await tx.transaction(async (sp) => {
          const [criado] = await sp
            .insert(paciente)
            .values({ tenantId, ...colunas(dados), origemSistema, origemId, importadoEm: new Date().toISOString() })
            .returning({ id: paciente.id });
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
        const [outro] = await tx
          .select({ id: paciente.id })
          .from(paciente)
          .where(porCpf ? eq(paciente.cpf, dados.cpf!) : eq(paciente.cns, dados.cns!));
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

  private async porOrigem(origemSistema: string, origemId: string): Promise<string | null> {
    const [achado] = await this.contexto.atual.tx
      .select({ id: paciente.id })
      .from(paciente)
      .where(and(eq(paciente.origemSistema, origemSistema), eq(paciente.origemId, origemId)));
    return achado?.id ?? null;
  }
}
