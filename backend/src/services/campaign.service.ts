import crypto from 'node:crypto';
import type { Campaign, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { badRequest, conflict, notFound } from '../lib/errors';
import { normaliseRecipients, type Recipient } from '../lib/recipients';
import { planSchedule } from '../queue/plan';
import { enqueueEmailJobs, cancelQueuedJobs } from '../queue/scheduler';
import { htmlToText } from '../mailer/render';
import { logger } from '../lib/logger';

const INSERT_CHUNK = 5_000;

export interface CreateCampaignInput {
  userId: string;
  senderId?: string;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  recipients: Array<string | Recipient>;
  startAt?: string;
  delayBetweenSeconds?: number;
  hourlyLimit?: number;
  idempotencyKey?: string;
}

export interface CreateCampaignResult {
  campaign: Campaign;
  totalRecipients: number;
  firstScheduledAt: Date;
  lastScheduledAt: Date;
  windowCount: number;
  perWindow: { windowStart: Date; count: number }[];
  reused: boolean;
}

async function resolveSender(userId: string, senderId?: string) {
  if (senderId) {
    const sender = await prisma.sender.findFirst({ where: { id: senderId, userId } });
    if (!sender) throw notFound('Sender not found');
    if (!sender.isActive) throw badRequest('That sender is disabled');
    return sender;
  }

  const fallback = await prisma.sender.findFirst({
    where: { userId, isActive: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!fallback) {
    throw badRequest('No sender is configured for this account. Add one before scheduling.');
  }
  return fallback;
}

const hashRequest = (input: CreateCampaignInput) =>
  crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        s: input.subject,
        b: input.bodyHtml,
        r: input.recipients,
        t: input.startAt,
        d: input.delayBetweenSeconds,
        h: input.hourlyLimit,
      }),
    )
    .digest('hex');

export async function createCampaign(
  input: CreateCampaignInput,
): Promise<CreateCampaignResult> {
  const requestHash = hashRequest(input);

  if (input.idempotencyKey) {
    const prior = await prisma.idempotencyRecord.findUnique({
      where: { key: input.idempotencyKey },
    });
    if (prior) {
      if (prior.requestHash !== requestHash) {
        throw conflict('That Idempotency-Key was already used with a different payload');
      }
      const campaign = await prisma.campaign.findUnique({ where: { id: prior.responseId } });
      if (campaign) {
        return {
          campaign,
          totalRecipients: campaign.totalRecipients,
          firstScheduledAt: campaign.startAt,
          lastScheduledAt: campaign.startAt,
          windowCount: 1,
          perWindow: [],
          reused: true,
        };
      }
    }
  }

  const sender = await resolveSender(input.userId, input.senderId);

  const recipients = normaliseRecipients(input.recipients, env.MAX_RECIPIENTS_PER_CAMPAIGN);

  const subject = input.subject.trim();
  if (!subject) throw badRequest('Subject is required');

  const bodyHtml = input.bodyHtml?.trim();
  if (!bodyHtml) throw badRequest('Email body is required');

  const startAt = input.startAt ? new Date(input.startAt) : new Date();
  if (Number.isNaN(startAt.getTime())) throw badRequest('startAt is not a valid date');

  const delayBetweenMs = Math.max(
    0,
    Math.round((input.delayBetweenSeconds ?? env.MIN_DELAY_BETWEEN_EMAILS_MS / 1000) * 1000),
  );
  const hourlyLimit = Math.max(
    1,
    input.hourlyLimit || sender.hourlyLimit || env.MAX_EMAILS_PER_HOUR_PER_SENDER,
  );

  const plan = planSchedule({
    startAt,
    count: recipients.length,
    delayBetweenMs,
    hourlyLimit,
  });

  const campaignId = crypto.randomUUID();
  const rows: Prisma.EmailJobCreateManyInput[] = recipients.map((r, i) => {
    const id = crypto.randomUUID();
    return {
      id,
      queueJobId: id,
      campaignId,
      senderId: sender.id,
      userId: input.userId,
      recipientEmail: r.email,
      recipientName: r.name ?? null,
      sequence: i,
      scheduledAt: plan.slots[i]!,
      status: 'SCHEDULED' as const,
      maxAttempts: env.JOB_MAX_ATTEMPTS,
    };
  });

  // Commit to Postgres before touching Redis; the reconciler picks up the gap.
  const campaign = await prisma.$transaction(async (tx) => {
    const created = await tx.campaign.create({
      data: {
        id: campaignId,
        userId: input.userId,
        senderId: sender.id,
        subject,
        bodyHtml,
        bodyText: input.bodyText?.trim() || htmlToText(bodyHtml),
        startAt,
        delayBetweenMs,
        hourlyLimit,
        totalRecipients: recipients.length,
        status: 'SCHEDULED',
      },
    });

    for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
      await tx.emailJob.createMany({ data: rows.slice(i, i + INSERT_CHUNK) });
    }

    if (input.idempotencyKey) {
      await tx.idempotencyRecord.create({
        data: {
          key: input.idempotencyKey,
          userId: input.userId,
          requestHash,
          responseId: created.id,
        },
      });
    }

    return created;
  });

  const enqueueable = rows.map((r) => ({
    id: r.id!,
    campaignId,
    senderId: sender.id,
    userId: input.userId,
    sequence: r.sequence,
    scheduledAt: r.scheduledAt as Date,
    queueJobId: r.queueJobId,
  }));

  await enqueueEmailJobs(enqueueable);

  logger.info(
    {
      campaignId,
      recipients: recipients.length,
      windows: plan.windowCount,
      firstAt: plan.firstAt.toISOString(),
      lastAt: plan.lastAt.toISOString(),
    },
    'campaign scheduled',
  );

  return {
    campaign,
    totalRecipients: recipients.length,
    firstScheduledAt: plan.firstAt,
    lastScheduledAt: plan.lastAt,
    windowCount: plan.windowCount,
    perWindow: plan.perWindow,
    reused: false,
  };
}

export async function listCampaigns(userId: string, limit = 50) {
  return prisma.campaign.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      sender: { select: { id: true, fromEmail: true, fromName: true } },
      _count: { select: { emailJobs: true } },
    },
  });
}

export async function getCampaign(userId: string, campaignId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, userId },
    include: { sender: { select: { id: true, fromEmail: true, fromName: true } } },
  });
  if (!campaign) throw notFound('Campaign not found');

  const counts = await prisma.emailJob.groupBy({
    by: ['status'],
    where: { campaignId },
    _count: { _all: true },
  });

  return {
    campaign,
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
  };
}

export async function cancelCampaign(userId: string, campaignId: string) {
  const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, userId } });
  if (!campaign) throw notFound('Campaign not found');

  const pending = await prisma.emailJob.findMany({
    where: { campaignId, status: { in: ['SCHEDULED', 'QUEUED'] } },
    select: { id: true, queueJobId: true },
  });

  await prisma.$transaction([
    prisma.emailJob.updateMany({
      where: { campaignId, status: { in: ['SCHEDULED', 'QUEUED'] } },
      data: { status: 'CANCELLED' },
    }),
    prisma.campaign.update({ where: { id: campaignId }, data: { status: 'CANCELLED' } }),
  ]);

  await cancelQueuedJobs(pending.map((p) => p.queueJobId));

  return { cancelled: pending.length };
}
