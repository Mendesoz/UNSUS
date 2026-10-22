// Leitura dos arquivos oficiais (arquivos sintéticos no mesmo formato).
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lerCbo, lerCiap2, lerCid10, lerSigtap } from '../src/formatos.js';

const arquivo = (...partes: string[]) => path.join(import.meta.dirname, 'arquivos', ...partes);

describe('CID-10 (DATASUS, Latin-1)', () => {
  it('lê categorias e subcategorias na mesma carga, com acentos e código sem ponto', () => {
    const { itens } = lerCid10([arquivo('cid10', 'CID-10-CATEGORIAS.CSV'), arquivo('cid10', 'CID-10-SUBCATEGORIAS.CSV')]);
    expect(itens.map((i) => i.codigo)).toEqual(['A00', 'J00', 'I10', 'A000', 'A001']);
    expect(itens[0]).toEqual({ codigo: 'A00', descricao: 'Cólera' });
    expect(itens[2]?.descricao).toBe('Hipertensão essencial (primária)');
  });

  it('respeita aspas: o ";" dentro da descrição não quebra a coluna', () => {
    const { itens } = lerCid10([arquivo('cid10', 'CID-10-SUBCATEGORIAS.CSV')]);
    expect(itens[1]?.descricao).toBe('Cólera devida a Vibrio cholerae 01; biótipo El Tor');
  });

  it('arquivo sem as colunas esperadas dá erro claro', () => {
    expect(() => lerCid10([arquivo('cbo', 'CBO2002 - Ocupacao.csv')])).toThrow('faltam as colunas CAT, DESCRICAO');
  });
});

describe('CBO (MTE)', () => {
  it('lê código e título', () => {
    expect(lerCbo([arquivo('cbo', 'CBO2002 - Ocupacao.csv')]).itens).toEqual([
      { codigo: '225125', descricao: 'Médico clínico' },
      { codigo: '223505', descricao: 'Enfermeiro' },
      { codigo: '225170', descricao: 'Médico generalista' },
    ]);
  });
});

describe('CIAP-2 (CSV com BOM UTF-8)', () => {
  it('lê o arquivo UTF-8 com BOM, inclusive códigos de procedimento (-30)', () => {
    const { itens } = lerCiap2([arquivo('ciap2', 'ciap2.csv')]);
    expect(itens.map((i) => i.codigo)).toEqual(['A01', 'K86', '-30']);
    expect(itens[0]?.descricao).toBe('Dor generalizada/múltipla');
  });
});

describe('SIGTAP (largura fixa + layout)', () => {
  it('lê pelas posições do layout e tira a vigência da competência', () => {
    const versao = lerSigtap([arquivo('sigtap-202609')]);
    expect(versao.vigenteDe).toBe('2026-09-01');
    expect(versao.itens).toEqual([
      { codigo: '0301010064', descricao: 'CONSULTA MEDICA EM ATENÇÃO PRIMÁRIA' },
      { codigo: '0301010072', descricao: 'CONSULTA MEDICA EM ATENÇÃO ESPECIALIZADA' },
    ]);
  });

  it('recusa arquivo que mistura competências', () => {
    expect(() => lerSigtap([arquivo('sigtap-misturado')])).toThrow('mistura competências');
  });

  it('recusa pasta sem os arquivos', () => {
    expect(() => lerSigtap([arquivo('cbo')])).toThrow('não achei');
  });
});
