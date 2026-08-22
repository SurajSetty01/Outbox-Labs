import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { planSchedule } from '../src/queue/plan';
import { createCampaign } from '../src/services/campaign.service';
import { ensureSendersForUser } from '../src/mailer/provision';
import { getEmailQueue, closeEmailQueue } from '../src/queue/queues';
import { redis } from '../src/lib/redis';
import { env, HOUR_MS } from '../src/config/env';

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const value = Number(process.argv[i + 1]);
  return Number.isFinite(value) ? value : fallback;
}

const COUNT = arg('count', 1_000);
const DELAY_SECONDS = arg('delay', 2);
const HOURLY = arg('hourly', env.MAX_EMAILS_PER_HOUR_PER_SENDER);
const PERSIST = process.argv.includes('--send');
const START_IN_MINUTES = arg('start-in', 0);

const fmt = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';

async function main() {
  const startAt = new Date(Date.now() + START_IN_MINUTES * 60_000);

  console.log('\n=== Plan simulation (no database writes) ===');
  console.log(
    `  ${COUNT.toLocaleString()} recipients | ${DELAY_SECONDS}s between sends | ` +
      `${HOURLY.toLocaleString()}/hour cap`,
  );

  const t0 = Date.now();
  const plan = planSchedule({
    startAt,
    count: COUNT,
    delayBetweenMs: DELAY_SECONDS * 1_000,
    hourlyLimit: HOURLY,
  });
  const planMs = Date.now() - t0;

  console.log(`  planned in ${planMs}ms`);
  console.log(`  first send : ${fmt(plan.firstAt)}`);
  console.log(`  last send  : ${fmt(plan.lastAt)}`);
  console.log(
    `  span       : ${((plan.lastAt.getTime() - plan.firstAt.getTime()) / HOUR_MS).toFixed(2)} hours ` +
      `across ${plan.windowCount} clock-hour window(s)`,
  );

  console.log('\n  Distribution per hour window:');
  for (const w of plan.perWindow.slice(0, 12)) {
    const bar = '#'.repeat(Math.round((w.count / Math.max(1, HOURLY)) * 40));
    console.log(`    ${fmt(w.windowStart)}  ${String(w.count).padStart(5)}  ${bar}`);
  }
  if (plan.perWindow.length > 12) {
    console.log(`    ... and ${plan.perWindow.length - 12} more windows`);
  }

  const overCap = plan.perWindow.filter((w) => w.count > HOURLY);
  let minGap = Number.POSITIVE_INFINITY;
  for (let i = 1; i < plan.slots.length; i++) {
    minGap = Math.min(minGap, plan.slots[i]!.getTime() - plan.slots[i - 1]!.getTime());
  }

  console.log('\n  Invariants:');
  console.log(
    `    no window exceeds the hourly cap : ${overCap.length === 0 ? 'PASS' : `FAIL (${overCap.length})`}`,
  );
  console.log(
    `    ordering is monotonic            : ${minGap >= 0 ? 'PASS' : 'FAIL'}`,
  );
  console.log(
    `    smallest gap between two sends   : ${(minGap / 1000).toFixed(1)}s ` +
      `(requested ${DELAY_SECONDS}s)`,
  );

  if (!PERSIST) {
    console.log('\n  (dry run - pass --send to actually persist and queue these)\n');
    return;
  }

  const user =
    (await prisma.user.findFirst({ orderBy: { createdAt: 'asc' } })) ??
    (await prisma.user.create({
      data: { email: 'loadtest@reachinbox.test', name: 'Load Test' },
    }));

  await ensureSendersForUser(user.id);

  console.log(`\n=== Scheduling for real as ${user.email} ===`);
  const t1 = Date.now();
  const result = await createCampaign({
    userId: user.id,
    subject: `Load test ${new Date().toISOString()}`,
    bodyHtml: '<p>Hi {{name}}, this is a load-test message.</p>',
    recipients: Array.from({ length: COUNT }, (_, i) => ({
      email: `load-${Date.now()}-${i}@example.com`,
      name: `Lead ${i + 1}`,
    })),
    delayBetweenSeconds: DELAY_SECONDS,
    hourlyLimit: HOURLY,
    startAt: startAt.toISOString(),
  });

  console.log(`  persisted + enqueued ${COUNT.toLocaleString()} jobs in ${Date.now() - t1}ms`);
  console.log(`  campaign : ${result.campaign.id}`);
  console.log(`  window   : ${fmt(result.firstScheduledAt)} -> ${fmt(result.lastScheduledAt)}`);

  const counts = await getEmailQueue().getJobCounts('waiting', 'active', 'delayed', 'completed');
  console.log(`  queue    : ${JSON.stringify(counts)}\n`);

  await closeEmailQueue();
}

async function shutdown(code: number): Promise<never> {
  await prisma.$disconnect().catch(() => undefined);
  redis.disconnect();
  process.exit(code);
}

main().then(
  () => shutdown(0),
  (err) => {
    console.error(err);
    return shutdown(1);
  },
);
