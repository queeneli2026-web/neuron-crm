import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '@neuroncrm/db';
import { config } from '../config';

export const registerHealthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', async () => {
    let db: 'ok' | 'error' = 'ok';
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'error';
    }
    return {
      status: db === 'ok' ? 'ok' : 'degraded',
      db,
      version: config.APP_VERSION,
    };
  });
};
