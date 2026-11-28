import { config } from './config.js';
import { parseUserUrl, resolveAndCheck, GuardError } from './guard/url.js';
import { analyzeLexical } from './analyzers/lexical.js';
import { analyzeDomain } from './analyzers/domain.js';
import { analyzeDns } from './analyzers/dns.js';
import { analyzeTls } from './analyzers/tls.js';
import { analyzeThreatIntel } from './analyzers/threatIntel.js';
import { analyzePage, analyzeRedirects, fetchPage } from './analyzers/page.js';
import { analyzeTech } from './analyzers/tech.js';
import { analyzeBrand } from './analyzers/brand.js';
import { analyzeAiContent } from './ai/contentScan.js';
import { captureScreenshot } from './analyzers/screenshot.js';
import { scoreScan, type ScoreResult } from './scoring/scorer.js';
import { registrableDomain } from './lib/brands.js';
import { errMsg, TimeoutError, withTimeout } from './lib/util.js';
import type { AnalyzerResult, Band } from './types.js';

export const DISCLAIMER =
  'WebSentinel is an advisory tool. Scores are computed from automated checks and uncalibrated starter weights; a "Safe" result is not a guarantee. Never enter passwords, OTPs or card details on a site you do not trust.';

export interface ScanResult extends Omit<ScoreResult, 'categories'> {
  id?: string;
  url: string;
  finalUrl: string | null;
  host: string;
  registrableDomain: string;
  scannedAt: string;
  summary: string;
  categories: ScoreResult['categories'];
  modules: Record<string, AnalyzerResult<any>>;
  timings: Record<string, number>;
  version: string;
  disclaimer: string;
}

export class ScanRejected extends Error {
  code: string;
  status: number;
  partial?: unknown;
  constructor(code: string, message: string, status = 422, partial?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.partial = partial;
  }
}

function failed(module: string, e: unknown, ms: number): AnalyzerResult<Record<string, unknown>> {
  return { module, signals: [], points: 0, reasons: [], data: {}, ms, error: e instanceof TimeoutError ? e.message : errMsg(e), skipped: true };
}

async function timed<T extends AnalyzerResult<any>>(module: string, p: Promise<T>, ms: number): Promise<T | AnalyzerResult<Record<string, unknown>>> {
  const t0 = performance.now();
  try {
    return await withTimeout(p, ms, module);
  } catch (e) {
    return failed(module, e, Math.round(performance.now() - t0));
  }
}

function summaryFor(band: Band, score: number, top?: string): string {
  if (band === 'High risk') return `High risk (${score}/100). Do not enter any information on this site.${top ? ' Main reason: ' + top : ''}`;
  if (band === 'Suspicious') return `Suspicious (${score}/100). Be careful and verify the site through an official source.${top ? ' Main reason: ' + top : ''}`;
  return `Safe (${score}/100). No strong warning signs were found, but always stay alert.`;
}

export interface ScanOptions {
  /** When false, skip the OpenAI content scan and score with rules only. Default: config.enableAi. */
  enableAi?: boolean;
}

