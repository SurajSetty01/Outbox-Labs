import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { configuredSenders, ensureSendersForUser } from '../src/mailer/provision';

function strArg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

const EMAIL = strArg('email');
const REPLACE = process.argv.includes('--replace');

const isEthereal = (host: string) => host.includes('ethereal') || host === 'stream';

async function revertToEthereal(userId: string, email: string) {
  const all = await prisma.sender.findMany({ where: { userId } });

  const realOnes = all.filter((s) => !isEthereal(s.smtpHost));
  const etherealOnes = all.filter((s) => isEthereal(s.smtpHost));

  if (realOnes.length) {
    await prisma.sender.updateMany({
      where: { id: { in: realOnes.map((s) => s.id) } },
      data: { isActive: false },
    });
    console.log(`  disabled ${realOnes.length} real SMTP sender(s)`);
  }

  if (etherealOnes.length) {
    await prisma.sender.updateMany({
      where: { id: { in: etherealOnes.map((s) => s.id) } },
      data: { isActive: true },
    });
    console.log(`  re-enabled ${etherealOnes.length} existing Ethereal sender(s)`);
  }

  const active = await ensureSendersForUser(userId);
  if (!etherealOnes.length) console.log(`  provisioned ${active.length} fresh Ethereal mailbox(es)`);

  console.log(`\nActive pool for ${email}:`);
  for (const s of active) console.log(`  ${s.fromEmail.padEnd(34)} ${s.smtpHost}`);
  console.log();
}

async function main() {
  const seeds = configuredSenders();

  const user = EMAIL
    ? await prisma.user.findUnique({ where: { email: EMAIL.toLowerCase() } })
    : await prisma.user.findFirst({ orderBy: { createdAt: 'desc' } });

  if (!user) {
    console.error(EMAIL ? `\nNo account with email ${EMAIL}\n` : '\nNo users yet.\n');
    process.exitCode = 1;
    return;
  }

  if (!seeds.length) {
    console.log(`\nSMTP_SENDERS is empty — reverting ${user.email} to the Ethereal pool\n`);
    await revertToEthereal(user.id, user.email);
    return;
  }

  console.log(`\nSyncing ${seeds.length} sender(s) onto ${user.email}\n`);

  for (const seed of seeds) {
    const existing = await prisma.sender.findUnique({
      where: { userId_fromEmail: { userId: user.id, fromEmail: seed.fromEmail } },
    });

    if (existing) {
      await prisma.sender.update({
        where: { id: existing.id },
        data: { ...seed, isActive: true },
      });
      console.log(`  updated  ${seed.fromEmail}  (${seed.smtpHost}:${seed.smtpPort})`);
    } else {
      await prisma.sender.create({ data: { ...seed, userId: user.id } });
      console.log(`  created  ${seed.fromEmail}  (${seed.smtpHost}:${seed.smtpPort})`);
    }
  }

  if (REPLACE) {
    const keep = seeds.map((s) => s.fromEmail);
    const disabled = await prisma.sender.updateMany({
      where: { userId: user.id, fromEmail: { notIn: keep }, isActive: true },
      data: { isActive: false },
    });
    if (disabled.count) {
      console.log(`\n  deactivated ${disabled.count} sender(s) not in SMTP_SENDERS`);
    }
  }

  const active = await prisma.sender.findMany({
    where: { userId: user.id, isActive: true },
    select: { fromEmail: true, smtpHost: true, hourlyLimit: true },
    orderBy: { createdAt: 'asc' },
  });

  console.log(`\nActive pool for ${user.email}:`);
  for (const s of active) {
    console.log(`  ${s.fromEmail.padEnd(34)} ${s.smtpHost}   limit=${s.hourlyLimit ?? 'default'}`);
  }
  console.log(
    REPLACE ? '' : '\n(Ethereal senders left in place — re-run with --replace to disable them.)',
  );
  console.log();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => undefined);
    process.exit(process.exitCode ?? 0);
  });
