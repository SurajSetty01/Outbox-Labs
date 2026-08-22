import { HOUR_MS } from '../config/env';

export interface PlanInput {
  startAt: Date;
  count: number;
  delayBetweenMs: number;
  hourlyLimit: number;
}

export interface PlanSummary {
  slots: Date[];
  firstAt: Date;
  lastAt: Date;
  windowCount: number;
  perWindow: { windowStart: Date; count: number }[];
}

export function planSchedule({
  startAt,
  count,
  delayBetweenMs,
  hourlyLimit,
}: PlanInput): PlanSummary {
  if (count <= 0) throw new Error('planSchedule: count must be positive');
  if (hourlyLimit <= 0) throw new Error('planSchedule: hourlyLimit must be positive');

  const base = startAt.getTime();
  const delay = Math.max(0, delayBetweenMs);
  const slots: number[] = new Array(count);
  const windowCounts = new Map<number, number>();

  let cursor = base;

  for (let i = 0; i < count; i++) {
    let t = Math.max(cursor, base + i * delay);
    // Windows are clock-aligned to match the runtime counters in rateLimiter.

    for (;;) {
      const w = Math.floor(t / HOUR_MS);
      const used = windowCounts.get(w) ?? 0;
      if (used < hourlyLimit) {
        windowCounts.set(w, used + 1);
        break;
      }
      t = (w + 1) * HOUR_MS;
    }

    slots[i] = t;
    cursor = t + delay;
  }

  const perWindow = [...windowCounts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([w, c]) => ({ windowStart: new Date(w * HOUR_MS), count: c }));

  return {
    slots: slots.map((t) => new Date(t)),
    firstAt: new Date(slots[0]!),
    lastAt: new Date(slots[count - 1]!),
    windowCount: windowCounts.size,
    perWindow,
  };
}

export function orderPreservingBackoff(retryAfterMs: number, sequence: number): number {
  const ORDER_STEP_MS = 25;
  const SPREAD = 64;
  return retryAfterMs + (sequence % SPREAD) * ORDER_STEP_MS;
}
