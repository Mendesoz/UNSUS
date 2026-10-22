import { Body, Controller, Get, Inject, Injectable, NotFoundException, Param, Post } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { Contexto } from '../../infra/contexto.js';
import { esquemas, validar } from '../../infra/esquemas.js';
import { Perfis } from '../../infra/perfis.js';
import { profissional } from './tabelas.js';

const novoProfissional = z.strictObject({
  nome: esquemas.texto(),
  cpf: esquemas.cpf,
  cns: esquemas.cns.optional(),
  /** CRM, COREN, CRO... */
  conselho: z.string().regex(/^[A-Z]{2,10}$/, 'Sigla do conselho em maiúsculas (ex.: CRM)').optional(),
  registroConselho: esquemas.texto(20).optional(),
  ufConselho: esquemas.uf.optional(),
});

const campos = {
  id: profissional.id,
  nome: profissional.nome,
  cpf: profissional.cpf,
  cns: profissional.cns,
  conselho: profissional.conselho,
  registroConselho: profissional.registroConselho,
  ufConselho: profissional.ufConselho,
};

@Injectable()
export class ProfissionalService {
  constructor(@Inject(Contexto) private readonly contexto: Contexto) {}

  async criar(dados: z.output<typeof novoProfissional>) {
    const { tx, tenantId } = this.contexto.atual;
    const [criado] = await tx
      .insert(profissional)
      .values({
        tenantId,
        nome: dados.nome,
        cpf: dados.cpf,
        cns: dados.cns ?? null,
        conselho: dados.conselho ?? null,
        registroConselho: dados.registroConselho ?? null,
        ufConselho: dados.ufConselho ?? null,
      })
      .returning(campos);
    return criado!;
  }

  listar() {
    return this.contexto.atual.tx.select(campos).from(profissional).orderBy(asc(profissional.nome)).limit(500);
  }

  /** Profissionais pelos ids (exportação do prontuário). */
  porIds(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.contexto.atual.tx.select(campos).from(profissional).where(inArray(profissional.id, ids));
  }

  async buscar(id: string) {
    const [encontrado] = await this.contexto.atual.tx.select(campos).from(profissional).where(eq(profissional.id, id));
    if (!encontrado) throw new NotFoundException('Profissional não encontrado');
    return encontrado;
  }
}

@Controller('profissionais')
export class ProfissionalController {
  constructor(@Inject(ProfissionalService) private readonly servico: ProfissionalService) {}

  @Perfis('gestor')
  @Post()
  criar(@Body() corpo: unknown) {
    return this.servico.criar(validar(novoProfissional, corpo));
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
