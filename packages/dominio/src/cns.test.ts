import { describe, expect, it } from 'vitest';
import { gerarCns, validarCns } from './cns.js';

describe('validarCns', () => {
  it('aceita CNS definitivo terminado em 000 + DV', () => {
    // PIS 10000000000: soma 15, resto 4, DV 7
    expect(validarCns('100000000000007')).toBe(true);
  });

  it('aceita CNS definitivo terminado em 001 + DV (quando o DV daria 10)', () => {
    // PIS 10000000006: soma 45, resto 1, DV 10 -> soma 47, resto 3, DV 8
    expect(validarCns('100000000060018')).toBe(true);
    expect(validarCns('100000000060008')).toBe(false);
  });

  it('aceita CNS provisório cuja soma ponderada é múltipla de 11', () => {
    // 7 x 15 = 105; + 5 x 1 = 110
    expect(validarCns('700000000000005')).toBe(true);
    expect(validarCns('700000000000004')).toBe(false);
  });

  it('recusa DV errado, primeiro dígito inválido, máscara e tamanho errado', () => {
    expect(validarCns('100000000000008')).toBe(false);
    expect(validarCns('300000000000003')).toBe(false);
    expect(validarCns('000000000000000')).toBe(false);
    expect(validarCns('100 0000 0000 0007')).toBe(false);
    expect(validarCns('10000000000007')).toBe(false);
  });
});

describe('gerarCns', () => {
  it('sempre gera CNS válidos', () => {
    for (let i = 0; i < 1000; i++) expect(validarCns(gerarCns())).toBe(true);
  });

  it('cobre o caso do DV 10 (final 001)', () => {
    // Sequência fixa que produz o PIS 10000000006
    const valores = [0.1, ...'0000000006'.split('').map((d) => Number(d) / 10 + 0.01)];
    const cns = gerarCns(() => valores.shift() ?? 0);
    expect(cns).toBe('100000000060018');
  });
});
