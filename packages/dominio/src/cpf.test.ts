import { describe, expect, it } from 'vitest';
import { gerarCpf, validarCpf } from './cpf.js';

describe('validarCpf', () => {
  it('aceita um CPF com dígitos verificadores corretos', () => {
    // Base 123456789: DV calculado à mão = 0 e 9
    expect(validarCpf('12345678909')).toBe(true);
  });

  it('recusa dígito verificador errado', () => {
    expect(validarCpf('12345678900')).toBe(false);
    expect(validarCpf('12345678919')).toBe(false);
  });

  it('recusa máscara, tamanho errado e letras', () => {
    expect(validarCpf('123.456.789-09')).toBe(false);
    expect(validarCpf('1234567890')).toBe(false);
    expect(validarCpf('123456789090')).toBe(false);
    expect(validarCpf('1234567890a')).toBe(false);
  });

  it('recusa sequências repetidas, que passam no cálculo', () => {
    for (let d = 0; d <= 9; d++) expect(validarCpf(String(d).repeat(11))).toBe(false);
  });
});

describe('gerarCpf', () => {
  it('sempre gera CPFs válidos', () => {
    for (let i = 0; i < 1000; i++) expect(validarCpf(gerarCpf())).toBe(true);
  });
});
