import type { Sender } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { logger } from '../lib/logger';

export interface SenderSeed {
  fromName: string;
  fromEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  hourlyLimit?: number;
}

interface SenderSpec {
  user: string;
  pass: string;
  from?: string;
  name?: string;
  host?: string;
  port?: number;
  secure?: boolean;
  hourlyLimit?: number;
}

const normaliseSpec = (spec: SenderSpec): SenderSeed => {
  const user = spec.user?.trim();
  const pass = spec.pass;
  if (!user || !pass) throw new Error('SMTP_SENDERS entry needs both "user" and "pass"');

  const from = (spec.from ?? user).trim();
  const port = spec.port ?? env.SMTP_PORT;

  return {
    fromName: spec.name?.trim() || from.split('@')[0]!,
    fromEmail: from,
    smtpHost: spec.host?.trim() || env.SMTP_HOST,
    smtpPort: port,
    smtpSecure: spec.secure ?? (port === 465 ? true : env.SMTP_SECURE),
    smtpUser: user,
    smtpPass: pass,
    ...(spec.hourlyLimit ? { hourlyLimit: spec.hourlyLimit } : {}),
  };
};

function parseConfiguredSenders(): SenderSeed[] {
  const raw = env.SMTP_SENDERS.trim();
  if (!raw) return [];

  if (raw.startsWith('[') || raw.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new Error(
        `SMTP_SENDERS looks like JSON but failed to parse: ${(err as Error).message}`,
      );
    }
    const list = (Array.isArray(parsed) ? parsed : [parsed]) as SenderSpec[];
    if (!list.length) throw new Error('SMTP_SENDERS JSON array is empty');
    return list.map(normaliseSpec);
  }

  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [user, pass, from, ...nameParts] = entry.split(':');
      if (!user || !pass) {
        throw new Error(
          `Malformed SMTP_SENDERS entry: "${entry}". ` +
            'Expected user:pass:from@addr:Name — or use the JSON form if the password contains ":" or ",".',
        );
      }
      return normaliseSpec({
        user,
        pass,
        from: from || user,
        name: nameParts.join(':'),
      });
    });
}

export const configuredSenders = parseConfiguredSenders;

interface EtherealAccount {
  user: string;
  pass: string;
  smtp: { host: string; port: number; secure: boolean };
}

// nodemailer.createTestAccount() memoises, so ask the API directly for each box.
async function createEtherealSender(index: number): Promise<SenderSeed> {
  const response = await fetch('https://api.nodemailer.com/user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestor: 'reachinbox-scheduler', version: '1.0.0' }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`Ethereal responded ${response.status} ${response.statusText}`);
  }

  const account = (await response.json()) as EtherealAccount;
  if (!account?.user || !account?.pass) throw new Error('Ethereal returned an empty account');

  return {
    fromName: `ReachInbox Sender ${index + 1}`,
    fromEmail: account.user,
    smtpHost: account.smtp?.host ?? env.SMTP_HOST,
    smtpPort: account.smtp?.port ?? env.SMTP_PORT,
    smtpSecure: account.smtp?.secure ?? env.SMTP_SECURE,
    smtpUser: account.user,
    smtpPass: account.pass,
  };
}

function localStreamSender(index: number): SenderSeed {
  return {
    fromName: `Local Sender ${index + 1}`,
    fromEmail: `sender${index + 1}@local.test`,
    smtpHost: 'stream',
    smtpPort: 0,
    smtpSecure: false,
    smtpUser: 'local',
    smtpPass: 'local',
  };
}

async function buildSeeds(count: number): Promise<SenderSeed[]> {
  const configured = parseConfiguredSenders();
  if (configured.length) {
    logger.info({ count: configured.length }, 'using SMTP senders from SMTP_SENDERS');
    return configured;
  }

  if (!env.ETHEREAL_AUTO_PROVISION) return [];

  const seeds: SenderSeed[] = [];
  for (let i = 0; i < count; i++) {
    try {
      seeds.push(await createEtherealSender(i));
      logger.info({ index: i }, 'provisioned Ethereal mailbox');
    } catch (err) {
      logger.warn(
        { err, index: i },
        'could not reach Ethereal — falling back to a local stream sender',
      );
      seeds.push(localStreamSender(i));
    }
  }
  return seeds;
}

export async function ensureSendersForUser(userId: string): Promise<Sender[]> {
  const existing = await prisma.sender.findMany({
    where: { userId, isActive: true },
    orderBy: { createdAt: 'asc' },
  });
  if (existing.length) return existing;

  const seeds = await buildSeeds(env.ETHEREAL_SENDER_COUNT);
  if (!seeds.length) {
    logger.warn({ userId }, 'no senders provisioned — set SMTP_SENDERS or enable auto-provision');
    return [];
  }

  await prisma.sender.createMany({
    data: seeds.map((s) => ({ ...s, userId })),
    skipDuplicates: true,
  });

  return prisma.sender.findMany({
    where: { userId, isActive: true },
    orderBy: { createdAt: 'asc' },
  });
}
