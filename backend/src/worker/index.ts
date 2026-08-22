import { createEmailWorker } from './emailWorker';
import { reconcileSchedule } from '../queue/reconcile';
import { closeEmailQueue } from '../queue/queues';
import { closeTransports } from '../mailer/transport';
import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';

async function main() {
  logger.info('starting standalone email worker');

  await reconcileSchedule();
  const worker = createEmailWorker();

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'shutting down worker');
    try {
      await worker.close();
      await closeEmailQueue();
      await closeTransports();
      await prisma.$disconnect();
    } catch (err) {
      logger.error({ err }, 'error during worker shutdown');
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'worker failed to start');
  process.exit(1);
});
