// Tipos de coluna que o drizzle-kit pull não reconhece sozinho.
import { customType } from 'drizzle-orm/pg-core';

export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});
