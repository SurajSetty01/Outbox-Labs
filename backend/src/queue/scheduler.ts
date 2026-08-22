import { getEmailQueue, type EmailJobPayload } from './queues';
import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';

const BULK_CHUNK = 500;

export interface EnqueueableJob {
  id: string;
  campaignId: string;
  senderId: string;
  userId: string;
  sequence: number;
  scheduledAt: Date;
  queueJobId: string;
}

const toPayload = (job: EnqueueableJob): EmailJobPayload => ({
  emailJobId: job.id,
  campaignId: job.campaignId,
  senderId: job.senderId,
  userId: job.userId,
  sequence: job.sequence,
});

export async function enqueueEmailJobs(
  jobs: EnqueueableJob[],
  now = Date.now(),
): Promise<number> {
  if (!jobs.length) return 0;
  const queue = getEmailQueue();
  let added = 0;

  for (let i = 0; i < jobs.length; i += BULK_CHUNK) {
    const chunk = jobs.slice(i, i + BULK_CHUNK);

    const result = await queue.addBulk(
      chunk.map((job) => ({
        name: 'send-email',
        data: toPayload(job),
        opts: {
          // jobId is the email_jobs primary key, so re-adding is a no-op.
          jobId: job.queueJobId,
          delay: Math.max(0, job.scheduledAt.getTime() - now),
        },
      })),
    );

    added += result.length;
  }

  await prisma.emailJob.updateMany({
    where: { id: { in: jobs.map((j) => j.id) }, status: 'SCHEDULED' },
    data: { status: 'QUEUED' },
  });

  logger.debug({ added }, 'enqueued delayed email jobs');
  return added;
}

export async function rescheduleEmailJob(
  emailJobId: string,
  runAt: Date,
): Promise<void> {
  const job = await prisma.emailJob.findUnique({ where: { id: emailJobId } });
  if (!job || job.status === 'SENT' || job.status === 'CANCELLED') return;

  await prisma.emailJob.update({
    where: { id: emailJobId },
    data: {
      scheduledAt: runAt,
      status: 'QUEUED',
      rescheduleCount: { increment: 1 },
      lockedAt: null,
    },
  });
}

export async function cancelQueuedJobs(emailJobIds: string[]): Promise<void> {
  const queue = getEmailQueue();
  await Promise.all(
    emailJobIds.map(async (id) => {
      try {
        const job = await queue.getJob(id);
        if (job) await job.remove();
      } catch (err) {
        logger.warn({ err, id }, 'could not remove queued job');
      }
    }),
  );
}
