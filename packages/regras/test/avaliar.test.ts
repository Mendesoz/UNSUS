import { describe, expect, it } from 'vitest';
import { avaliar, type ConfigRegra, mensagemClinica, type Regra } from '../src/avaliar.js';
import { condicaoVerdadeira, problemasDaCondicao } from '../src/condicao.js';

const base = {
  contexto: 'finalizar_atendimento',
  destino: null,
  vigenteAte: null,
  correcao: null,
} as const;

const semCpf: Regra = {
  ...base,
  id: 'r1',
  codigo: 'paciente.cpf',
  versao: 1,
  nivel: 'destino',
  severidade: 'aviso',
  vigenteDe: '2026-01-01',
  condicao: { campo: 'paciente.cpf', vazio: true },
  mensagem: 'Paciente sem CPF',
};
const assinaturaV1: Regra = {
  ...base,
  id: 'r2',
  codigo: 'registro.assinatura',
  versao: 1,
  nivel: 'lei',
  severidade: 'trava',
  vigenteDe: '2026-01-01',
  vigenteAte: '2026-10-14',
  condicao: { campo: 'registrosSemAssinatura', maior: 0 },
  mensagem: 'Há registro sem assinatura',
};
// A norma mudou no meio do mês: a partir de 15/10 a versão 2 vale
const assinaturaV2: Regra = { ...assinaturaV1, id: 'r3', versao: 2, vigenteDe: '2026-10-15', vigenteAte: null, mensagem: 'Assine os registros' };
const queixa: Regra = {
  ...base,
  id: 'r4',
  codigo: 'triagem.queixa',
  versao: 1,
  nivel: 'padrao',
  severidade: 'aviso',
  vigenteDe: '2026-01-01',
  condicao: { campo: 'queixa', vazio: true },
  mensagem: 'Falta a queixa principal',
};
const regras = [semCpf, assinaturaV1, assinaturaV2, queixa];
const fato = { paciente: { cpf: null }, registrosSemAssinatura: 2, queixa: '' };

describe('avaliar', () => {
  it('trava pela lei e avisa pelo destino', () => {
    const r = avaliar(regras, { contexto: 'finalizar_atendimento', dataFato: '2026-10-20', fato });
    expect(r.liberado).toBe(false);
    expect(r.travas.map((d) => d.codigo)).toEqual(['registro.assinatura']);
    expect(r.avisos.map((d) => d.codigo)).toEqual(['paciente.cpf', 'triagem.queixa']);
  });

  it('uma regra trocada no meio do mês vale pela data do fato', () => {
    const antes = avaliar(regras, { contexto: 'finalizar_atendimento', dataFato: '2026-10-14', fato });
    const depois = avaliar(regras, { contexto: 'finalizar_atendimento', dataFato: '2026-10-15', fato });
    expect(antes.travas[0]).toMatchObject({ versao: 1, mensagem: 'Há registro sem assinatura' });
    expect(depois.travas[0]).toMatchObject({ versao: 2, mensagem: 'Assine os registros' });
  });

  it('não avalia regra antes da vigência nem de outro contexto', () => {
    const r = avaliar(regras, { contexto: 'finalizar_atendimento', dataFato: '2025-12-31', fato });
    expect(r).toEqual({ liberado: true, travas: [], avisos: [] });
    expect(avaliar(regras, { contexto: 'enviar_tiss', dataFato: '2026-10-20', fato }).avisos).toEqual([]);
  });

  it('o gestor desliga regra de nível padrao, mas não a lei nem o destino', () => {
    const configuracoes: ConfigRegra[] = ['triagem.queixa', 'paciente.cpf', 'registro.assinatura'].map((regraCodigo) => ({
      regraCodigo,
      ligada: false,
      vigenteDe: '2026-10-01',
    }));
    const r = avaliar(regras, { contexto: 'finalizar_atendimento', dataFato: '2026-10-20', fato, configuracoes });
    expect(r.travas.map((d) => d.codigo)).toEqual(['registro.assinatura']);
    expect(r.avisos.map((d) => d.codigo)).toEqual(['paciente.cpf']);
  });

  it('a configuração vale a partir da data dela, e a última da mesma data ganha', () => {
    const configuracoes: ConfigRegra[] = [
      { regraCodigo: 'triagem.queixa', ligada: false, vigenteDe: '2026-10-10' },
      { regraCodigo: 'triagem.queixa', ligada: true, vigenteDe: '2026-10-10' },
      { regraCodigo: 'triagem.queixa', ligada: false, vigenteDe: '2026-11-01' },
    ];
    const em = (dataFato: string) =>
      avaliar([queixa], { contexto: 'finalizar_atendimento', dataFato, fato, configuracoes }).avisos.length;
    expect(em('2026-10-09')).toBe(1);
    expect(em('2026-10-20')).toBe(1);
    expect(em('2026-11-01')).toBe(0);
  });

  it('regra opcional só vale se o gestor ligar', () => {
    const opcional: Regra = { ...queixa, codigo: 'contato.telefone', nivel: 'opcional', condicao: { campo: 'telefone', vazio: true } };
    const sem = avaliar([opcional], { contexto: 'finalizar_atendimento', dataFato: '2026-10-20', fato });
    const com = avaliar([opcional], {
      contexto: 'finalizar_atendimento',
      dataFato: '2026-10-20',
      fato,
      configuracoes: [{ regraCodigo: 'contato.telefone', ligada: true, vigenteDe: '2026-01-01' }],
    });
    expect(sem.avisos).toEqual([]);
    expect(com.avisos.map((d) => d.codigo)).toEqual(['contato.telefone']);
  });

  it('regra de um destino só vale quando o fato vai para ele', () => {
    const doSus: Regra = { ...semCpf, codigo: 'sus.cpf', destino: 'LEDI' };
    const entrada = { contexto: 'finalizar_atendimento' as const, dataFato: '2026-10-20', fato };
    expect(avaliar([doSus], entrada).avisos).toEqual([]);
    expect(avaliar([doSus], { ...entrada, destinos: ['LEDI'] }).avisos).toHaveLength(1);
  });
});

