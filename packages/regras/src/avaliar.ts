// Avaliação pura das regras de um contexto, pela data do fato (D10). Não
// toca no banco: quem chama traz as regras, a configuração do tenant e o
// fato, e grava o resultado.
import { type Condicao, condicaoVerdadeira } from './condicao.js';

export type Contexto = 'finalizar_atendimento' | 'emitir_documento' | 'enviar_tiss';
export const CONTEXTOS: readonly Contexto[] = ['finalizar_atendimento', 'emitir_documento', 'enviar_tiss'];

/** D4 com a divisão da D26: lei trava; destino avisa ao finalizar; padrao e opcional o gestor configura. */
export type Nivel = 'lei' | 'destino' | 'padrao' | 'opcional';
export type Severidade = 'trava' | 'aviso';

export interface Regra {
  id: string;
  codigo: string;
  versao: number;
  contexto: Contexto;
  nivel: Nivel;
  severidade: Severidade;
  destino: string | null;
  vigenteDe: string;
  /** Inclusivo: o último dia em que a versão vale */
  vigenteAte: string | null;
  condicao: Condicao;
  mensagem: string;
  correcao: string | null;
}

/** Uma linha do histórico de configuração do gestor. */
export interface ConfigRegra {
  regraCodigo: string;
  ligada: boolean;
  vigenteDe: string;
}

export interface Disparo {
  regraId: string;
  codigo: string;
  versao: number;
  severidade: Severidade;
  mensagem: string;
  correcao: string | null;
}

export interface Resultado {
  /** false se alguma trava disparou */
  liberado: boolean;
  travas: Disparo[];
  avisos: Disparo[];
}

const vale = (r: Regra, data: string) => r.vigenteDe <= data && (r.vigenteAte === null || r.vigenteAte >= data);

/** Lei e destino sempre valem; padrao vale até o gestor desligar; opcional só se o gestor ligar. */
export function regraLigada(r: Regra, configuracoes: ConfigRegra[], data: string): boolean {
  if (r.nivel === 'lei' || r.nivel === 'destino') return true;
  const ultima = configuracoes
    .filter((c) => c.regraCodigo === r.codigo && c.vigenteDe <= data)
    .reduce<ConfigRegra | undefined>((a, c) => (!a || c.vigenteDe >= a.vigenteDe ? c : a), undefined);
  return ultima ? ultima.ligada : r.nivel === 'padrao';
}

/**
 * Regras do contexto vigentes na data do fato, ligadas para o tenant e do
 * destino do fato (ou de todos), avaliadas contra o fato. As configurações
 * vêm na ordem em que foram gravadas: na mesma data, vale a última.
 */
export function avaliar(
  regras: Regra[],
  entrada: { contexto: Contexto; dataFato: string; fato: unknown; destinos?: string[]; configuracoes?: ConfigRegra[] },
): Resultado {
  const { contexto, dataFato, fato, destinos = [], configuracoes = [] } = entrada;
  const disparos = regras
    .filter((r) => r.contexto === contexto && vale(r, dataFato))
    .filter((r) => r.destino === null || destinos.includes(r.destino))
    .filter((r) => regraLigada(r, configuracoes, dataFato))
    .filter((r) => condicaoVerdadeira(r.condicao, fato))
    .sort((a, b) => a.codigo.localeCompare(b.codigo))
    .map(
      (r): Disparo => ({
        regraId: r.id,
        codigo: r.codigo,
        versao: r.versao,
        severidade: r.severidade,
        mensagem: r.mensagem,
        correcao: r.correcao,
      }),
    );
  const travas = disparos.filter((d) => d.severidade === 'trava');
  return { liberado: travas.length === 0, travas, avisos: disparos.filter((d) => d.severidade === 'aviso') };
}

/** Princípio 2: a mensagem fala a língua clínica, sem dinheiro e sem código de indicador. */
export function mensagemClinica(texto: string): boolean {
  return !/R\$/.test(texto) && !/\bC[1-7]\b/.test(texto);
}
