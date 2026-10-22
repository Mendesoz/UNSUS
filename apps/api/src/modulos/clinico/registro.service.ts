import { ConflictException, ForbiddenException, Inject, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { sha256Canonico } from '@pep/dominio/hash';
import { asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { Contexto } from '../../infra/contexto.js';
import { esquemas, hojeIso } from '../../infra/esquemas.js';
import { AuditoriaService } from '../auditoria/index.js';
import { LotacaoService } from '../nucleo/index.js';
import { TerminologiaService } from '../terminologia/index.js';
import { AtendimentoService } from './atendimento.service.js';
import { diaEmSaoPaulo } from './datas.js';
import { registroClinico, registroCodigo } from './tabelas.js';

export const novoRegistro = z.strictObject({
  /** Lotação do profissional logado com que ele registra */
  autorLotacaoId: esquemas.uuid,
  /** soap, sinais_vitais, adendo, documento_historico... */
  tipo: z.string().regex(/^[a-z_]{3,40}$/, 'Use letras minúsculas e _ (3 a 40)'),
  conteudo: z.record(z.string(), z.unknown()).refine((c) => Object.keys(c).length > 0, 'O conteúdo não pode ser vazio'),
  /** Códigos clínicos do registro (regra 7): vão para registro_codigo, não só no JSON */
  codigos: z
    .array(z.strictObject({ sistema: z.enum(['CID10', 'CIAP2', 'SIGTAP']), codigo: z.string().trim().min(1).max(20) }))
    .max(50)
    .default([]),
  /** Correção: o registro que este substitui (regra 2) */
  substituiId: esquemas.uuid.optional(),
});

const campos = {
  id: registroClinico.id,
  atendimentoId: registroClinico.atendimentoId,
  autorLotacaoId: registroClinico.autorLotacaoId,
  tipo: registroClinico.tipo,
  conteudo: registroClinico.conteudo,
  substituiId: registroClinico.substituiId,
  hashSha256: registroClinico.hashSha256,
  origemSistema: registroClinico.origemSistema,
  origemId: registroClinico.origemId,
  importadoEm: registroClinico.importadoEm,
  criadoEm: registroClinico.criadoEm,
};

/**
 * Registro clínico imutável (regra 2): não há alteração nem exclusão, só
 * registro novo. Cada registro guarda o SHA-256 do conteúdo canônico, e a
 * leitura confere esse hash.
 */
@Injectable()
export class RegistroService {
  constructor(
    @Inject(Contexto) private readonly contexto: Contexto,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(AtendimentoService) private readonly atendimentos: AtendimentoService,
    @Inject(LotacaoService) private readonly lotacoes: LotacaoService,
    @Inject(TerminologiaService) private readonly terminologias: TerminologiaService,
  ) {}

  async criar(atendimentoId: string, dados: z.output<typeof novoRegistro>) {
    const { tx, tenantId, usuario } = this.contexto.atual;
    if (!usuario.profissionalId) throw new ForbiddenException('Só profissional de saúde registra no prontuário');
    const atend = await this.atendimentos.exigir(atendimentoId);
    // O banco também recusa (gatilho), inclusive com cancelamento simultâneo
    if (atend.status === 'cancelado') throw new UnprocessableEntityException('Atendimento cancelado não recebe registro clínico');
    // Quem registra usa a própria lotação, ativa hoje
    await this.lotacoes.exigirAtiva(dados.autorLotacaoId, hojeIso(), usuario.profissionalId);

    if (dados.substituiId) await this.conferirSubstituicao(atendimentoId, dados.substituiId);

    // Códigos conferidos pela tabela vigente no dia do atendimento, não no dia de hoje
    const dia = diaEmSaoPaulo(atend.inicio);
    const codigos = new Map<string, { sistema: 'CID10' | 'CIAP2' | 'SIGTAP'; codigo: string }>();
    for (const c of dados.codigos) {
      const vigente = await this.terminologias.exigirVigente(c.sistema, c.codigo, dia);
      codigos.set(`${c.sistema}:${vigente.codigo}`, { sistema: c.sistema, codigo: vigente.codigo });
    }

    const [criado] = await tx
      .insert(registroClinico)
      .values({
        tenantId,
        atendimentoId,
        autorLotacaoId: dados.autorLotacaoId,
        tipo: dados.tipo,
        conteudo: dados.conteudo,
        substituiId: dados.substituiId ?? null,
        hashSha256: sha256Canonico(dados.conteudo),
      })
      .returning(campos);
    if (codigos.size) {
      await tx.insert(registroCodigo).values([...codigos.values()].map((c) => ({ tenantId, registroId: criado!.id, ...c })));
    }
    await this.auditoria.registrar({ acao: dados.substituiId ? 'corrigir' : 'criar', recurso: 'registro_clinico', pacienteId: atend.pacienteId });
    return { ...criado!, codigos: [...codigos.values()] };
  }

  private async conferirSubstituicao(atendimentoId: string, substituiId: string) {
    const { tx } = this.contexto.atual;
    const [original] = await tx
      .select({ atendimentoId: registroClinico.atendimentoId })
      .from(registroClinico)
      .where(eq(registroClinico.id, substituiId));
    if (!original) throw new UnprocessableEntityException('O registro a corrigir não existe');
    if (original.atendimentoId !== atendimentoId) throw new UnprocessableEntityException('O registro a corrigir é de outro atendimento');
    const [substituto] = await tx.select({ id: registroClinico.id }).from(registroClinico).where(eq(registroClinico.substituiId, substituiId));
    if (substituto) throw new ConflictException(`Este registro já foi corrigido pelo registro ${substituto.id}; corrija o mais recente`);
  }

  /**
   * Registros do atendimento com os códigos, quem corrigiu quem e a
   * conferência do hash: integro = false quer dizer que o conteúdo guardado
   * não bate mais com o hash gravado quando ele foi criado.
   */
  doAtendimento(atendimentoId: string) {
    return this.deAtendimentos([atendimentoId]);
  }

  /** O mesmo que doAtendimento, para vários atendimentos de uma vez (exportação do prontuário). */
  async deAtendimentos(atendimentoIds: string[]) {
    if (!atendimentoIds.length) return [];
    const { tx } = this.contexto.atual;
    const registros = await tx
      .select(campos)
      .from(registroClinico)
      .where(inArray(registroClinico.atendimentoId, atendimentoIds))
      .orderBy(asc(registroClinico.criadoEm), asc(registroClinico.id));
    const ids = registros.map((r) => r.id);
    const codigos = ids.length
      ? await tx
          .select({ registroId: registroCodigo.registroId, sistema: registroCodigo.sistema, codigo: registroCodigo.codigo })
          .from(registroCodigo)
          .where(inArray(registroCodigo.registroId, ids))
      : [];
    const corrigidoPor = new Map(registros.filter((r) => r.substituiId).map((r) => [r.substituiId!, r.id]));
    return registros.map((r) => ({
      ...r,
      codigos: codigos.filter((c) => c.registroId === r.id).map(({ sistema, codigo }) => ({ sistema, codigo })),
      corrigidoPor: corrigidoPor.get(r.id) ?? null,
      integro: sha256Canonico(r.conteudo) === r.hashSha256,
    }));
  }
}