export async function runScan(rawUrl: string, opts: ScanOptions = {}): Promise<ScanResult> {
  const tStart = performance.now();
  const enableAi = opts.enableAi ?? config.enableAi;
  const deadline = Date.now() + config.scanTimeoutMs;
  const timings: Record<string, number> = {};
  const left = (cap: number) => Math.max(500, Math.min(cap, deadline - Date.now()));

  // ---- stage 0: safe URL guard (static + DNS) ----
  let g0 = performance.now();
  let validated;
  try {
    validated = parseUserUrl(rawUrl);
    try {
      await resolveAndCheck(validated.host);
    } catch (e) {
      // users often type "example.gov.in" when only "www.example.gov.in" exists
      if (e instanceof GuardError && e.code === 'dns_failed' && !validated.host.startsWith('www.') && registrableDomain(validated.host) === validated.host) {
        const alt = new URL(validated.url.href);
        alt.hostname = 'www.' + validated.host;
        try {
          await resolveAndCheck(alt.hostname);
        } catch {
          throw e; // report the original host's error
        }
        validated = parseUserUrl(alt.href);
      } else throw e;
    }
  } catch (e) {
    if (e instanceof GuardError) {
      const status = ['blocked_ip', 'blocked_host', 'scheme_not_allowed', 'credentials_in_url', 'port_not_allowed'].includes(e.code) ? 400 : 422;
      // site does not resolve (e.g. already taken down): still return the offline URL analysis
      let partial: unknown;
      if (e.code === 'dns_failed' && validated) partial = { lexical: analyzeLexical(validated.url.href) };
      throw new ScanRejected(e.code, e.message, status, partial);
    }
    throw e;
  }
  timings.guard = Math.round(performance.now() - g0);
  const url = validated.url.href;
  const host = validated.host;
  const isHttps = validated.url.protocol === 'https:';

  // ---- stage 1: independent analyzers in parallel ----
  const lexical = analyzeLexical(url);
  const pageP = withTimeout(fetchPage(url), left(config.fetchTimeoutMs + 2000), 'page').catch((e) => ({ result: null, error: errMsg(e), ms: config.fetchTimeoutMs }));
  const domainP = timed('domain', analyzeDomain(host), left(config.moduleTimeoutMs));
  const dnsP = timed('dns', analyzeDns(host), left(config.moduleTimeoutMs));
  const tlsP = timed('tls', analyzeTls(host, isHttps ? validated.port : 443, isHttps), left(config.moduleTimeoutMs));
  const shotP = config.enableScreenshot ? timed('screenshot', captureScreenshot(url), left(12_000)) : null;
  const intelP = pageP.then((p) => timed('threatIntel', analyzeThreatIntel(url, p.result?.finalUrl), left(config.moduleTimeoutMs)));

  const page = await pageP;
  const redirects = analyzeRedirects(url, page.result, page.ms, page.error);
  const pageRes = analyzePage(page.result, page.ms, page.error);
  const content = pageRes.data.content;
  const tech = page.result ? analyzeTech(page.result.headers, page.result.body, content?.generator ?? null) : failed('tech', new Error('page not fetched'), 0);

  // if the link redirects to a different site, judge the destination's domain + certificate too
  const finalHost = page.result ? new URL(page.result.finalUrl).hostname : host;
  const crossSite = registrableDomain(finalHost) !== registrableDomain(host);
  const finalIsHttps = page.result ? page.result.finalUrl.startsWith('https:') : isHttps;
  const [domainIn, dns, tlsIn] = await Promise.all([domainP, dnsP, tlsP]);
  let domain = domainIn;
  let tls = tlsIn;
  if (crossSite) {
    const [d2, t2] = await Promise.all([
      timed('domain', analyzeDomain(finalHost), left(config.moduleTimeoutMs)),
      timed('tls', analyzeTls(finalHost, 443, finalIsHttps), left(config.moduleTimeoutMs)),
    ]);
    domain = { ...d2, data: { ...d2.data, linkDomain: domainIn.data } };
    tls = { ...t2, data: { ...t2.data, linkTls: tlsIn.data } };
  } else if (!isHttps && finalIsHttps && finalHost !== host) {
    tls = await timed('tls', analyzeTls(finalHost, 443, true), left(config.moduleTimeoutMs));
  }

  // ---- stage 2: AI content scan (needs page + trusted metadata) ----
  const tlsD = tls.data as { authorized?: boolean; issuerOrg?: string; hardFail?: boolean; available?: boolean; authorizationError?: string };
  const tlsSummary = !tlsD.available ? 'no HTTPS' : tlsD.hardFail ? `INVALID certificate (${tlsD.authorizationError ?? 'error'})` : `valid certificate from ${tlsD.issuerOrg ?? 'trusted CA'}`;
  const ai = await timed('ai', analyzeAiContent(content, {
    url: page.result?.finalUrl ?? url,
    registrableDomain: registrableDomain(finalHost),
    tlsSummary,
    domainAgeDays: (domain.data as { ageDays?: number | null }).ageDays ?? null,
  }, undefined, { enabled: enableAi }), left(Math.max(8000, Math.min(22_000, config.scanTimeoutMs - 8000))));

  const intel = await intelP;
  const brand = analyzeBrand({
    host: finalHost,
    ai: (ai.data as { verdict?: any }).verdict ?? null,
    page: content,
    tls: tls.data as any,
    domain: domain.data as any,
  });

  const modules: Record<string, AnalyzerResult<any>> = { lexical, redirects, domain, dns, tls, page: pageRes, tech, threatIntel: intel, ai, brand };
  if (shotP) modules.screenshot = await shotP;
  const score = scoreScan({ modules });

  for (const [k, m] of Object.entries(modules)) timings[k] = m.ms;
  timings.total = Math.round(performance.now() - tStart);

  // trim bulky fields before returning / storing
  if (content) {
    (content as { html?: string }).html = undefined;
    delete (content as { html?: string }).html;
    content.text = content.text.slice(0, 1500);
  }

  return {
    url,
    finalUrl: page.result?.finalUrl ?? null,
    host,
    registrableDomain: registrableDomain(host),
    scannedAt: new Date().toISOString(),
    summary: summaryFor(score.band, score.score, score.topReasons[0]?.reason),
    ...score,
    modules,
    timings,
    version: '0.1.0',
    disclaimer: DISCLAIMER,
  };
}
