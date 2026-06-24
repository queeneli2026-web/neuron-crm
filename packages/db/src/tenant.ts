/**
 * Workspace-scoped Prisma client.
 *
 * The multi-tenant boundary is enforced at the data layer: any query issued
 * through a tenant client is automatically filtered by `workspaceId`, and any
 * `create` automatically stamps the `workspaceId` field.
 *
 * How it works:
 *   - We use a Prisma client extension to intercept `find*`, `count`,
 *     `aggregate`, `groupBy`, `update*`, `updateMany`, `delete*`,
 *     `deleteMany`, and `create*` calls on the domain models.
 *   - Read queries get `where: { workspaceId }` merged in.
 *   - Create queries get `data: { workspaceId }` merged in (unless already set).
 *   - Operations on models that don't carry `workspaceId` (e.g. User, RefreshToken)
 *     pass through untouched so the auth flow can look up cross-workspace identity.
 *
 * Why a model allowlist?
 *   - The allowlist is the single source of truth for "this table is
 *     workspace-owned". Adding a new domain table? Add the model name here.
 *   - This is also what we audit when reviewing new code: the list should grow
 *     monotonically as we add features.
 */
import { Prisma, PrismaClient } from '@prisma/client';

const WORKSPACE_OWNED_MODELS = new Set<Prisma.ModelName>([
  'Contact',
  'Company',
  'Pipeline',
  'PipelineStage',
  'Deal',
  'Activity',
  'Tag',
  'WorkspaceMember',
  'PasswordResetToken',
]);

export interface TenantContext {
  workspaceId: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function withWorkspaceInWhere(
  args: Record<string, unknown> | undefined,
  workspaceId: string,
): Record<string, unknown> {
  const next = { ...(args ?? {}) };
  const existing = next.where;
  if (existing === undefined) {
    next.where = { workspaceId };
  } else if (isPlainObject(existing)) {
    // If the caller already specified a workspaceId that doesn't match the
    // tenant context, throw — this is a cross-tenant access attempt.
    if (
      'workspaceId' in existing &&
      (existing as { workspaceId: unknown }).workspaceId !== workspaceId
    ) {
      throw new Error(
        'Cross-workspace query rejected: workspaceId mismatch with tenant context',
      );
    }
    next.where = { ...existing, workspaceId };
  } else {
    // Where is a special value (e.g. a sentinel). Leave it; can't safely merge.
  }
  return next;
}

function withWorkspaceInData(
  args: Record<string, unknown> | undefined,
  workspaceId: string,
): Record<string, unknown> {
  const next = { ...(args ?? {}) };
  const data = next.data;
  if (data === undefined) {
    next.data = { workspaceId };
    return next;
  }
  if (Array.isArray(data)) {
    next.data = data.map((d) =>
      isPlainObject(d) && !('workspaceId' in d)
        ? { ...d, workspaceId }
        : d,
    );
    return next;
  }
  if (isPlainObject(data) && !('workspaceId' in data)) {
    next.data = { ...data, workspaceId };
  }
  return next;
}

export function withTenant(
  base: PrismaClient,
  ctx: TenantContext,
): PrismaClient {
  return base.$extends({
    name: 'neuroncrm-tenant',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!model || !WORKSPACE_OWNED_MODELS.has(model)) {
            return query(args);
          }

          const a = (args ?? {}) as Record<string, unknown>;

          switch (operation) {
            case 'findUnique':
            case 'findUniqueOrThrow':
            case 'findFirst':
            case 'findFirstOrThrow':
            case 'findMany':
            case 'count':
            case 'aggregate':
            case 'groupBy': {
              return query(withWorkspaceInWhere(a, ctx.workspaceId) as never);
            }
            case 'create': {
              return query(withWorkspaceInData(a, ctx.workspaceId) as never);
            }
            case 'createMany': {
              return query(withWorkspaceInData(a, ctx.workspaceId) as never);
            }
            case 'update':
            case 'updateMany':
            case 'upsert': {
              return query(withWorkspaceInWhere(a, ctx.workspaceId) as never);
            }
            case 'delete':
            case 'deleteMany': {
              return query(withWorkspaceInWhere(a, ctx.workspaceId) as never);
            }
            default:
              return query(args);
          }
        },
      },
    },
  }) as unknown as PrismaClient;
}
