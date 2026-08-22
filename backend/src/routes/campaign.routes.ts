import { Router, text } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error';
import { requireAuth, currentUser } from '../middleware/auth';
import { badRequest } from '../lib/errors';
import { env } from '../config/env';
import { extractRecipients } from '../lib/recipients';
import {
  createCampaign,
  listCampaigns,
  getCampaign,
  cancelCampaign,
} from '../services/campaign.service';

export const campaignRouter = Router();

const recipientSchema = z.union([
  z.string(),
  z.object({ email: z.string(), name: z.string().optional() }),
]);

const createSchema = z.object({
  senderId: z.string().optional(),
  subject: z.string().trim().min(1, 'Subject is required'),
  bodyHtml: z.string().min(1, 'Email body is required'),
  bodyText: z.string().optional(),
  recipients: z.array(recipientSchema).min(1, 'At least one recipient is required'),
  startAt: z.string().datetime({ offset: true }).optional(),
  delayBetweenSeconds: z.number().int().min(0).max(86_400).optional(),
  hourlyLimit: z.number().int().min(1).max(100_000).optional(),
});

campaignRouter.use(requireAuth);

campaignRouter.post(
  '/parse-recipients',
  text({ type: ['text/plain', 'text/csv'], limit: '10mb' }),
  asyncHandler(async (req, res) => {
    const content =
      typeof req.body === 'string'
        ? req.body
        : typeof req.body?.content === 'string'
          ? req.body.content
          : undefined;

    if (!content) throw badRequest('Provide file contents as text or as { content: "..." }');

    const recipients = extractRecipients(content);
    res.json({
      count: recipients.length,
      recipients: recipients.slice(0, 5_000),
      truncated: recipients.length > 5_000,
      maxPerCampaign: env.MAX_RECIPIENTS_PER_CAMPAIGN,
    });
  }),
);

campaignRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createSchema.parse(req.body);
    const idempotencyKey = req.header('Idempotency-Key') ?? undefined;

    const result = await createCampaign({
      ...body,
      userId: currentUser(req).id,
      idempotencyKey,
    });

    res.status(result.reused ? 200 : 201).json({
      campaign: {
        id: result.campaign.id,
        subject: result.campaign.subject,
        status: result.campaign.status,
        startAt: result.campaign.startAt.toISOString(),
        delayBetweenMs: result.campaign.delayBetweenMs,
        hourlyLimit: result.campaign.hourlyLimit,
        totalRecipients: result.totalRecipients,
      },
      schedule: {
        firstScheduledAt: result.firstScheduledAt.toISOString(),
        lastScheduledAt: result.lastScheduledAt.toISOString(),
        hourWindows: result.windowCount,
        perWindow: result.perWindow.map((w) => ({
          windowStart: w.windowStart.toISOString(),
          count: w.count,
        })),
      },
      reused: result.reused,
    });
  }),
);

campaignRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const campaigns = await listCampaigns(currentUser(req).id);
    res.json({
      items: campaigns.map((c) => ({
        id: c.id,
        subject: c.subject,
        status: c.status,
        startAt: c.startAt.toISOString(),
        delayBetweenMs: c.delayBetweenMs,
        hourlyLimit: c.hourlyLimit,
        totalRecipients: c.totalRecipients,
        createdAt: c.createdAt.toISOString(),
        sender: c.sender,
      })),
    });
  }),
);

campaignRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { campaign, counts } = await getCampaign(currentUser(req).id, req.params.id!);
    res.json({
      campaign: {
        id: campaign.id,
        subject: campaign.subject,
        bodyHtml: campaign.bodyHtml,
        bodyText: campaign.bodyText,
        status: campaign.status,
        startAt: campaign.startAt.toISOString(),
        delayBetweenMs: campaign.delayBetweenMs,
        hourlyLimit: campaign.hourlyLimit,
        totalRecipients: campaign.totalRecipients,
        createdAt: campaign.createdAt.toISOString(),
        sender: campaign.sender,
      },
      counts,
    });
  }),
);

campaignRouter.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const result = await cancelCampaign(currentUser(req).id, req.params.id!);
    res.json(result);
  }),
);
