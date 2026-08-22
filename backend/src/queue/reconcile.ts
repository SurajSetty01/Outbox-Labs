import { getEmailQueue } from './queues';
import { enqueueEmailJobs } from './scheduler';
import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';

const PAGE_SIZE = 1_000;
// A PROCESSING row older than this belonged to a worker that died mid-send.
const STALE_LOCK_MS = 5 * 60_000;

export interface ReconcileReport {
  scanned: number;
  reQueued: number;
  staleReclaimed: number;
  overdue: number;
  durationMs: number;
}

export async function reconcileSchedule(): Promise<ReconcileReport> {
  const startedAt = Date.now();
  const queue = getEmailQueue();

  const staleReclaimed = await prisma.emailJob.updateMany({
    where: {
      status: 'PROCESSING',
      lockedAt: { lt: new Date(startedAt - STALE_LOCK_MS) },
    },
    data: { status: 'SCHEDULED', lockedAt: null },
  });

  let cursor: string | undefined;
  let scanned = 0;
  let reQueued = 0;
  let overdue = 0;

  for (;;) {
    const page = await prisma.emailJob.findMany({
      where: {
        status: { in: ['SCHEDULED', 'QUEUED'] },
        campaign: { status: { notIn: ['CANCELLED', 'COMPLETED'] } },
      },
      orderBy: { id: 'asc' },
      take: PAGE_SIZE,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });

    if (!page.length) break;
    scanned += page.length;
    cursor = page[page.length - 1]!.id;

    const present = await Promise.all(
      page.map(async (job) => ((await queue.getJob(job.queueJobId)) ? job.id : null)),
    );
    const live = new Set(present.filter((v): v is string => v !== null));

    const missing = page.filter((job) => !live.has(job.id));
    if (missing.length) {
      overdue += missing.filter((j) => j.scheduledAt.getTime() <= startedAt).length;
      reQueued += await enqueueEmailJobs(missing, startedAt);
    }

    if (page.length < PAGE_SIZE) break;
  }

  const report: ReconcileReport = {
    scanned,
    reQueued,
    staleReclaimed: staleReclaimed.count,
    overdue,
    durationMs: Date.now() - startedAt,
  };

  logger.info(report, 'schedule reconciliation complete');
  return report;
}
