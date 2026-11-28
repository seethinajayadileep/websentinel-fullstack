import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { runScan, ScanRejected, type ScanResult } from '../scan.js';
import { scansRepo, monitorsRepo, prisma } from '../storage/db.js';
import { renderReport } from '../report/pdf.js';
import { parseUserUrl, GuardError } from '../guard/url.js';
import { runMonitor } from '../monitor/scheduler.js';
import { config } from '../config.js';

const ScanBody = z.object({
  url: z.string().min(1).max(config.maxUrlLength),
  /** Set to false for a rules-only scan (no OpenAI call). Default: use server ENABLE_AI. */
  ai: z.boolean().optional(),
});
const HistoryQuery = z.object({ limit: z.coerce.number().int().min(1).max(200).default(20) });
const MonitorBody = z.object({
  url: z.string().min(1).max(config.maxUrlLength),
  intervalHours: z.coerce.number().int().min(1).max(24 * 30).default(24),
  email: z.string().email().optional(),
});
const IdParam = z.object({ id: z.string().min(1).max(64) });

export async function apiRoutes(app: FastifyInstance) {
  app.get('/api/health', async () => {
    let db = 'ok';
    try {
      await prisma.$queryRawUnsafe('SELECT 1');
    } catch {
      db = 'error';
    }
    return {
      status: 'ok',
      service: 'websentinel-backend',
      version: '0.1.0',
      time: new Date().toISOString(),
      db,
      features: {
        ai: !!(config.openaiKey && config.enableAi),
        aiModel: config.openaiModel,
        safeBrowsing: !!config.safeBrowsingKey,
        urlhaus: !!config.urlhausKey,
        openphish: config.enableOpenphish,
        phishtank: !!config.phishtankKey,
        screenshot: config.enableScreenshot,
        monitorScheduler: config.enableMonitorScheduler,
        email: !!config.smtp.host,
      },
    };
  });

  app.post('/api/scan', async (req, reply) => {
    const body = ScanBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request', message: 'Body must be {"url": "<website address>"}', issues: body.error.issues });
    try {
      const result = await runScan(body.data.url, { enableAi: body.data.ai });
      const row = await scansRepo.create({ url: result.url, finalUrl: result.finalUrl, host: result.host, score: result.score, band: result.band, result });
      result.id = row.id;
      return reply.send(result);
    } catch (e) {
      if (e instanceof ScanRejected) return reply.code(e.status).send({ error: e.code, message: e.message, blocked: e.status === 400, ...(e.partial ? { partial: e.partial } : {}) });
      req.log.error(e);
      return reply.code(500).send({ error: 'scan_failed', message: 'The scan failed unexpectedly. Please try again.' });
    }
  });

  app.get('/api/scan/:id', async (req, reply) => {
    const p = IdParam.safeParse(req.params);
    if (!p.success) return reply.code(400).send({ error: 'invalid_id' });
    const row = await scansRepo.get(p.data.id);
    if (!row) return reply.code(404).send({ error: 'not_found' });
    return { ...(row.result as ScanResult), id: row.id };
  });

  app.get('/api/scan/:id/report.pdf', async (req, reply) => {
    const p = IdParam.safeParse(req.params);
    if (!p.success) return reply.code(400).send({ error: 'invalid_id' });
    const row = await scansRepo.get(p.data.id);
    if (!row) return reply.code(404).send({ error: 'not_found' });
    const pdf = await renderReport({ ...(row.result as ScanResult), id: row.id });
    const safeHost = row.host.replace(/[^a-z0-9.-]/gi, '_');
    return reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', `attachment; filename="WebSentinel_${safeHost}_${row.id}.pdf"`)
      .send(pdf);
  });

  app.get('/api/history', async (req, reply) => {
    const q = HistoryQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid_query', issues: q.error.issues });
    return { items: await scansRepo.history(q.data.limit) };
  });

  app.post('/api/monitor', async (req, reply) => {
    const b = MonitorBody.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'invalid_request', issues: b.error.issues });
    let v;
    try {
      v = parseUserUrl(b.data.url);
    } catch (e) {
      if (e instanceof GuardError) return reply.code(400).send({ error: e.code, message: e.message });
      throw e;
    }
    const m = await monitorsRepo.create({ url: v.url.href, host: v.host, intervalHours: b.data.intervalHours, email: b.data.email });
    // first baseline scan in the background
    void runMonitor(m.id, (msg) => req.log.info(msg));
    return reply.code(201).send(m);
  });

  app.get('/api/monitor', async () => ({ items: await monitorsRepo.list() }));

  app.delete('/api/monitor/:id', async (req, reply) => {
    const p = IdParam.safeParse(req.params);
    if (!p.success) return reply.code(400).send({ error: 'invalid_id' });
    const ok = await monitorsRepo.remove(p.data.id);
    return ok ? reply.code(204).send() : reply.code(404).send({ error: 'not_found' });
  });
}
