import IORedis, { type Redis } from 'ioredis';
import { env } from '../config/env';
import { logger } from './logger';

export function createRedis(role: string): Redis {
  // BullMQ requires maxRetriesPerRequest: null on connections it owns.
  const client = new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: false,
  });

  client.on('error', (err) => logger.error({ err, role }, 'redis connection error'));
  client.on('connect', () => logger.debug({ role }, 'redis connected'));
  return client;
}

export const redis = createRedis('app');
