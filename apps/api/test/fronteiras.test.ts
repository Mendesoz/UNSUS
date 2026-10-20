// Fronteiras entre módulos (regra 4 do CLAUDE.md): a regra de lint pega
// importação por dentro de outro módulo, e cada tabela tem um só dono.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { getTableName, isTable } from 'drizzle-orm';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import fronteiras from '../eslint/fronteiras.mjs';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const src = path.resolve(import.meta.dirname, '../src');
const em = (relativo: string) => path.join(src, relativo);
const tester = new RuleTester({ languageOptions: { parser: tseslint.parser, sourceType: 'module' } });

tester.run('fronteiras-de-modulo', fronteiras.rules['fronteiras-de-modulo'], {
  valid: [
    { filename: em('modulos/clinico/servico.ts'), code: "import { UsuarioService } from '../nucleo/index.js';" },
    { filename: em('modulos/clinico/servico.ts'), code: "import { algo } from './interno.js';" },
    { filename: em('modulos/clinico/tabelas.ts'), code: "import { tabelas } from '@pep/db';" },
    { filename: em('modulos/clinico/servico.ts'), code: "import { comTenant, type TransacaoTenant } from '@pep/db';" },
    { filename: em('infra/transacao.ts'), code: "import { UsuarioService } from '../modulos/nucleo/index.js';" },
    { filename: em('app.module.ts'), code: "import { NucleoModule } from './modulos/nucleo/index.js';" },
  ],
  invalid: [
    {
      filename: em('modulos/clinico/servico.ts'),
      code: "import { usuario } from '../nucleo/tabelas.js';",
      errors: [{ messageId: 'porDentro' }],
    },
    {
      filename: em('modulos/clinico/servico.ts'),
      code: "import { UsuarioService } from '../nucleo/usuario.service.js';",
      errors: [{ messageId: 'porDentro' }],
    },
    {
      filename: em('infra/transacao.ts'),
      code: "import { UsuarioService } from '../modulos/nucleo/usuario.service.js';",
      errors: [{ messageId: 'porDentro' }],
    },
    {
      filename: em('modulos/clinico/servico.ts'),
      code: "export * from '../nucleo/tabelas.js';",
      errors: [{ messageId: 'porDentro' }],
    },
    {
      filename: em('modulos/clinico/servico.ts'),
      code: "const m = await import('../nucleo/tabelas.js');",
      errors: [{ messageId: 'porDentro' }],
    },
    {
      filename: em('modulos/clinico/servico.ts'),
      code: "import { tabelas } from '@pep/db';",
      errors: [{ messageId: 'tabelas' }],
    },
    {
      filename: em('modulos/clinico/servico.ts'),
      code: "import * as db from '@pep/db';",
      errors: [{ messageId: 'tabelas' }],
    },
  ],
});

describe('dono de cada tabela', () => {
  it('nenhuma tabela é declarada por dois módulos', async () => {
    const donos = new Map<string, string>();
    for (const modulo of readdirSync(em('modulos'))) {
      const exportadas = (await import(em(`modulos/${modulo}/tabelas.ts`))) as Record<string, unknown>;
      for (const valor of Object.values(exportadas)) {
        expect(isTable(valor), `modulos/${modulo}/tabelas.ts só exporta tabelas`).toBe(true);
        const nome = getTableName(valor as Parameters<typeof getTableName>[0]);
        expect(donos.get(nome), `tabela ${nome} declarada em ${donos.get(nome)} e em ${modulo}`).toBeUndefined();
        donos.set(nome, modulo);
      }
    }
    expect(donos.get('usuario')).toBe('nucleo');
  });
});
