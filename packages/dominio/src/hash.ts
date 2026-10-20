import { createHash } from 'node:crypto';
import { jsonCanonico } from './json-canonico.js';

/** SHA-256 (hex, 64 caracteres) do JSON canônico do valor. */
export function sha256Canonico(valor: unknown): string {
  return createHash('sha256').update(jsonCanonico(valor), 'utf8').digest('hex');
}
