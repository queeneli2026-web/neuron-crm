/**
 * Auth plugin. Registers JWT verification and the request-context loader.
 *
 * Public routes (signup, login, refresh, forgot/reset password, health)
 * opt out by not requiring the preHandler.
 */
import fp from 'fastify-plugin';
import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { withTenant } from '@neuroncrm/db';
import { verifyAccessToken } from '../auth';
import type { RequestContext } from '../context';

const UNAUTHENTICATED: ReadonlySet<string> = new Set([
  'POST /auth/signup',
  'POST /auth/login',
  'POST /auth/refresh',
  'POST /auth/forgot-password',
  'POST /auth/reset-password',
  'GET /health',
]);

function routeKey(method: string, url: string): string {
  // Normalize trailing slash and method casing.
  return `${method.toUpperCase()} ${url.replace(/\/$/, '') || '/'}`;
}

const authPlugin: FastifyPluginAsync = async (app) => {
  app.decorateRequest('ctx', null);

  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const key = routeKey(request.method, request.routeOptions?.url ?? request.url);
    // routeOptions.url is the declared pattern (e.g. "/auth/login"). If we
    // don't have it (e.g. 404), we still want to allow CORS preflight.
    if (request.method === 'OPTIONS') return;

    if (key && UNAUTHENTICATED.has(key)) return;

    const auth = request.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
      return reply.code(401).send({
        error: { code: 'unauthenticated', message: 'Missing bearer token' },
      });
    }
    const token = auth.slice('Bearer '.length).trim();
    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      return reply.code(401).send({
        error: { code: 'unauthenticated', message: 'Invalid or expired token' },
      });
    }

    // Confirm the membership is still active. If a user was removed from the
    // workspace after the token was issued, we reject.
    const membership = await app.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId: payload.wid, userId: payload.sub },
      },
    });
    if (!membership) {
      return reply.code(401).send({
        error: { code: 'unauthenticated', message: 'Membership not found' },
      });
    }

    const ctx: RequestContext = {
      userId: payload.sub,
      workspaceId: payload.wid,
      role: membership.role,
      db: withTenant(app.prisma, { workspaceId: payload.wid }),
      rawDb: app.prisma,
    };
    request.ctx = ctx;
  });
};

export default fp(authPlugin, { name: 'auth' });
