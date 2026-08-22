import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { getEmailQueue, closeEmailQueue } from '../src/queue/queues';
import { redis } from '../src/lib/redis';

async function main() {
  if (!process.argv.includes('--yes')) {
    console.log(
      '\nThis deletes every campaign, email job and sender (user logins are kept).\n' +
        'Re-run with --yes to confirm:\n\n  npm run reset:demo -- --yes\n',
    );
    return;
  }

  const queue = getEmailQueue();
  await queue.obliterate({ force: true });

  const jobs = await prisma.emailJob.deleteMany({});
  const campaigns = await prisma.campaign.deleteMany({});
  const senders = await prisma.sender.deleteMany({});
  const keys = await prisma.idempotencyRecord.deleteMany({});

  const rlKeys = await redis.keys('rl:*');
  if (rlKeys.length) await redis.del(...rlKeys);

  console.log('reset complete:', {
    emailJobs: jobs.count,
    campaigns: campaigns.count,
    senders: senders.count,
    idempotencyKeys: keys.count,
    rateLimitCounters: rlKeys.length,
  });

  await closeEmailQueue();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => undefined);
    redis.disconnect();
    process.exit(process.exitCode ?? 0);
  });