describe('condição', () => {
  const f = { a: { b: 3 }, nome: 'Maria', lista: [], sus: 'sus' };

  it('operadores e combinações', () => {
    expect(condicaoVerdadeira({ campo: 'a.b', maior: 2 }, f)).toBe(true);
    expect(condicaoVerdadeira({ campo: 'a.b', menor: 2 }, f)).toBe(false);
    expect(condicaoVerdadeira({ campo: 'lista', vazio: true }, f)).toBe(true);
    expect(condicaoVerdadeira({ campo: 'nome', vazio: false }, f)).toBe(true);
    expect(condicaoVerdadeira({ campo: 'sus', em: ['sus', 'convenio'] }, f)).toBe(true);
    expect(condicaoVerdadeira({ todas: [{ campo: 'sus', igual: 'sus' }, { nao: { campo: 'nome', vazio: true } }] }, f)).toBe(true);
    expect(condicaoVerdadeira({ alguma: [{ campo: 'sus', igual: 'convenio' }, { campo: 'a.b', igual: 4 }] }, f)).toBe(false);
  });

  it('campo ausente conta como vazio e não é diferente de nada', () => {
    expect(condicaoVerdadeira({ campo: 'nao.existe', vazio: true }, f)).toBe(true);
    expect(condicaoVerdadeira({ campo: 'nao.existe', diferente: 'x' }, f)).toBe(false);
    expect(condicaoVerdadeira({ campo: 'nome.dentro', igual: 'x' }, f)).toBe(false);
  });

  it('recusa condição mal formada', () => {
    expect(problemasDaCondicao({ campo: 'a', vazio: true })).toEqual([]);
    expect(problemasDaCondicao({ campo: 'a', vazio: true, igual: 1 })).not.toEqual([]);
    expect(problemasDaCondicao({ campo: 'a', parecido: 1 })).not.toEqual([]);
    expect(problemasDaCondicao({ todas: [] })).not.toEqual([]);
    expect(problemasDaCondicao({ todas: [{ campo: 'a; drop', vazio: true }] })).not.toEqual([]);
    expect(problemasDaCondicao({ campo: 'a', em: [] })).not.toEqual([]);
    expect(problemasDaCondicao('texto')).not.toEqual([]);
  });
});

describe('mensagem clínica (princípio 2)', () => {
  it('recusa dinheiro e código de indicador', () => {
    expect(mensagemClinica('Falta o teste rápido do 3º trimestre')).toBe(true);
    expect(mensagemClinica('Isso vale R$ 12,00')).toBe(false);
    expect(mensagemClinica('Não conta no C3')).toBe(false);
    expect(mensagemClinica('Peça a C12 do laudo')).toBe(true);
  });
});
