/// <reference types="node" />
// Usado só para introspecção (drizzle-kit pull). As migrações são SQL em
// db/migrations: nunca rode drizzle-kit generate, migrate nem push.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  out: './.drizzle-pull',
  schemaFilter: ['public'],
  dbCredentials: {
    host: process.env.PGHOST ?? 'localhost',
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    user: process.env.POSTGRES_USER ?? 'pep_owner',
    password: process.env.POSTGRES_PASSWORD ?? '',
    database: process.env.PGDATABASE ?? process.env.POSTGRES_DB ?? 'pep',
    ssl: false,
  },
});
