// Configuração única de lint para o monorepo. Os pacotes rodam "eslint ."
// e o hook do Claude Code roda o eslint da raiz no arquivo editado.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import fronteiras from './apps/api/eslint/fronteiras.mjs';

export default tseslint.config(
  { ignores: ['**/gerado/**', '**/dist/**', '**/coverage/**', '**/.turbo/**', '**/.next/**'] },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          // Arquivos de configuração ficam fora do tsconfig dos pacotes
          allowDefaultProject: ['packages/*/*.config.ts', 'apps/*/*.config.ts', 'keycloak/*.config.ts'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // Regra 4 do CLAUDE.md: um módulo não lê tabela de outro
    files: ['apps/api/src/**/*.ts'],
    plugins: { pep: fronteiras },
    rules: { 'pep/fronteiras-de-modulo': 'error' },
  },
  {
    files: ['**/*.mjs', '**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
);
