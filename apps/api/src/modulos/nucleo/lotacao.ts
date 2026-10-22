import { Body, Controller, Get, Inject, Injectable, Post, Query, UnprocessableEntityException } from '@nestjs/common';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { z } from 'zod';
import { Contexto } from '../../infra/contexto.js';
import { esquemas, validar } from '../../infra/esquemas.js';
import { Perfis } from '../../infra/perfis.js';
import { TerminologiaService } from '../terminologia/index.js';
import { lotacao } from './tabelas.js';

// Lotação = profissional + estabelecimento + CBO (e equipe, na Atenção Básica).
// Todo ato clínico aponta para uma lotação.
const novaLotacao = z
  .strictObject({
    profissionalId: esquemas.uuid,
    estabelecimentoId: esquemas.uuid,
    // Formato aqui; a existência na tabela CBO vigente no início é conferida no serviço
    cbo: esquemas.cbo,
    inicio: esquemas.data,
    fim: esquemas.data.optional(),
  })
  .refine((l) => !l.fim || l.fim >= l.inicio, { message: 'O fim não pode ser antes do início', path: ['fim'] });

const campos = {
  id: lotacao.id,
  profissionalId: lotacao.profissionalId,
  estabelecimentoId: lotacao.estabelecimentoId,
  equipeId: lotacao.equipeId,
  cbo: lotacao.cbo,
  inicio: lotacao.inicio,
  fim: lotacao.fim,
};

@Injectable()
export class LotacaoService {
  constructor(
    @Inject(Contexto) private readonly contexto: Contexto,
    @Inject(TerminologiaService) private readonly terminologias: TerminologiaService,
  ) {}

  async criar(dados: z.output<typeof novaLotacao>) {
    const { tx, tenantId } = this.contexto.atual;
    // O CBO precisa existir na tabela oficial vigente no início da lotação
    await this.terminologias.exigirVigente('CBO', dados.cbo, dados.inicio);
    // Profissional ou estabelecimento de outro tenant não fecham a FK composta: 422
    const [criada] = await tx
      .insert(lotacao)
      .values({ tenantId, ...dados, fim: dados.fim ?? null })
      .returning(campos);
    return criada!;
  }

  /**
   * Lotação ativa no dia (início <= dia <= fim). Se profissionalId vier, a
   * lotação também precisa ser dele. 422 se não estiver.
   */
  async exigirAtiva(id: string, dia: string, profissionalId?: string) {
    const [achada] = await this.contexto.atual.tx.select(campos).from(lotacao).where(eq(lotacao.id, id));
    if (!achada) throw new UnprocessableEntityException('Lotação não encontrada');
    if (profissionalId && achada.profissionalId !== profissionalId) {
      throw new UnprocessableEntityException('A lotação não é do profissional logado');
    }
    const [ativa] = await this.contexto.atual.tx
      .select({ id: lotacao.id })
      .from(lotacao)
      .where(and(eq(lotacao.id, id), lte(lotacao.inicio, dia), or(isNull(lotacao.fim), gte(lotacao.fim, dia))));
    if (!ativa) throw new UnprocessableEntityException(`A lotação não estava ativa em ${dia}`);
    return achada;
  }

  /** Lotações pelos ids (exportação do prontuário). */
  porIds(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.contexto.atual.tx.select(campos).from(lotacao).where(inArray(lotacao.id, ids));
  }

  listar(profissionalId?: string) {
    const consulta = this.contexto.atual.tx.select(campos).from(lotacao);
    return (profissionalId ? consulta.where(eq(lotacao.profissionalId, profissionalId)) : consulta)
      .orderBy(asc(lotacao.inicio))
      .limit(500);
  }
}

@Controller('lotacoes')
export class LotacaoController {
  constructor(@Inject(LotacaoService) private readonly servico: LotacaoService) {}

  @Perfis('gestor')
  @Post()
  criar(@Body() corpo: unknown) {
    return this.servico.criar(validar(novaLotacao, corpo));
  }

  @Get()
  listar(@Query('profissionalId') profissionalId?: string) {
    return this.servico.listar(profissionalId === undefined ? undefined : validar(esquemas.uuid, profissionalId));
  }
}
