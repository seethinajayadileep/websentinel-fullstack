import { config } from './config.js';
import { buildServer } from './server.js';
import { startScheduler } from './monitor/scheduler.js';
import { refreshOpenPhish } from './analyzers/threatIntel.js';
import { prisma } from './storage/db.js';

const app = await buildServer();
await app.listen({ port: config.port, host: config.host });
if (config.enableMonitorScheduler) startScheduler((m) => app.log.info(m));
refreshOpenPhish().catch((e) => app.log.warn(`OpenPhish feed not loaded: ${e.message}`));
setInterval(() => refreshOpenPhish().catch(() => {}), 3600_000).unref();
if (!config.openaiKey || !config.enableAi) app.log.warn('AI content scan disabled (no key or ENABLE_AI=false): rules-only scoring.');

const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
