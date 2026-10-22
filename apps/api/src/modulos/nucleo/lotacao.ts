import { Body, Controller, Get, Inject, Injectable, Post, Query } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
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
