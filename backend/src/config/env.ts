import 'dotenv/config';
import { z } from 'zod';

const intFromEnv = (fallback: number, min = 0) =>
  z.coerce.number().int().min(min).default(fallback);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: intFromEnv(4000, 1),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),

  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  BACKEND_URL: z.string().url().default('http://localhost:4000'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  COOKIE_NAME: z.string().default('reachinbox_session'),
  COOKIE_DOMAIN: z.string().optional(),

  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_REDIRECT_URI: z.string().default('http://localhost:4000/api/auth/google/callback'),

  WORKER_CONCURRENCY: intFromEnv(5, 1),
  MIN_DELAY_BETWEEN_EMAILS_MS: intFromEnv(2_000, 0),
  MAX_EMAILS_PER_HOUR_PER_SENDER: intFromEnv(200, 1),
  MAX_EMAILS_PER_HOUR_GLOBAL: intFromEnv(1_000, 1),
  QUEUE_LIMITER_MAX: intFromEnv(10, 1),
  QUEUE_LIMITER_DURATION_MS: intFromEnv(1_000, 1),

  JOB_MAX_ATTEMPTS: intFromEnv(3, 1),
  JOB_BACKOFF_MS: intFromEnv(15_000, 100),
  MAX_RESCHEDULES: intFromEnv(48, 1),

  MAX_RECIPIENTS_PER_CAMPAIGN: intFromEnv(50_000, 1),

  ETHEREAL_AUTO_PROVISION: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  ETHEREAL_SENDER_COUNT: intFromEnv(3, 1),
  SMTP_HOST: z.string().default('smtp.ethereal.email'),
  SMTP_PORT: intFromEnv(587, 1),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_SENDERS: z.string().default(''),

  RUN_WORKER_INLINE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('\n');
  // eslint-disable-next-line no-console
  console.error(`\nInvalid environment configuration:\n${issues}\n`);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;

export const isProd = env.NODE_ENV === 'production';

export const corsOrigins = env.CORS_ORIGINS.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export const HOUR_MS = 3_600_000;
