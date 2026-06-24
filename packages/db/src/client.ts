/**
 * Singleton Prisma client.
 *
 * The base client is exported from this file. Wrap it with `withTenant()` to
 * get a workspace-scoped client that auto-filters by workspaceId.
 */
import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var __neuroncrmPrisma: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  globalThis.__neuroncrmPrisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === 'production'
        ? ['warn', 'error']
        : ['warn', 'error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__neuroncrmPrisma = prisma;
}
