import { Controller, Get, Inject, Injectable, NotFoundException, Param, Query, UnprocessableEntityException } from '@nestjs/common';
import { and, asc, eq, gte, ilike, isNull, lte, or, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { Contexto } from '../../infra/contexto.js';
import { esquemas, hojeIso, validar } from '../../infra/esquemas.js';
import { terminologia } from './tabelas.js';

export type SistemaTerminologia = 'CID10' | 'CIAP2' | 'CBO' | 'SIGTAP';
const sistema = z.enum(['CID10', 'CIAP2', 'CBO', 'SIGTAP']);

export interface CodigoVigente {
  sistema: SistemaTerminologia;
  codigo: string;
  descricao: string;
  vigenteDe: string;
  vigenteAte: string | null;
}

/** CID-10 é guardado sem ponto e em maiúsculas (A00.0 vira A000). */
export function normalizarCodigo(sistema: SistemaTerminologia, codigo: string): string {
  const limpo = codigo.trim().toUpperCase();
  return sistema === 'CID10' ? limpo.replace('.', '') : limpo;
}

const campos = {
  sistema: terminologia.sistema,
  codigo: terminologia.codigo,
  descricao: terminologia.descricao,
  vigenteDe: terminologia.vigenteDe,
  vigenteAte: terminologia.vigenteAte,
};

/** vigente_ate é inclusivo: o último dia em que o código vale. */
const vigenteEm = (data: string) =>
  and(lte(terminologia.vigenteDe, data), or(isNull(terminologia.vigenteAte), gte(terminologia.vigenteAte, data)));

/**
 * Terminologias oficiais com vigência (regra 7 do CLAUDE.md). Toda
 * conferência é pela data do fato (atendimento, início da lotação), e não
 * pela data de hoje: um atendimento de setembro vale pela tabela de setembro.
 */
@Injectable()
export class TerminologiaService {
  constructor(@Inject(Contexto) private readonly contexto: Contexto) {}

  async vigente(sistema: SistemaTerminologia, codigo: string, data: string): Promise<CodigoVigente | null> {
    const [achado] = await this.contexto.atual.tx
      .select(campos)
      .from(terminologia)
      .where(and(eq(terminologia.sistema, sistema), eq(terminologia.codigo, normalizarCodigo(sistema, codigo)), vigenteEm(data)));
    return (achado as CodigoVigente | undefined) ?? null;
  }

  /** Código vigente na data, ou 422 dizendo por quê (inclusive tabela não carregada). */
  async exigirVigente(sistema: SistemaTerminologia, codigo: string, data: string): Promise<CodigoVigente> {
    const achado = await this.vigente(sistema, codigo, data);
    if (achado) return achado;
    const [algum] = await this.contexto.atual.tx
      .select({ codigo: terminologia.codigo })
      .from(terminologia)
      .where(eq(terminologia.sistema, sistema))
      .limit(1);
    if (!algum) throw new UnprocessableEntityException(`Tabela ${sistema} não carregada (make terminologia)`);
    throw new UnprocessableEntityException(`${sistema} ${codigo} não está vigente em ${data}`);
  }

  buscar(sistema: SistemaTerminologia, texto: string, data: string) {
    const termo = texto.replace(/[\\%_]/g, '\\$&');
    const condicao: SQL | undefined = or(
      ilike(terminologia.codigo, `${normalizarCodigo(sistema, termo)}%`),
      ilike(terminologia.descricao, `%${termo}%`),
    );
    return this.contexto.atual.tx
      .select(campos)
      .from(terminologia)
      .where(and(eq(terminologia.sistema, sistema), vigenteEm(data), condicao))
      .orderBy(asc(terminologia.codigo))
      .limit(50);
  }
}

@Controller('terminologias')
export class TerminologiaController {
  constructor(@Inject(TerminologiaService) private readonly servico: TerminologiaService) {}

  /** Busca por início do código ou parte da descrição, entre os vigentes na data (padrão: hoje). */
  @Get(':sistema')
  buscar(@Param('sistema') s: string, @Query('texto') texto?: string, @Query('data') data?: string) {
    return this.servico.buscar(
      validar(sistema, s),
      validar(esquemas.texto(100).min(2), texto),
      data === undefined ? hojeIso() : validar(esquemas.data, data),
    );
  }

  @Get(':sistema/:codigo')
  async codigo(@Param('sistema') s: string, @Param('codigo') codigo: string, @Query('data') data?: string) {
    const dia = data === undefined ? hojeIso() : validar(esquemas.data, data);
    const achado = await this.servico.vigente(validar(sistema, s), codigo, dia);
    if (!achado) throw new NotFoundException(`Código não vigente em ${dia}`);
    return achado;
  }
}
