import type { Redis } from 'ioredis';
import { redis } from '../lib/redis';
import { env, HOUR_MS } from '../config/env';

// Check and consume in one atomic step so concurrent workers cannot overshoot.
const ACQUIRE_LUA = `
local now         = tonumber(ARGV[1])
local senderLimit = tonumber(ARGV[2])
local globalLimit = tonumber(ARGV[3])
local minGap      = tonumber(ARGV[4])
local windowEnd   = tonumber(ARGV[5])
local ttl         = tonumber(ARGV[6])

-- 1. minimum spacing between sends for this sender
if minGap > 0 then
  local last = tonumber(redis.call('GET', KEYS[3]) or '0')
  if last > 0 then
    local elapsed = now - last
    if elapsed < minGap then
      return { 0, minGap - elapsed, 'min_gap' }
    end
  end
end

-- 2. per-sender hourly ceiling
local senderCount = tonumber(redis.call('GET', KEYS[1]) or '0')
if senderCount >= senderLimit then
  return { 0, windowEnd - now, 'sender_hourly_limit' }
end

-- 3. global hourly ceiling
local globalCount = tonumber(redis.call('GET', KEYS[2]) or '0')
if globalCount >= globalLimit then
  return { 0, windowEnd - now, 'global_hourly_limit' }
end

-- consume one slot from every budget
redis.call('INCR', KEYS[1])
redis.call('EXPIRE', KEYS[1], ttl)
redis.call('INCR', KEYS[2])
redis.call('EXPIRE', KEYS[2], ttl)
redis.call('SET', KEYS[3], now, 'PX', ttl * 1000)

return { 1, 0, 'ok' }
`;

export type AcquireReason = 'ok' | 'min_gap' | 'sender_hourly_limit' | 'global_hourly_limit';

export interface AcquireResult {
  allowed: boolean;
  retryAfterMs: number;
  reason: AcquireReason;
}

declare module 'ioredis' {
  interface RedisCommander<Context> {
    acquireSendSlot(
      senderKey: string,
      globalKey: string,
      lastSendKey: string,
      now: string,
      senderLimit: string,
      globalLimit: string,
      minGap: string,
      windowEnd: string,
      ttl: string,
    ): Promise<[number, number, string]>;
  }
}

let defined = false;
function ensureScript(client: Redis) {
  if (defined) return;
  client.defineCommand('acquireSendSlot', { numberOfKeys: 3, lua: ACQUIRE_LUA });
  defined = true;
}

export const hourWindowStart = (at: number) => Math.floor(at / HOUR_MS) * HOUR_MS;
export const hourWindowEnd = (at: number) => hourWindowStart(at) + HOUR_MS;
export const hourWindowKey = (at: number) => Math.floor(at / HOUR_MS);

const senderCounterKey = (senderId: string, at: number) =>
  `rl:sender:${senderId}:${hourWindowKey(at)}`;
const globalCounterKey = (at: number) => `rl:global:${hourWindowKey(at)}`;
const lastSendKey = (senderId: string) => `rl:last:${senderId}`;

export interface AcquireOptions {
  senderId: string;
  senderHourlyLimit?: number | null;
  campaignHourlyLimit?: number | null;
  minDelayMs?: number;
  now?: number;
  client?: Redis;
}

export async function acquireSendSlot(opts: AcquireOptions): Promise<AcquireResult> {
  const client = opts.client ?? redis;
  ensureScript(client);

  const now = opts.now ?? Date.now();
  const minGap = opts.minDelayMs ?? env.MIN_DELAY_BETWEEN_EMAILS_MS;

  const senderLimit = Math.min(
    opts.senderHourlyLimit ?? env.MAX_EMAILS_PER_HOUR_PER_SENDER,
    opts.campaignHourlyLimit ?? Number.MAX_SAFE_INTEGER,
  );

  const [allowed, retryAfterMs, reason] = await client.acquireSendSlot(
    senderCounterKey(opts.senderId, now),
    globalCounterKey(now),
    lastSendKey(opts.senderId),
    String(now),
    String(senderLimit),
    String(env.MAX_EMAILS_PER_HOUR_GLOBAL),
    String(minGap),
    String(hourWindowEnd(now)),
    String(2 * 3600),
  );

  return {
    allowed: allowed === 1,
    retryAfterMs: Math.max(0, Number(retryAfterMs)),
    reason: reason as AcquireReason,
  };
}

export async function readUsage(senderIds: string[], now = Date.now()) {
  const client = redis;
  const keys = [globalCounterKey(now), ...senderIds.map((id) => senderCounterKey(id, now))];
  const values = keys.length ? await client.mget(keys) : [];
  const bySender: Record<string, number> = {};
  senderIds.forEach((id, i) => {
    bySender[id] = Number(values[i + 1] ?? 0);
  });
  return {
    windowStart: new Date(hourWindowStart(now)).toISOString(),
    windowEnd: new Date(hourWindowEnd(now)).toISOString(),
    global: Number(values[0] ?? 0),
    globalLimit: env.MAX_EMAILS_PER_HOUR_GLOBAL,
    perSenderLimit: env.MAX_EMAILS_PER_HOUR_PER_SENDER,
    bySender,
  };
}
