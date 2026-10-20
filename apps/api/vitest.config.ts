import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Lê os outros pacotes do monorepo direto do código-fonte
  ssr: { resolve: { conditions: ['@pep/fonte', ...defaultServerConditions] } },
  resolve: { conditions: ['@pep/fonte', ...defaultServerConditions] },
  test: { testTimeout: 30_000, hookTimeout: 30_000 },
});
