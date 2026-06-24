import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import type { AuthSession, WorkspaceRole } from '@neuroncrm/types';
import { config } from '../config';
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  ttlToMs,
} from '../auth';

// ---------- Schemas ----------
const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
  name: z.string().min(1).max(120),
  workspaceName: z.string().min(1).max(120),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

const forgotSchema = z.object({
  email: z.string().email(),
});

const resetSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8).max(200),
});

const logoutSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});

// ---------- Helpers ----------
function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

async function issueSession(
  app: import('fastify').FastifyInstance,
  args: { userId: string; workspaceId: string; role: WorkspaceRole },
): Promise<AuthSession> {
  const accessToken = signAccessToken({
    sub: args.userId,
    wid: args.workspaceId,
    role: args.role,
  });
  const refresh = signRefreshToken({
    sub: args.userId,
    wid: args.workspaceId,
  });

  const expiresAt = new Date(Date.now() + ttlToMs(config.JWT_REFRESH_TTL));
  await app.prisma.refreshToken.create({
    data: {
      userId: args.userId,
      workspaceId: args.workspaceId,
      tokenHash: hashToken(refresh.token),
      expiresAt,
    },
  });

  const user = await app.prisma.user.findUniqueOrThrow({ where: { id: args.userId } });
  const workspace = await app.prisma.workspace.findUniqueOrThrow({
    where: { id: args.workspaceId },
  });

  const accessTtlMs = ttlToMs(config.JWT_ACCESS_TTL);
  const refreshTtlMs = ttlToMs(config.JWT_REFRESH_TTL);

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    },
    workspace: {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      createdAt: workspace.createdAt.toISOString(),
      updatedAt: workspace.updatedAt.toISOString(),
    },
    role: args.role,
    accessToken,
    refreshToken: refresh.token,
    accessTokenExpiresAt: new Date(Date.now() + accessTtlMs).toISOString(),
    refreshTokenExpiresAt: new Date(Date.now() + refreshTtlMs).toISOString(),
  };
}

