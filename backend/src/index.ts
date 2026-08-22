import type { Server } from 'node:http';
import type { Worker } from 'bullmq';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { reconcileSchedule } from './queue/reconcile';
import { closeEmailQueue } from './queue/queues';
import { createEmailWorker } from './worker/emailWorker';
import { closeTransports } from './mailer/transport';

async function main() {
  const app = createApp();

  await reconcileSchedule();

  let worker: Worker | undefined;
  if (env.RUN_WORKER_INLINE) {
    worker = createEmailWorker();
  } else {
    logger.info('RUN_WORKER_INLINE=false - start the worker separately with `npm run dev:worker`');
  }

  const server: Server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV, frontend: env.FRONTEND_URL },
      'API listening',
    );
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');

    server.close();

    try {
      if (worker) await worker.close();
      await closeEmailQueue();
      await closeTransports();
      await prisma.$disconnect();
    } catch (err) {
      logger.error({ err }, 'error during shutdown');
    }

    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) =>
    logger.error({ reason }, 'unhandled promise rejection'),
  );
}

main().catch((err) => {
  logger.fatal({ err }, 'failed to start API');
  process.exit(1);
});
