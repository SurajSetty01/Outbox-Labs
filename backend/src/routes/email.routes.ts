import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error';
import { requireAuth, currentUser } from '../middleware/auth';
import { badRequest } from '../lib/errors';
import {
  listEmails,
  countsByTab,
  getEmail,
  cancelEmail,
  isMailboxTab,
} from '../services/email.service';

export const emailRouter = Router();

emailRouter.use(requireAuth);

const listQuerySchema = z.object({
  tab: z.string().default('scheduled'),
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

emailRouter.get(
  '/counts',
  asyncHandler(async (req, res) => {
    res.json(await countsByTab(currentUser(req).id));
  }),
);

emailRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { tab, search, page, pageSize } = listQuerySchema.parse(req.query);
    if (!isMailboxTab(tab)) throw badRequest('tab must be "scheduled" or "sent"');

    res.json(
      await listEmails({ userId: currentUser(req).id, tab, search, page, pageSize }),
    );
  }),
);

emailRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json({ email: await getEmail(currentUser(req).id, req.params.id!) });
  }),
);

emailRouter.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    res.json(await cancelEmail(currentUser(req).id, req.params.id!));
  }),
);