// ---------- Routes ----------
export const registerAuthRoutes: FastifyPluginAsync = async (app) => {
  // Signup: create user + workspace + owner membership, issue tokens.
  app.post('/signup', async (request, reply) => {
    const body = signupSchema.parse(request.body);
    const existing = await app.prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      return reply.code(409).send({
        error: { code: 'email_in_use', message: 'An account with this email already exists' },
      });
    }
    const passwordHash = await hashPassword(body.password);
    const user = await app.prisma.user.create({
      data: { email: body.email, name: body.name, passwordHash },
    });
    // Pick a unique workspace slug.
    const base = slugify(body.workspaceName) || 'workspace';
    let slug = base;
    for (let i = 0; i < 5; i++) {
      const taken = await app.prisma.workspace.findUnique({ where: { slug } });
      if (!taken) break;
      slug = `${base}-${randomBytes(2).toString('hex')}`;
    }
    // Stages are nested under a pipeline nested under a workspace, so we
    // can't fully rely on Prisma to thread the workspaceId through. We
    // build the default pipeline + stages in two passes.
    const workspace = await app.prisma.workspace.create({
      data: {
        name: body.workspaceName,
        slug,
        members: { create: { userId: user.id, role: 'owner' } },
      },
    });
    const pipeline = await app.prisma.pipeline.create({
      data: {
        workspaceId: workspace.id,
        name: 'Sales',
        isDefault: true,
        stages: {
          create: [
            { workspaceId: workspace.id, name: 'Lead',        position: 0, probability: 10 },
            { workspaceId: workspace.id, name: 'Qualified',   position: 1, probability: 30 },
            { workspaceId: workspace.id, name: 'Proposal',    position: 2, probability: 60 },
            { workspaceId: workspace.id, name: 'Negotiation', position: 3, probability: 80 },
            { workspaceId: workspace.id, name: 'Won',         position: 4, probability: 100 },
          ],
        },
      },
    });
    const session = await issueSession(app, {
      userId: user.id,
      workspaceId: workspace.id,
      role: 'owner',
    });
    return reply.code(201).send(session);
  });

  // Login.
  app.post('/login', async (request, reply) => {
    const body = loginSchema.parse(request.body);
    const user = await app.prisma.user.findUnique({ where: { email: body.email } });
    if (!user || !(await verifyPassword(user.passwordHash, body.password))) {
      return reply.code(401).send({
        error: { code: 'invalid_credentials', message: 'Invalid email or password' },
      });
    }
    // For v1 we authenticate into the user's first owned workspace. A real
    // implementation would let the user pick if they have multiple.
    const membership = await app.prisma.workspaceMember.findFirst({
      where: { userId: user.id },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });
    if (!membership) {
      return reply.code(403).send({
        error: { code: 'no_workspace', message: 'User is not a member of any workspace' },
      });
    }
    const session = await issueSession(app, {
      userId: user.id,
      workspaceId: membership.workspaceId,
      role: membership.role,
    });
    return reply.send(session);
  });

  // Refresh (rotates the refresh token).
  app.post('/refresh', async (request, reply) => {
    const body = refreshSchema.parse(request.body);
    let payload;
    try {
      payload = verifyRefreshToken(body.refreshToken);
    } catch {
      return reply.code(401).send({
        error: { code: 'invalid_refresh', message: 'Invalid or expired refresh token' },
      });
    }
    const stored = await app.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(body.refreshToken) },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      return reply.code(401).send({
        error: { code: 'invalid_refresh', message: 'Refresh token revoked or expired' },
      });
    }
    // Revoke the old token (rotation).
    await app.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    const membership = await app.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: payload.wid, userId: payload.sub } },
    });
    if (!membership) {
      return reply.code(401).send({
        error: { code: 'membership_not_found', message: 'Membership not found' },
      });
    }
    const session = await issueSession(app, {
      userId: payload.sub,
      workspaceId: payload.wid,
      role: membership.role,
    });
    return reply.send(session);
  });

  // Logout: revoke the refresh token (if provided).
  app.post('/logout', async (request, reply) => {
    const body = logoutSchema.parse(request.body ?? {});
    if (body.refreshToken) {
      await app.prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(body.refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return reply.code(204).send();
  });

  // Forgot password: always 200; logs a stub email with a reset link.
  app.post('/forgot-password', async (request, reply) => {
    const body = forgotSchema.parse(request.body);
    const user = await app.prisma.user.findUnique({ where: { email: body.email } });
    if (user) {
      const firstMembership = await app.prisma.workspaceMember.findFirst({
        where: { userId: user.id },
      });
      if (firstMembership) {
        const raw = randomBytes(32).toString('hex');
        await app.prisma.passwordResetToken.create({
          data: {
            userId: user.id,
            workspaceId: firstMembership.workspaceId,
            tokenHash: hashToken(raw),
            expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1h
          },
        });
        // eslint-disable-next-line no-console
        console.log(
          `[mailer:stub] password reset for ${user.email}: ${config.API_PUBLIC_URL}/auth/reset-password?token=${raw}`,
        );
      }
    }
    return reply.code(204).send();
  });

  // Reset password: consume a reset token, set a new password.
  app.post('/reset-password', async (request, reply) => {
    const body = resetSchema.parse(request.body);
    const stored = await app.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(body.token) },
    });
    if (!stored || stored.usedAt || stored.expiresAt < new Date()) {
      return reply.code(400).send({
        error: { code: 'invalid_reset_token', message: 'Invalid or expired reset token' },
      });
    }
    const passwordHash = await hashPassword(body.password);
    await app.prisma.$transaction([
      app.prisma.user.update({
        where: { id: stored.userId },
        data: { passwordHash },
      }),
      app.prisma.passwordResetToken.update({
        where: { id: stored.id },
        data: { usedAt: new Date() },
      }),
      // Revoke all refresh tokens for safety.
      app.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return reply.code(204).send();
  });

  // Me: current user + workspace + role.
  app.get('/me', async (request, reply) => {
    if (!request.ctx) {
      return reply.code(401).send({
        error: { code: 'unauthenticated', message: 'Not signed in' },
      });
    }
    const { userId, workspaceId, role } = request.ctx;
    const user = await app.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const workspace = await app.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      },
      workspace: {
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        createdAt: workspace.createdAt.toISOString(),
        updatedAt: workspace.updatedAt.toISOString(),
      },
      role,
    };
  });
};
