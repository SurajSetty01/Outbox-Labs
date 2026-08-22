import { Queue, type JobsOptions } from 'bullmq';
import { createRedis } from '../lib/redis';
import { env } from '../config/env';

export const EMAIL_QUEUE_NAME = 'email-send';

export interface EmailJobPayload {
  emailJobId: string;
  campaignId: string;
  senderId: string;
  userId: string;
  sequence: number;
}

export const defaultJobOptions: JobsOptions = {
  attempts: env.JOB_MAX_ATTEMPTS,
  backoff: { type: 'exponential', delay: env.JOB_BACKOFF_MS },
  removeOnComplete: { age: 24 * 3600, count: 5_000 },
  removeOnFail: { age: 7 * 24 * 3600, count: 5_000 },
};

let queue: Queue<EmailJobPayload> | undefined;

export function getEmailQueue(): Queue<EmailJobPayload> {
  if (!queue) {
    queue = new Queue<EmailJobPayload>(EMAIL_QUEUE_NAME, {
      connection: createRedis('queue'),
      defaultJobOptions,
    });
  }
  return queue;
}

export async function closeEmailQueue(): Promise<void> {
  if (queue) {
    await queue.close();
    queue = undefined;
  }
}
