import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { redis } from '../lib/redis';
import { env } from '../config/env';
import { asyncHandler } from '../middleware/error';
import { requireAuth, currentUser } from '../middleware/auth';
import { getEmailQueue } from '../queue/queues';
import { readUsage } from '../queue/rateLimiter';
import { reconcileSchedule } from '../queue/reconcile';

export const systemRouter = Router();

systemRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const checks = await Promise.allSettled([
      prisma.$queryRaw`SELECT 1`,
      redis.ping(),
    ]);

    const database = checks[0]!.status === 'fulfilled';
    const redisOk = checks[1]!.status === 'fulfilled';
    const ok = database && redisOk;

    res.status(ok ? 200 : 503).json({
      ok,
      service: 'reachinbox-scheduler',
      checks: { database, redis: redisOk },
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  }),
);

systemRouter.get(
  '/stats',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const queue = getEmailQueue();

    const [counts, senders] = await Promise.all([
      queue.getJobCounts('waiting', 'active', 'delayed', 'completed', 'failed', 'paused'),
      prisma.sender.findMany({
        where: { userId: user.id },
        select: { id: true, fromEmail: true, hourlyLimit: true },
      }),
    ]);

    const usage = await readUsage(senders.map((s) => s.id));

    res.json({
      queue: counts,
      config: {
        workerConcurrency: env.WORKER_CONCURRENCY,
        minDelayBetweenEmailsMs: env.MIN_DELAY_BETWEEN_EMAILS_MS,
        maxEmailsPerHourPerSender: env.MAX_EMAILS_PER_HOUR_PER_SENDER,
        maxEmailsPerHourGlobal: env.MAX_EMAILS_PER_HOUR_GLOBAL,
        queueLimiter: `${env.QUEUE_LIMITER_MAX} jobs / ${env.QUEUE_LIMITER_DURATION_MS}ms`,
        workerInline: env.RUN_WORKER_INLINE,
      },
      rateLimit: {
        windowStart: usage.windowStart,
        windowEnd: usage.windowEnd,
        globalUsed: usage.global,
        globalLimit: usage.globalLimit,
        senders: senders.map((s) => ({
          id: s.id,
          fromEmail: s.fromEmail,
          used: usage.bySender[s.id] ?? 0,
          limit: s.hourlyLimit ?? usage.perSenderLimit,
        })),
      },
    });
  }),
);

systemRouter.post(
  '/reconcile',
  requireAuth,
  asyncHandler(async (_req, res) => {
    res.json({ report: await reconcileSchedule() });
  }),
);
