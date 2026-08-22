import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { asyncHandler } from '../middleware/error';
import { requireAuth, currentUser } from '../middleware/auth';
import { notFound } from '../lib/errors';
import { ensureSendersForUser } from '../mailer/provision';

export const senderRouter = Router();

senderRouter.use(requireAuth);

const publicSender = (s: {
  id: string;
  fromName: string;
  fromEmail: string;
  smtpHost: string;
  smtpPort: number;
  hourlyLimit: number | null;
  isActive: boolean;
}) => ({
  id: s.id,
  fromName: s.fromName,
  fromEmail: s.fromEmail,
  smtpHost: s.smtpHost,
  smtpPort: s.smtpPort,
  hourlyLimit: s.hourlyLimit ?? env.MAX_EMAILS_PER_HOUR_PER_SENDER,
  isActive: s.isActive,
});

senderRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const senders = await ensureSendersForUser(currentUser(req).id);
    res.json({
      items: senders.map(publicSender),
      defaults: {
        perSenderHourlyLimit: env.MAX_EMAILS_PER_HOUR_PER_SENDER,
        globalHourlyLimit: env.MAX_EMAILS_PER_HOUR_GLOBAL,
        minDelayBetweenEmailsMs: env.MIN_DELAY_BETWEEN_EMAILS_MS,
      },
    });
  }),
);

const createSenderSchema = z.object({
  fromName: z.string().trim().min(1),
  fromEmail: z.string().email(),
  smtpHost: z.string().trim().min(1),
  smtpPort: z.number().int().min(1).max(65_535).default(587),
  smtpSecure: z.boolean().default(false),
  smtpUser: z.string().trim().min(1),
  smtpPass: z.string().min(1),
  hourlyLimit: z.number().int().min(1).max(100_000).optional(),
});

senderRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createSenderSchema.parse(req.body);
    const sender = await prisma.sender.create({
      data: { ...body, userId: currentUser(req).id },
    });
    res.status(201).json({ sender: publicSender(sender) });
  }),
);

const updateSenderSchema = z.object({
  hourlyLimit: z.number().int().min(1).max(100_000).nullable().optional(),
  isActive: z.boolean().optional(),
  fromName: z.string().trim().min(1).optional(),
});

senderRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = updateSenderSchema.parse(req.body);
    const existing = await prisma.sender.findFirst({
      where: { id: req.params.id!, userId: currentUser(req).id },
    });
    if (!existing) throw notFound('Sender not found');

    const sender = await prisma.sender.update({ where: { id: existing.id }, data: body });
    res.json({ sender: publicSender(sender) });
  }),
);
