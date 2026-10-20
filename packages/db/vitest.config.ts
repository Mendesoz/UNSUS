import { defaultServerConditions, defineConfig } from 'vite';

export default defineConfig({
  // Lê os outros pacotes do monorepo direto do código-fonte
  ssr: { resolve: { conditions: ['@pep/fonte', ...defaultServerConditions] } },
  resolve: { conditions: ['@pep/fonte', ...defaultServerConditions] },
});
