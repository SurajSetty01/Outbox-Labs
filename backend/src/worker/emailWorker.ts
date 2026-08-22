import { Worker, DelayedError, UnrecoverableError, type Job } from 'bullmq';
import { EMAIL_QUEUE_NAME, type EmailJobPayload } from '../queue/queues';
import { acquireSendSlot } from '../queue/rateLimiter';
import { orderPreservingBackoff } from '../queue/plan';
import { rescheduleEmailJob } from '../queue/scheduler';
import { sendMail } from '../mailer/transport';
import { renderTemplate, htmlToText, wrapEmailHtml } from '../mailer/render';
import { createRedis } from '../lib/redis';
import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { env } from '../config/env';

export type ProcessOutcome =
  | { status: 'sent'; messageId: string; previewUrl?: string }
  | { status: 'skipped'; reason: string };

async function refreshCampaignStatus(campaignId: string): Promise<void> {
  const pending = await prisma.emailJob.count({
    where: { campaignId, status: { in: ['SCHEDULED', 'QUEUED', 'PROCESSING'] } },
  });

  await prisma.campaign.update({
    where: { id: campaignId },
    data: { status: pending === 0 ? 'COMPLETED' : 'RUNNING' },
  });
}

export async function processEmailJob(
  job: Job<EmailJobPayload>,
  token?: string,
): Promise<ProcessOutcome> {
  const { emailJobId, sequence } = job.data;

  const record = await prisma.emailJob.findUnique({
    where: { id: emailJobId },
    include: { campaign: true, sender: true },
  });

  if (!record) return { status: 'skipped', reason: 'record_deleted' };
  if (record.status === 'SENT') return { status: 'skipped', reason: 'already_sent' };
  if (record.status === 'CANCELLED') return { status: 'skipped', reason: 'cancelled' };
  if (record.campaign.status === 'CANCELLED') {
    return { status: 'skipped', reason: 'campaign_cancelled' };
  }
  if (!record.sender.isActive) {
    throw new UnrecoverableError(`Sender ${record.senderId} is disabled`);
  }

  const minDelayMs = Math.max(env.MIN_DELAY_BETWEEN_EMAILS_MS, record.campaign.delayBetweenMs);

  const slot = await acquireSendSlot({
    senderId: record.senderId,
    senderHourlyLimit: record.sender.hourlyLimit,
    campaignHourlyLimit: record.campaign.hourlyLimit,
    minDelayMs,
  });

  if (!slot.allowed) {
    if (record.rescheduleCount >= env.MAX_RESCHEDULES) {
      throw new UnrecoverableError(
        `Deferred ${record.rescheduleCount} times without a free slot (${slot.reason})`,
      );
    }

    const waitMs = orderPreservingBackoff(slot.retryAfterMs, sequence);
    const runAt = new Date(Date.now() + waitMs);

    await rescheduleEmailJob(emailJobId, runAt);
    logger.debug(
      { emailJobId, reason: slot.reason, runAt: runAt.toISOString() },
      'rate limited - deferred',
    );

    await job.moveToDelayed(runAt.getTime(), token);
    // DelayedError means neither success nor failure, so no retry attempt is used.
    throw new DelayedError();
  }

  // Conditional update: only one worker can move a row into PROCESSING.
  const claim = await prisma.emailJob.updateMany({
    where: { id: emailJobId, status: { notIn: ['SENT', 'CANCELLED', 'PROCESSING'] } },
    data: { status: 'PROCESSING', lockedAt: new Date(), attempts: { increment: 1 } },
  });
  if (claim.count === 0) return { status: 'skipped', reason: 'claimed_by_another_worker' };

  const ctx = {
    name: record.recipientName,
    email: record.recipientEmail,
    senderName: record.sender.fromName,
    senderEmail: record.sender.fromEmail,
  };
  const html = wrapEmailHtml(renderTemplate(record.campaign.bodyHtml, ctx));

  try {
    const result = await sendMail(record.sender, {
      to: record.recipientEmail,
      toName: record.recipientName,
      subject: renderTemplate(record.campaign.subject, ctx),
      html,
      text: renderTemplate(record.campaign.bodyText, ctx) || htmlToText(html),
      headers: {
        'X-Entity-Ref-ID': record.id,
        'X-Campaign-ID': record.campaignId,
      },
    });

    await prisma.emailJob.update({
      where: { id: emailJobId },
      data: {
        status: 'SENT',
        sentAt: new Date(),
        messageId: result.messageId,
        previewUrl: result.previewUrl ?? null,
        lastError: null,
        lockedAt: null,
      },
    });

    await refreshCampaignStatus(record.campaignId);

    logger.info(
      { emailJobId, to: record.recipientEmail, previewUrl: result.previewUrl },
      'email sent',
    );
    return { status: 'sent', messageId: result.messageId, previewUrl: result.previewUrl };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const attemptsUsed = record.attempts + 1;
    const willRetry = attemptsUsed < record.maxAttempts;

    await prisma.emailJob.update({
      where: { id: emailJobId },
      data: {
        status: willRetry ? 'SCHEDULED' : 'FAILED',
        lastError: message.slice(0, 2_000),
        lockedAt: null,
      },
    });

    if (!willRetry) await refreshCampaignStatus(record.campaignId);

    logger.warn({ emailJobId, attemptsUsed, willRetry, err: message }, 'send failed');
    throw err;
  }
}

export function createEmailWorker(): Worker<EmailJobPayload, ProcessOutcome> {
  const worker = new Worker<EmailJobPayload, ProcessOutcome>(EMAIL_QUEUE_NAME, processEmailJob, {
    connection: createRedis('worker'),
    concurrency: env.WORKER_CONCURRENCY,
    limiter: {
      max: env.QUEUE_LIMITER_MAX,
      duration: env.QUEUE_LIMITER_DURATION_MS,
    },
    stalledInterval: 30_000,
    maxStalledCount: 2,
  });

  worker.on('failed', (job, err) => {
    if (err instanceof DelayedError) return;
    logger.warn({ jobId: job?.id, err: err.message }, 'job failed');
  });
  worker.on('error', (err) => logger.error({ err }, 'worker error'));

  logger.info(
    {
      concurrency: env.WORKER_CONCURRENCY,
      minDelayMs: env.MIN_DELAY_BETWEEN_EMAILS_MS,
      perSenderHourly: env.MAX_EMAILS_PER_HOUR_PER_SENDER,
      globalHourly: env.MAX_EMAILS_PER_HOUR_GLOBAL,
      limiter: `${env.QUEUE_LIMITER_MAX}/${env.QUEUE_LIMITER_DURATION_MS}ms`,
    },
    'email worker started',
  );

  return worker;
}
