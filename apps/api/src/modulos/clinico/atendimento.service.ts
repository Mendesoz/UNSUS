import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Contexto } from '../../infra/contexto.js';
import { esquemas } from '../../infra/esquemas.js';
import { AuditoriaService } from '../auditoria/index.js';
import { PacienteService } from '../cidadao/index.js';
import { LotacaoService, TenantService } from '../nucleo/index.js';
import { diaEmSaoPaulo } from './datas.js';
import { atendimento } from './tabelas.js';

// Tolerância para relógio de computador adiantado
const FUTURO_TOLERADO_MS = 5 * 60 * 1000;

export const novoAtendimento = z
  .strictObject({
    pacienteId: esquemas.uuid,
    /** Lotação de quem atende (profissional + estabelecimento + CBO) */
    lotacaoId: esquemas.uuid,
    /** consulta, retorno, escuta_inicial, procedimento... */
    tipo: z.string().regex(/^[a-z_]{3,40}$/, 'Use letras minúsculas e _ (3 a 40)'),
    fontePagamento: z.enum(['sus', 'convenio', 'particular']),
    /** Quando o atendimento aconteceu (ISO 8601 com fuso) */
    inicio: z.iso.datetime({ offset: true }),
    fim: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((a) => !a.fim || Date.parse(a.fim) >= Date.parse(a.inicio), { message: 'O fim não pode ser antes do início', path: ['fim'] });

export const finalizacao = z.strictObject({
  /** Quando o atendimento terminou (ISO 8601 com fuso); sem ele, agora */
  fim: z.iso.datetime({ offset: true }).optional(),
});

export const cancelamento = z.strictObject({
  /** Por que o atendimento foi iniciado por engano (D8) */
  motivo: esquemas.texto(500),
});

export const camposAtendimento = {
  id: atendimento.id,
  pacienteId: atendimento.pacienteId,
  lotacaoId: atendimento.lotacaoId,
  tipo: atendimento.tipo,
  fontePagamento: atendimento.fontePagamento,
  status: atendimento.status,
  inicio: atendimento.inicio,
  fim: atendimento.fim,
  registradoEm: atendimento.registradoEm,
  registroTardio: atendimento.registroTardio,
  canceladoEm: atendimento.canceladoEm,
  motivoCancelamento: atendimento.motivoCancelamento,
};

@Injectable()
export class AtendimentoService {
  constructor(
    @Inject(Contexto) private readonly contexto: Contexto,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(TenantService) private readonly tenants: TenantService,
    @Inject(LotacaoService) private readonly lotacoes: LotacaoService,
    @Inject(PacienteService) private readonly pacientes: PacienteService,
  ) {}

  /**
   * Lança um atendimento. O início pode estar no passado até o prazo de
   * registro tardio do tenant (regra 8), nunca no futuro, e a lotação
   * precisa estar ativa no dia em que ele aconteceu.
   */
  async criar(dados: z.output<typeof novoAtendimento>) {
    if (Date.parse(dados.inicio) > Date.now() + FUTURO_TOLERADO_MS) {
      throw new BadRequestException('O início do atendimento não pode estar no futuro');
    }
    const prazo = await this.tenants.conferirPrazoRegistroTardio(dados.inicio);
    if (!prazo.dentro) {
      throw new UnprocessableEntityException(`Atendimento além do prazo de registro tardio (${prazo.dias} dias)`);
    }
    await this.lotacoes.exigirAtiva(dados.lotacaoId, diaEmSaoPaulo(dados.inicio));
    if (!(await this.pacientes.existe(dados.pacienteId))) throw new UnprocessableEntityException('Paciente não encontrado');

    const { tx, tenantId } = this.contexto.atual;
    const [criado] = await tx
      .insert(atendimento)
      .values({ tenantId, ...dados, fim: dados.fim ?? null, status: dados.fim ? 'finalizado' : 'em_andamento' })
      .returning(camposAtendimento);
    await this.auditoria.registrar({ acao: 'criar', recurso: 'atendimento', pacienteId: dados.pacienteId });
    return criado!;
  }

  /**
   * Finaliza o atendimento em andamento. O fim pode ser informado (registro
   * tardio), mas não antes do início nem no futuro.
   */
  async finalizar(id: string, dados: z.output<typeof finalizacao>) {
    const atual = await this.exigir(id);
    if (dados.fim) {
      if (Date.parse(dados.fim) < Date.parse(atual.inicio)) throw new BadRequestException('O fim não pode ser antes do início');
      if (Date.parse(dados.fim) > Date.now() + FUTURO_TOLERADO_MS) throw new BadRequestException('O fim não pode estar no futuro');
    }
    const [finalizado] = await this.contexto.atual.tx
      .update(atendimento)
      .set({ status: 'finalizado', fim: dados.fim ?? sql`now()` })
      .where(and(eq(atendimento.id, id), eq(atendimento.status, 'em_andamento')))
      .returning(camposAtendimento);
    if (!finalizado) {
      if (atual.status === 'cancelado') throw new UnprocessableEntityException('Atendimento cancelado não pode ser finalizado');
      throw new ConflictException('Atendimento já finalizado');
    }
    await this.auditoria.registrar({ acao: 'alterar', recurso: 'atendimento', pacienteId: finalizado.pacienteId });
    return finalizado;
  }

  /**
   * Cancela atendimento iniciado por engano (D8): só sem registro clínico, com
   * motivo, e não conta como produção. O banco recusa o cancelamento se houver
   * registro, inclusive um gravado ao mesmo tempo.
   */
  async cancelar(id: string, dados: z.output<typeof cancelamento>) {
    const atual = await this.exigir(id);
    const [cancelado] = await this.contexto.atual.tx
      .update(atendimento)
      .set({ status: 'cancelado', canceladoEm: sql`now()`, motivoCancelamento: dados.motivo })
      .where(and(eq(atendimento.id, id), ne(atendimento.status, 'cancelado')))
      .returning(camposAtendimento);
    if (!cancelado) throw new ConflictException('Atendimento já cancelado');
    await this.auditoria.registrar({ acao: 'cancelar', recurso: 'atendimento', pacienteId: atual.pacienteId, motivo: dados.motivo });
    return cancelado;
  }

  /** Atendimento do tenant, sem registrar acesso (quem chama registra). 404 se não existir. */
  async exigir(id: string) {
    const [achado] = await this.contexto.atual.tx.select(camposAtendimento).from(atendimento).where(eq(atendimento.id, id));
    if (!achado) throw new NotFoundException('Atendimento não encontrado');
    return achado;
  }

  /** Todos os atendimentos do paciente, do mais antigo ao mais recente, sem registrar acesso (quem chama registra). */
  todosDoPaciente(pacienteId: string) {
    return this.contexto.atual.tx
      .select(camposAtendimento)
      .from(atendimento)
      .where(eq(atendimento.pacienteId, pacienteId))
      .orderBy(asc(atendimento.inicio), asc(atendimento.id));
  }

  /** Atendimentos do paciente, do mais recente para o mais antigo. */
  async doPaciente(pacienteId: string) {
    if (!(await this.pacientes.existe(pacienteId))) throw new NotFoundException('Paciente não encontrado');
    const lista = await this.contexto.atual.tx
      .select(camposAtendimento)
      .from(atendimento)
      .where(eq(atendimento.pacienteId, pacienteId))
      .orderBy(desc(atendimento.inicio))
      .limit(500);
    await this.auditoria.registrar({ acao: 'ler', recurso: 'prontuario', pacienteId });
    return lista;
  }
}
