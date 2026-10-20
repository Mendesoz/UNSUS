import { describe, expect, it } from 'vitest';
import { sha256Canonico } from './hash.js';
import { jsonCanonico } from './json-canonico.js';

describe('jsonCanonico (RFC 8785)', () => {
  it('reproduz o exemplo da seção 3.2.2 da RFC', () => {
    // Texto JSON exatamente como na RFC (as barras estão dobradas por ser string JS)
    const entrada = `{
      "numbers": [333333333.33333329, 1E30, 4.50, 2e-3, 0.000000000000000000000000001],
      "string": "\\u20ac$\\u000F\\u000aA'\\u0042\\u0022\\u005c\\\\\\"\\/",
      "literals": [null, true, false]
    }`;
    const esperado =
      '{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],' +
      '"string":"€$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}';
    expect(jsonCanonico(JSON.parse(entrada))).toBe(esperado);
  });

  it('ordena chaves por unidade UTF-16 (exemplo da seção 3.2.3)', () => {
    const entrada = { '€': 1, '\r': 2, 'דּ': 3, '1': 4, '😀': 5, '\u0080': 6, 'ö': 7 };
    // Compara o texto: reler com JSON.parse desfaria a ordem, porque objetos JS
    // sempre listam primeiro as chaves que parecem inteiros ("1")
    expect(jsonCanonico(entrada)).toBe(
      '{"\\r":2,"1":4,"\u0080":6,"\u00f6":7,"\u20ac":1,"\ud83d\ude00":5,"\ufb33":3}',
    );
  });

  it('serializa números como o ECMAScript (apêndice B da RFC)', () => {
    const casos: [number, string][] = [
      [0, '0'], [-0, '0'], [1e21, '1e+21'], [1e-7, '1e-7'], [9007199254740992, '9007199254740992'],
      [1.7976931348623157e308, '1.7976931348623157e+308'], [5e-324, '5e-324'], [-1.5, '-1.5'],
    ];
    for (const [numero, texto] of casos) expect(jsonCanonico(numero)).toBe(texto);
  });

  it('ordena objetos aninhados e preserva a ordem das listas', () => {
    expect(jsonCanonico({ b: [3, { y: 1, x: 2 }], a: null })).toBe('{"a":null,"b":[3,{"x":2,"y":1}]}');
  });

  it('omite propriedades undefined, como o JSON.stringify', () => {
    expect(jsonCanonico({ a: 1, b: undefined })).toBe('{"a":1}');
  });

  it('recusa o que não tem forma canônica', () => {
    expect(() => jsonCanonico(Number.NaN)).toThrow(TypeError);
    expect(() => jsonCanonico(Infinity)).toThrow(TypeError);
    expect(() => jsonCanonico('\ud800')).toThrow(TypeError);
    expect(() => jsonCanonico([undefined])).toThrow(TypeError);
    expect(() => jsonCanonico(new Date(0))).toThrow(TypeError);
    expect(() => jsonCanonico(10n)).toThrow(TypeError);
  });
});

describe('sha256Canonico', () => {
  it('não depende da ordem das chaves', () => {
    const a = sha256Canonico({ s: 'dor de cabeça', o: { pa: '120x80', fc: 72 } });
    const b = sha256Canonico({ o: { fc: 72, pa: '120x80' }, s: 'dor de cabeça' });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('é o SHA-256 dos bytes UTF-8 do JSON canônico', () => {
    // SHA-256 de '{}', valor conhecido
    expect(sha256Canonico({})).toBe('44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a');
  });

  it('muda quando o conteúdo muda', () => {
    expect(sha256Canonico({ s: 'a' })).not.toBe(sha256Canonico({ s: 'b' }));
  });
});
