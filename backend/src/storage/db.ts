import { PrismaClient } from '@prisma/client';

/**
 * Repository layer over Prisma. Default provider is SQLite (file:./dev.db);
 * switch prisma/schema.prisma to "postgresql" for production (see README).
 */
export const prisma = new PrismaClient();

export interface StoredScanSummary {
  id: string;
  url: string;
  host: string;
  score: number;
  band: string;
  createdAt: Date;
}

export const scansRepo = {
  async create(input: { url: string; finalUrl: string | null; host: string; score: number; band: string; result: unknown; monitorId?: string }) {
    return prisma.scan.create({
      data: { url: input.url, finalUrl: input.finalUrl, host: input.host, score: input.score, band: input.band, resultJson: JSON.stringify(input.result), monitorId: input.monitorId },
    });
  },
  async get(id: string) {
    const row = await prisma.scan.findUnique({ where: { id } });
    if (!row) return null;
    return { ...row, result: JSON.parse(row.resultJson) };
  },
  async history(limit = 20): Promise<StoredScanSummary[]> {
    return prisma.scan.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(1, limit), 200),
      select: { id: true, url: true, host: true, score: true, band: true, createdAt: true },
    });
  },
};

export const monitorsRepo = {
  create(input: { url: string; host: string; intervalHours: number; email?: string | null }) {
    return prisma.monitor.create({ data: { ...input, email: input.email ?? null, nextRunAt: new Date() } });
  },
  list() {
    return prisma.monitor.findMany({ orderBy: { createdAt: 'desc' }, include: { alerts: { orderBy: { createdAt: 'desc' }, take: 5 } } });
  },
  get(id: string) {
    return prisma.monitor.findUnique({ where: { id } });
  },
  due(now = new Date()) {
    return prisma.monitor.findMany({ where: { active: true, nextRunAt: { lte: now } }, take: 20 });
  },
  update(id: string, data: Parameters<typeof prisma.monitor.update>[0]['data']) {
    return prisma.monitor.update({ where: { id }, data });
  },
  async remove(id: string) {
    const m = await prisma.monitor.findUnique({ where: { id } });
    if (!m) return false;
    await prisma.monitor.delete({ where: { id } });
    return true;
  },
  addAlert(input: { monitorId: string; scanId?: string; kind: string; message: string; detail: unknown; emailed?: boolean }) {
    return prisma.alert.create({ data: { ...input, detail: JSON.stringify(input.detail ?? {}), emailed: input.emailed ?? false } });
  },
};
