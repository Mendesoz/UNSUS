import { Body, Controller, Get, Inject, Injectable, NotFoundException, Param, Post } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { Contexto } from '../../infra/contexto.js';
import { esquemas, validar } from '../../infra/esquemas.js';
import { Perfis } from '../../infra/perfis.js';
import { estabelecimento } from './tabelas.js';

const novoEstabelecimento = z.strictObject({
  nome: esquemas.texto(),
  /** Clínica privada pode não ter CNES */
  cnes: esquemas.cnes.optional(),
});

const campos = { id: estabelecimento.id, nome: estabelecimento.nome, cnes: estabelecimento.cnes };

@Injectable()
export class EstabelecimentoService {
  constructor(@Inject(Contexto) private readonly contexto: Contexto) {}

  async criar(dados: z.output<typeof novoEstabelecimento>) {
    const { tx, tenantId } = this.contexto.atual;
    const [criado] = await tx
      .insert(estabelecimento)
      .values({ tenantId, nome: dados.nome, cnes: dados.cnes ?? null })
      .returning(campos);
    return criado!;
  }

  listar() {
    return this.contexto.atual.tx.select(campos).from(estabelecimento).orderBy(asc(estabelecimento.nome)).limit(500);
  }

  /** Estabelecimentos pelos ids (exportação do prontuário). */
  porIds(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.contexto.atual.tx.select(campos).from(estabelecimento).where(inArray(estabelecimento.id, ids));
  }

  async buscar(id: string) {
    const [encontrado] = await this.contexto.atual.tx.select(campos).from(estabelecimento).where(eq(estabelecimento.id, id));
    // Linha de outro tenant é invisível pela RLS: responde igual a inexistente
    if (!encontrado) throw new NotFoundException('Estabelecimento não encontrado');
    return encontrado;
  }
}

@Controller('estabelecimentos')
export class EstabelecimentoController {
  constructor(@Inject(EstabelecimentoService) private readonly servico: EstabelecimentoService) {}

  @Perfis('gestor')
  @Post()
  criar(@Body() corpo: unknown) {
    return this.servico.criar(validar(novoEstabelecimento, corpo));
  }

  @Get()
  listar() {
    return this.servico.listar();
  }

  @Get(':id')
  buscar(@Param('id') id: string) {
    return this.servico.buscar(validar(esquemas.uuid, id));
  }
}
