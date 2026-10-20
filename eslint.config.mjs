// Configuração única de lint para o monorepo. Os pacotes rodam "eslint ."
// e o hook do Claude Code roda o eslint da raiz no arquivo editado.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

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
    files: ['**/*.mjs', '**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
);
