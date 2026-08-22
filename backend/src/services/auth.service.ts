import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import type { User } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { badRequest, conflict, unauthorized } from '../lib/errors';
import { ensureSendersForUser } from '../mailer/provision';
import { logger } from '../lib/logger';

export interface SessionClaims {
  sub: string;
  email: string;
  name: string;
}

export const googleConfigured = () =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

let oauthClient: OAuth2Client | undefined;
function getOAuthClient(): OAuth2Client {
  if (!googleConfigured()) {
    throw badRequest(
      'Google sign-in is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
    );
  }
  oauthClient ??= new OAuth2Client({
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: env.GOOGLE_REDIRECT_URI,
  });
  return oauthClient;
}

export function signSession(user: User): string {
  const claims: SessionClaims = { sub: user.id, email: user.email, name: user.name };
  return jwt.sign(claims, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions);
}

export function verifySession(token: string): SessionClaims {
  try {
    return jwt.verify(token, env.JWT_SECRET) as SessionClaims;
  } catch {
    throw unauthorized('Session expired or invalid');
  }
}

export function buildGoogleAuthUrl(returnTo?: string): { url: string; state: string } {
  const client = getOAuthClient();
  const state = crypto.randomBytes(16).toString('hex');

  const url = client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'select_account',
    scope: [
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile',
    ],
    state: returnTo ? `${state}|${encodeURIComponent(returnTo)}` : state,
  });

  return { url, state };
}

interface GoogleProfile {
  googleId: string;
  email: string;
  name: string;
  avatarUrl?: string;
}

async function exchangeCode(code: string): Promise<GoogleProfile> {
  const client = getOAuthClient();
  const { tokens } = await client.getToken(code);

  if (!tokens.id_token) throw unauthorized('Google did not return an id_token');

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();

  if (!payload?.email) throw unauthorized('Google account has no email address');
  if (payload.email_verified === false) throw unauthorized('Google email is not verified');

  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name || payload.email.split('@')[0] || 'ReachInbox User',
    avatarUrl: payload.picture,
  };
}

export async function loginWithGoogle(code: string): Promise<User> {
  const profile = await exchangeCode(code);

  const user = await prisma.user.upsert({
    where: { email: profile.email },
    create: {
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      googleId: profile.googleId,
    },
    update: {
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      googleId: profile.googleId,
    },
  });

  await ensureSendersForUser(user.id).catch((err) =>
    logger.error({ err, userId: user.id }, 'sender provisioning failed'),
  );

  return user;
}

export async function registerWithPassword(
  email: string,
  password: string,
  name?: string,
): Promise<User> {
  const normalised = email.toLowerCase().trim();

  const existing = await prisma.user.findUnique({ where: { email: normalised } });
  if (existing) throw conflict('An account with that email already exists');

  const user = await prisma.user.create({
    data: {
      email: normalised,
      name: name?.trim() || normalised.split('@')[0] || 'ReachInbox User',
      passwordHash: await bcrypt.hash(password, 10),
    },
  });

  await ensureSendersForUser(user.id).catch((err) =>
    logger.error({ err, userId: user.id }, 'sender provisioning failed'),
  );

  return user;
}

export async function loginWithPassword(
  email: string,
  password: string,
  allowSignup = false,
): Promise<User> {
  const normalised = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({ where: { email: normalised } });

  if (!user && allowSignup) return registerWithPassword(normalised, password);

  if (!user?.passwordHash) throw unauthorized('Incorrect email or password');
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    throw unauthorized('Incorrect email or password');
  }

  await ensureSendersForUser(user.id).catch((err) =>
    logger.error({ err, userId: user.id }, 'sender provisioning failed'),
  );

  return user;
}

export const toPublicUser = (user: User) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  avatarUrl: user.avatarUrl,
  createdAt: user.createdAt.toISOString(),
});

export type PublicUser = ReturnType<typeof toPublicUser>;
