import cron from 'node-cron';
import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { runScan, type ScanResult } from '../scan.js';
import { monitorsRepo, scansRepo } from '../storage/db.js';
import { errMsg } from '../lib/util.js';

export interface ChangeAlert {
  kind: 'cert_change' | 'dns_change' | 'score_jump' | 'band_change';
  message: string;
  detail: Record<string, unknown>;
}

/** Compare two scans of the same site and list meaningful changes. */
export function diffScans(prev: ScanResult, cur: ScanResult): ChangeAlert[] {
  const out: ChangeAlert[] = [];
  const pt = prev.modules.tls?.data ?? {};
  const ct = cur.modules.tls?.data ?? {};
  if (pt.fingerprint256 && ct.fingerprint256 && pt.fingerprint256 !== ct.fingerprint256)
    out.push({ kind: 'cert_change', message: `Certificate changed (issuer ${pt.issuerOrg ?? pt.issuer} -> ${ct.issuerOrg ?? ct.issuer}).`, detail: { before: pt.fingerprint256, after: ct.fingerprint256 } });
  const pd = prev.modules.dns?.data ?? {};
  const cd = cur.modules.dns?.data ?? {};
  const set = (a?: string[]) => [...(a ?? [])].sort().join(',');
  if (set(pd.a) !== set(cd.a) || set(pd.ns) !== set(cd.ns))
    out.push({ kind: 'dns_change', message: 'DNS records changed (A or NS).', detail: { a: { before: pd.a, after: cd.a }, ns: { before: pd.ns, after: cd.ns } } });
  if (Math.abs(cur.score - prev.score) >= 15)
    out.push({ kind: 'score_jump', message: `Risk score moved from ${prev.score} to ${cur.score}.`, detail: { before: prev.score, after: cur.score } });
  if (cur.band !== prev.band) out.push({ kind: 'band_change', message: `Band changed from ${prev.band} to ${cur.band}.`, detail: { before: prev.band, after: cur.band } });
  return out;
}

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;
async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!config.smtp.host) return false; // email alerts are optional; alerts are still stored in the DB
  transporter ??= nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465, auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined });
  try {
    await transporter.sendMail({ from: config.smtp.from, to, subject, text });
    return true;
  } catch {
    return false;
  }
}

export async function runMonitor(monitorId: string, log: (m: string) => void = console.log) {
  const m = await monitorsRepo.get(monitorId);
  if (!m) return;
  const next = new Date(Date.now() + m.intervalHours * 3600_000);
  try {
    const prev = m.lastScanId ? await scansRepo.get(m.lastScanId) : null;
    const result = await runScan(m.url);
    const row = await scansRepo.create({ url: result.url, finalUrl: result.finalUrl, host: result.host, score: result.score, band: result.band, result, monitorId: m.id });
    const alerts = prev ? diffScans(prev.result as ScanResult, result) : [];
    for (const a of alerts) {
      const emailed = m.email ? await sendEmail(m.email, `[WebSentinel] ${m.host}: ${a.message}`, `${a.message}\n\nURL: ${m.url}\nScore: ${result.score} (${result.band})\nScan: ${row.id}`) : false;
      await monitorsRepo.addAlert({ monitorId: m.id, scanId: row.id, kind: a.kind, message: a.message, detail: a.detail, emailed });
      log(`[monitor] ALERT ${m.host}: ${a.message}`);
    }
    await monitorsRepo.update(m.id, { lastScanId: row.id, lastScore: result.score, lastBand: result.band, lastCheckedAt: new Date(), nextRunAt: next });
    return { scanId: row.id, alerts };
  } catch (e) {
    await monitorsRepo.addAlert({ monitorId: m.id, kind: 'scan_failed', message: `Re-scan failed: ${errMsg(e)}`, detail: {} });
    await monitorsRepo.update(m.id, { lastCheckedAt: new Date(), nextRunAt: next });
  }
}

let task: ReturnType<typeof cron.schedule> | null = null;
let running = false;
/** Every 5 minutes, re-scan monitors whose nextRunAt has passed. */
export function startScheduler(log: (m: string) => void = console.log) {
  if (task) return task;
  task = cron.schedule('*/5 * * * *', async () => {
    if (running) return;
    running = true;
    try {
      const due = await monitorsRepo.due();
      for (const m of due) await runMonitor(m.id, log);
    } catch (e) {
      log(`[monitor] scheduler error: ${errMsg(e)}`);
    } finally {
      running = false;
    }
  });
  return task;
}
export function stopScheduler() {
  task?.stop();
  task = null;
}
