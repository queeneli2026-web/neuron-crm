/**
 * Per-request context. Attached to the Fastify request by the auth plugin
 * and consumed by every route handler via `request.ctx`.
 *
 * Why a context object and not just request fields?
 *  - Keeps route handlers free of "is this an authenticated route?" branching.
 *  - The tenant client (`db`) is constructed once per request from the
 *    workspace id, so the workspace boundary can't be forgotten.
 */
import type { WorkspaceRole } from '@neuroncrm/types';
import type { PrismaClient } from '@neuroncrm/db';

export interface RequestContext {
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
  /** Tenant-scoped Prisma client. All queries auto-filter by workspaceId. */
  db: PrismaClient;
  /** Raw Prisma client for auth/user lookups that legitimately cross workspaces. */
  rawDb: PrismaClient;
}

declare module 'fastify' {
  interface FastifyRequest {
    ctx?: RequestContext;
  }
}

export {};
