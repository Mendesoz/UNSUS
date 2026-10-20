import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Login pelo navegador simulado faz várias idas ao Keycloak
  test: { testTimeout: 30_000, hookTimeout: 30_000 },
});
