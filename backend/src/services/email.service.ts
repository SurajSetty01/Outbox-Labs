import type { EmailStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { notFound, badRequest } from '../lib/errors';
import { cancelQueuedJobs } from '../queue/scheduler';
import { renderTemplate } from '../mailer/render';

export const TAB_STATUSES = {
  scheduled: ['SCHEDULED', 'QUEUED', 'PROCESSING'] as EmailStatus[],
  sent: ['SENT', 'FAILED'] as EmailStatus[],
} as const;

export type MailboxTab = keyof typeof TAB_STATUSES;

export const isMailboxTab = (v: string): v is MailboxTab => v in TAB_STATUSES;

export interface ListEmailsInput {
  userId: string;
  tab: MailboxTab;
  search?: string;
  page?: number;
  pageSize?: number;
}

function buildWhere(input: ListEmailsInput): Prisma.EmailJobWhereInput {
  const where: Prisma.EmailJobWhereInput = {
    userId: input.userId,
    status: { in: [...TAB_STATUSES[input.tab]] },
  };

  const q = input.search?.trim();
  if (q) {
    where.OR = [
      { recipientEmail: { contains: q, mode: 'insensitive' } },
      { recipientName: { contains: q, mode: 'insensitive' } },
      { campaign: { subject: { contains: q, mode: 'insensitive' } } },
      { campaign: { bodyText: { contains: q, mode: 'insensitive' } } },
    ];
  }

  return where;
}

const listSelect = {
  id: true,
  recipientEmail: true,
  recipientName: true,
  scheduledAt: true,
  sentAt: true,
  status: true,
  attempts: true,
  rescheduleCount: true,
  previewUrl: true,
  messageId: true,
  lastError: true,
  sequence: true,
  campaignId: true,
  campaign: {
    select: {
      subject: true,
      bodyText: true,
      delayBetweenMs: true,
      hourlyLimit: true,
      sender: { select: { fromEmail: true, fromName: true } },
    },
  },
} satisfies Prisma.EmailJobSelect;

export async function listEmails(input: ListEmailsInput) {
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, input.pageSize ?? 50));
  const where = buildWhere(input);

  const orderBy: Prisma.EmailJobOrderByWithRelationInput[] =
    input.tab === 'scheduled'
      ? [{ scheduledAt: 'asc' }, { sequence: 'asc' }]
      : [{ sentAt: 'desc' }, { updatedAt: 'desc' }];

  const [items, total] = await Promise.all([
    prisma.emailJob.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: listSelect,
    }),
    prisma.emailJob.count({ where }),
  ]);

  return {
    items: items.map(serialiseEmail),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

type EmailRow = Prisma.EmailJobGetPayload<{ select: typeof listSelect }>;

const PREVIEW_LENGTH = 140;

function serialiseEmail(row: EmailRow) {
  const ctx = {
    name: row.recipientName,
    email: row.recipientEmail,
    senderName: row.campaign.sender.fromName,
    senderEmail: row.campaign.sender.fromEmail,
  };

  const preview = renderTemplate(row.campaign.bodyText ?? '', ctx)
    .replace(/\s+/g, ' ')
    .trim();

  return {
    id: row.id,
    campaignId: row.campaignId,
    recipientEmail: row.recipientEmail,
    recipientName: row.recipientName,
    subject: renderTemplate(row.campaign.subject, ctx),
    preview: preview.length > PREVIEW_LENGTH ? `${preview.slice(0, PREVIEW_LENGTH)}...` : preview,
    status: row.status,
    scheduledAt: row.scheduledAt.toISOString(),
    sentAt: row.sentAt?.toISOString() ?? null,
    attempts: row.attempts,
    rescheduleCount: row.rescheduleCount,
    previewUrl: row.previewUrl,
    messageId: row.messageId,
    lastError: row.lastError,
    fromEmail: row.campaign.sender.fromEmail,
    fromName: row.campaign.sender.fromName,
  };
}

export type EmailListItem = ReturnType<typeof serialiseEmail>;

export async function countsByTab(userId: string) {
  const grouped = await prisma.emailJob.groupBy({
    by: ['status'],
    where: { userId },
    _count: { _all: true },
  });

  const byStatus = Object.fromEntries(
    grouped.map((g) => [g.status, g._count._all]),
  ) as Record<EmailStatus, number | undefined>;

  const sum = (statuses: readonly EmailStatus[]) =>
    statuses.reduce((acc, s) => acc + (byStatus[s] ?? 0), 0);

  return {
    scheduled: sum(TAB_STATUSES.scheduled),
    sent: sum(TAB_STATUSES.sent),
    failed: byStatus.FAILED ?? 0,
    cancelled: byStatus.CANCELLED ?? 0,
    byStatus,
  };
}

export async function getEmail(userId: string, id: string) {
  const row = await prisma.emailJob.findFirst({
    where: { id, userId },
    include: {
      campaign: {
        select: {
          subject: true,
          bodyHtml: true,
          bodyText: true,
          startAt: true,
          delayBetweenMs: true,
          hourlyLimit: true,
          sender: { select: { fromEmail: true, fromName: true } },
        },
      },
    },
  });
  if (!row) throw notFound('Email not found');

  const ctx = {
    name: row.recipientName,
    email: row.recipientEmail,
    senderName: row.campaign.sender.fromName,
    senderEmail: row.campaign.sender.fromEmail,
  };

  return {
    id: row.id,
    campaignId: row.campaignId,
    recipientEmail: row.recipientEmail,
    recipientName: row.recipientName,
    subject: renderTemplate(row.campaign.subject, ctx),
    bodyHtml: renderTemplate(row.campaign.bodyHtml, ctx),
    bodyText: renderTemplate(row.campaign.bodyText, ctx),
    status: row.status,
    scheduledAt: row.scheduledAt.toISOString(),
    sentAt: row.sentAt?.toISOString() ?? null,
    attempts: row.attempts,
    rescheduleCount: row.rescheduleCount,
    previewUrl: row.previewUrl,
    messageId: row.messageId,
    lastError: row.lastError,
    fromEmail: row.campaign.sender.fromEmail,
    fromName: row.campaign.sender.fromName,
    delayBetweenMs: row.campaign.delayBetweenMs,
    hourlyLimit: row.campaign.hourlyLimit,
  };
}

export async function cancelEmail(userId: string, id: string) {
  const row = await prisma.emailJob.findFirst({ where: { id, userId } });
  if (!row) throw notFound('Email not found');
  if (row.status === 'SENT') throw badRequest('That email has already been sent');
  if (row.status === 'CANCELLED') return { cancelled: false, status: row.status };

  await prisma.emailJob.update({ where: { id }, data: { status: 'CANCELLED' } });
  await cancelQueuedJobs([row.queueJobId]);

  return { cancelled: true, status: 'CANCELLED' as const };
}
