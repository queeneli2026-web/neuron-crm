/**
 * Password hashing + JWT helpers.
 */
import argon2 from 'argon2';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import { config } from './config';

export interface AccessTokenPayload {
  sub: string; // userId
  wid: string; // workspaceId
  role: 'owner' | 'admin' | 'member' | 'viewer';
  typ: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  wid: string;
  jti: string; // token id
  typ: 'refresh';
}

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

export function signAccessToken(payload: Omit<AccessTokenPayload, 'typ'>): string {
  const opts: SignOptions = { expiresIn: config.JWT_ACCESS_TTL as SignOptions['expiresIn'] };
  return jwt.sign({ ...payload, typ: 'access' }, config.JWT_ACCESS_SECRET, opts);
}

export function signRefreshToken(payload: Omit<RefreshTokenPayload, 'typ' | 'jti'>): {
  token: string;
  jti: string;
} {
  const jti = randomBytes(16).toString('hex');
  const opts: SignOptions = { expiresIn: config.JWT_REFRESH_TTL as SignOptions['expiresIn'] };
  const token = jwt.sign(
    { ...payload, jti, typ: 'refresh' },
    config.JWT_REFRESH_SECRET,
    opts,
  );
  return { token, jti };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, config.JWT_ACCESS_SECRET) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, config.JWT_REFRESH_SECRET) as RefreshTokenPayload;
}

/** SHA-256 of a token, hex. Used to store refresh-token fingerprints. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function ttlToMs(ttl: string): number {
  // Very small parser: supports s/m/h/d. Good enough for our use.
  const m = /^(\d+)([smhd])$/.exec(ttl);
  if (!m) throw new Error(`Invalid duration: ${ttl}`);
  const n = Number(m[1]);
  const unit = m[2];
  const mult = unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
  return n * mult;
}
