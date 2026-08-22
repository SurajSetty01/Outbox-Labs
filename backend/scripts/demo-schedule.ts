import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { createCampaign } from '../src/services/campaign.service';
import { ensureSendersForUser } from '../src/mailer/provision';
import { closeEmailQueue } from '../src/queue/queues';
import { redis } from '../src/lib/redis';

function numArg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = Number(process.argv[i + 1]);
  return Number.isFinite(v) ? v : fallback;
}

function strArg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

const SECONDS_FROM_NOW = numArg('in', 120);
const COUNT = numArg('count', 3);
const GAP_SECONDS = numArg('gap', 20);
const EMAIL = strArg('email');

const clock = (d: Date) => d.toTimeString().slice(0, 8);

async function main() {
  const user = EMAIL
    ? await prisma.user.findUnique({ where: { email: EMAIL.toLowerCase() } })
    : ((await prisma.user.findFirst({
        where: { googleId: { not: null } },
        orderBy: { createdAt: 'desc' },
      })) ?? (await prisma.user.findFirst({ orderBy: { createdAt: 'desc' } })));

  if (!user) {
    console.error(
      EMAIL ? `No user with email ${EMAIL}` : 'No users yet — sign in through the app first.',
    );
    process.exitCode = 1;
    return;
  }

  console.log(`\n>>> Target account: ${user.email} <<<`);

  await ensureSendersForUser(user.id);

  const startAt = new Date(Date.now() + SECONDS_FROM_NOW * 1_000);

  const result = await createCampaign({
    userId: user.id,
    subject: 'Restart survival test',
    bodyHtml:
      '<p>Hi {{name}},</p><p>This email was scheduled <b>before</b> the server was ' +
      'restarted and Redis was wiped. It still arrived at its original time.</p>',
    recipients: Array.from({ length: COUNT }, (_, i) => ({
      email: `restart-${i + 1}@example.com`,
      name: `Restart Test ${i + 1}`,
    })),
    delayBetweenSeconds: GAP_SECONDS,
    startAt: startAt.toISOString(),
  });

  console.log(`\nScheduled ${COUNT} emails for ${user.email}\n`);
  const rows = await prisma.emailJob.findMany({
    where: { campaignId: result.campaign.id },
    orderBy: { sequence: 'asc' },
    select: { recipientEmail: true, scheduledAt: true },
  });
  for (const r of rows) {
    console.log(`  ${r.recipientEmail.padEnd(24)} -> ${clock(r.scheduledAt)} (local)`);
  }

  console.log(`\n  Now: ${clock(new Date())}  |  first send in ${SECONDS_FROM_NOW}s`);
  console.log('\nNext, on camera:');
  console.log('  1. docker exec reachinbox-redis redis-cli ZCARD bull:email-send:delayed');
  console.log('  2. stop the backend (Ctrl-C)');
  console.log('  3. docker exec reachinbox-redis redis-cli FLUSHALL');
  console.log('  4. npm run dev        <- watch the reconciliation report');
  console.log('  5. wait — the emails still fire at the times above\n');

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
