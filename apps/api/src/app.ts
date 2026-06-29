import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { prisma } from '@neuroncrm/db';
import { config } from './config';
import authPlugin from './plugins/auth';
import { registerHealthRoutes } from './routes/health';
import { registerAuthRoutes } from './routes/auth';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: typeof prisma;
  }
}

export function buildServer(): FastifyInstance {
  const app = Fastify({
    logger:
      config.NODE_ENV === 'development'
        ? { level: 'info', transport: { target: 'pino-pretty', options: { colorize: true } } }
        : { level: 'info' },
    disableRequestLogging: false,
    trustProxy: true,
  });

  app.decorate('prisma', prisma);

  // CORS: only allow the configured web origin. Credentials are required for
  // the cookie-based auth path; the JWT-in-body path also works with cors.
  app.register(cors, {
    origin: config.WEB_ORIGIN,
    credentials: true,
    allowedHeaders: ['content-type', 'authorization'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.register(authPlugin);

  app.register(registerHealthRoutes, { prefix: '/' });
  app.register(registerAuthRoutes, { prefix: '/auth' });

  app.setErrorHandler((err: unknown, request, reply) => {
    request.log.error({ err }, 'request failed');
    if (reply.statusCode < 400) reply.code(500);
    // Fastify validation errors arrive as a plain object on `err.validation`.
    const e = err as { validation?: unknown; code?: string; message?: string };
    if (e.validation) {
      return reply.send({
        error: {
          code: 'validation_error',
          message: 'Invalid request',
          details: e.validation,
        },
      });
    }
    return reply.send({
      error: {
        code: e.code ?? 'internal_error',
        message: e.message || 'Internal server error',
      },
    });
  });

  return app;
}
