import type { Request, Response, NextFunction, CookieOptions } from 'express';
import { prisma } from '../lib/prisma';
import { env, isProd } from '../config/env';
import { unauthorized } from '../lib/errors';
import { verifySession } from '../services/auth.service';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    // Cross-site cookies in production need SameSite=None, which requires Secure.
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: SEVEN_DAYS_MS,
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

function readToken(req: Request): string | undefined {
  const cookie = req.cookies?.[env.COOKIE_NAME];
  if (cookie) return cookie;

  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);

  return undefined;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = readToken(req);
    if (!token) throw unauthorized();

    const claims = verifySession(token);
    const user = await prisma.user.findUnique({ where: { id: claims.sub } });
    if (!user) throw unauthorized('Account no longer exists');

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = readToken(req);
    if (token) {
      const claims = verifySession(token);
      req.user = (await prisma.user.findUnique({ where: { id: claims.sub } })) ?? undefined;
    }
  } catch {
  }
  next();
}

export function currentUser(req: Request) {
  if (!req.user) throw unauthorized();
  return req.user;
}
