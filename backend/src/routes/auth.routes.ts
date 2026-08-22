import { Router } from 'express';
import { z } from 'zod';
import { env, isProd } from '../config/env';
import { asyncHandler } from '../middleware/error';
import { requireAuth, sessionCookieOptions, currentUser } from '../middleware/auth';
import { badRequest, unauthorized } from '../lib/errors';
import { logger } from '../lib/logger';
import {
  buildGoogleAuthUrl,
  googleConfigured,
  loginWithGoogle,
  loginWithPassword,
  registerWithPassword,
  signSession,
  toPublicUser,
} from '../services/auth.service';

export const authRouter = Router();

const OAUTH_STATE_COOKIE = 'reachinbox_oauth_state';

const credentialsSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().trim().min(1).max(120).optional(),
});

authRouter.get('/config', (_req, res) => {
  res.json({ googleEnabled: googleConfigured(), passwordEnabled: true });
});

authRouter.get(
  '/google',
  asyncHandler(async (req, res) => {
    const returnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo : undefined;
    const { url, state } = buildGoogleAuthUrl(returnTo);

    res.cookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: isProd ? 'none' : 'lax',
      secure: isProd,
      maxAge: 10 * 60 * 1000,
      path: '/',
    });

    res.redirect(url);
  }),
);

authRouter.get(
  '/google/callback',
  asyncHandler(async (req, res) => {
    const fail = (reason: string) =>
      res.redirect(`${env.FRONTEND_URL}/login?error=${encodeURIComponent(reason)}`);

    if (typeof req.query.error === 'string') return fail(req.query.error);

    const code = req.query.code;
    const state = req.query.state;
    if (typeof code !== 'string' || typeof state !== 'string') {
      return fail('missing_code');
    }

    const expected = req.cookies?.[OAUTH_STATE_COOKIE];
    const [nonce, encodedReturnTo] = state.split('|');
    if (!expected || nonce !== expected) return fail('state_mismatch');

    res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });

    try {
      const user = await loginWithGoogle(code);
      res.cookie(env.COOKIE_NAME, signSession(user), sessionCookieOptions());

      const returnTo = encodedReturnTo ? decodeURIComponent(encodedReturnTo) : '/';
      const safePath = returnTo.startsWith('/') ? returnTo : '/';
      return res.redirect(`${env.FRONTEND_URL}${safePath}`);
    } catch (err) {
      logger.error({ err }, 'google callback failed');
      return fail('google_auth_failed');
    }
  }),
);

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { email, password, name } = credentialsSchema.parse(req.body);
    const user = await registerWithPassword(email, password, name);

    res.cookie(env.COOKIE_NAME, signSession(user), sessionCookieOptions());
    res.status(201).json({ user: toPublicUser(user) });
  }),
);

const loginSchema = credentialsSchema.omit({ name: true }).extend({
  allowSignup: z.boolean().optional().default(false),
});

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      const passwordIssue = parsed.error.issues.find((i) => i.path[0] === 'password');
      throw passwordIssue
        ? badRequest(passwordIssue.message)
        : unauthorized('Incorrect email or password');
    }

    const user = await loginWithPassword(
      parsed.data.email,
      parsed.data.password,
      parsed.data.allowSignup,
    );

    res.cookie(env.COOKIE_NAME, signSession(user), sessionCookieOptions());
    res.json({ user: toPublicUser(user) });
  }),
);

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(env.COOKIE_NAME, { ...sessionCookieOptions(), maxAge: undefined });
  res.json({ ok: true });
});

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ user: toPublicUser(currentUser(req)) });
  }),
);

authRouter.get(
  '/token',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    if (!env.JWT_SECRET) throw badRequest('JWT is not configured');
    res.json({ token: signSession(user), expiresIn: env.JWT_EXPIRES_IN });
  }),
);
