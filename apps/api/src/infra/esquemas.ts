// Esquemas de validação reaproveitados pelos módulos. Mensagens em português.
import { BadRequestException } from '@nestjs/common';
import { ehUuid, validarCns, validarCpf } from '@pep/dominio';
import { z } from 'zod';

z.config(z.locales.pt());

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR',
  'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'] as const;

export const hojeIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

export const esquemas = {
  texto: (max = 200) => z.string().trim().min(1).max(max),
  uuid: z.string().refine(ehUuid, 'Identificador inválido'),
  cpf: z.string().refine(validarCpf, 'CPF inválido: use 11 dígitos sem máscara, com dígitos verificadores corretos'),
  cns: z.string().refine(validarCns, 'CNS inválido: use 15 dígitos sem máscara, com dígito verificador correto'),
  cnes: z.string().regex(/^\d{7}$/, 'CNES tem 7 dígitos'),
  cbo: z.string().regex(/^\d{6}$/, 'CBO tem 6 dígitos'),
  uf: z.enum(UFS),
  /** Data AAAA-MM-DD */
  data: z.iso.date(),
  /** Data AAAA-MM-DD, de 1900 até hoje (no fuso de São Paulo) */
  dataPassada: z.iso.date().refine((d) => d >= '1900-01-01' && d <= hojeIso(), 'Data fora do intervalo (1900 até hoje)'),
};

/** Valida a entrada; erro vira 400 com o caminho e a mensagem de cada problema, sem ecoar os valores. */
export function validar<T extends z.ZodType>(esquema: T, entrada: unknown): z.output<T> {
  const resultado = esquema.safeParse(entrada);
  if (!resultado.success) throw new BadRequestException({ message: 'Dados inválidos', problemas: problemas(resultado.error) });
  return resultado.data;
}

export function problemas(erro: z.ZodError): { campo: string; mensagem: string }[] {
  return erro.issues.map((i) => ({ campo: i.path.join('.') || '(corpo)', mensagem: i.message }));
}
