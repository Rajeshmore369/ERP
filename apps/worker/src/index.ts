import { Worker, Queue } from 'bullmq';
import { Redis } from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
export const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

// Define Queues
export const pdfQueue = new Queue('pdf-generation', { connection });
export const importQueue = new Queue('import-job', { connection });
export const exportQueue = new Queue('export-job', { connection });
export const messagingQueue = new Queue('messaging-dispatch', { connection });
export const webhookQueue = new Queue('webhook-dispatch', { connection });
export const reportQueue = new Queue('scheduled-reports', { connection });

// Initialize Workers
export function startWorkers() {
  console.log('Starting BullMQ workers on Redis:', redisUrl);

  const pdfWorker = new Worker(
    'pdf-generation',
    async (job) => {
      console.log(`[PDF Worker] Processing job ${job.id} for document template ${job.data?.templateId}`);
      return { status: 'completed', pdfUrl: `/files/rendered_${job.id}.pdf` };
    },
    { connection }
  );

  const importWorker = new Worker(
    'import-job',
    async (job) => {
      console.log(`[Import Worker] Processing import job ${job.id} entity ${job.data?.entity}`);
      return { status: 'completed', importedRows: job.data?.rowCount || 0 };
    },
    { connection }
  );

  const exportWorker = new Worker(
    'export-job',
    async (job) => {
      console.log(`[Export Worker] Processing export job ${job.id}`);
      return { status: 'completed', downloadUrl: `/exports/export_${job.id}.csv` };
    },
    { connection }
  );

  const messagingWorker = new Worker(
    'messaging-dispatch',
    async (job) => {
      console.log(`[Messaging Worker] Dispatching message ${job.id} via ${job.data?.channel}`);
      return { status: 'sent', messageId: job.id };
    },
    { connection }
  );

  const webhookWorker = new Worker(
    'webhook-dispatch',
    async (job) => {
      console.log(`[Webhook Worker] Dispatching webhook ${job.id} to ${job.data?.url}`);
      return { status: 'delivered', code: 200 };
    },
    { connection }
  );

  const reportWorker = new Worker(
    'scheduled-reports',
    async (job) => {
      console.log(`[Report Worker] Running scheduled report ${job.id}`);
      return { status: 'emailed' };
    },
    { connection }
  );

  return {
    pdfWorker,
    importWorker,
    exportWorker,
    messagingWorker,
    webhookWorker,
    reportWorker,
  };
}

if (process.argv[1]?.includes('index')) {
  startWorkers();
}
