import { config } from '../config.js';
import { apiJson } from '../guard/fetch.js';
import { errMsg } from '../lib/util.js';
import { officialBrandFor } from '../lib/brands.js';
import { makeResult, type AnalyzerResult, type Signal } from '../types.js';

export interface FeedResult {
  source: string;
  status: 'hit' | 'clean' | 'skipped' | 'error';
  detail?: string;
}

export interface ThreatData {
  hit: boolean;
  sources: FeedResult[];
}

// ---- OpenPhish free feed (in-memory, refreshed hourly) ----
let openphish: { at: number; urls: Set<string>; hosts: Set<string>; loading?: Promise<void> } = { at: 0, urls: new Set(), hosts: new Set() };
const OPENPHISH_TTL = 3600_000;

const normUrl = (u: string) => u.trim().replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();

export async function refreshOpenPhish(force = false): Promise<void> {
  if (!config.enableOpenphish) return;
  if (!force && Date.now() - openphish.at < OPENPHISH_TTL && openphish.urls.size) return;
  if (openphish.loading) return openphish.loading;
  openphish.loading = (async () => {
    try {
      const res = await fetch(config.openphishUrl, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'WebSentinel/0.1' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const lines = (await res.text()).split('\n').map((l) => l.trim()).filter((l) => /^https?:\/\//i.test(l));
      const urls = new Set(lines.map(normUrl));
      const hosts = new Set<string>();
      for (const l of lines) {
        try {
          hosts.add(new URL(l).hostname.toLowerCase());
        } catch { /* ignore */ }
      }
      openphish = { at: Date.now(), urls, hosts };
    } finally {
      openphish.loading = undefined;
    }
  })();
  return openphish.loading;
}

/** For tests: inject feed content. */
export function _setOpenPhishFeed(urls: string[]) {
  openphish = { at: Date.now(), urls: new Set(urls.map(normUrl)), hosts: new Set(urls.map((u) => new URL(u).hostname.toLowerCase())) };
}

async function checkOpenPhish(url: string, host: string): Promise<FeedResult> {
  if (!config.enableOpenphish) return { source: 'OpenPhish', status: 'skipped', detail: 'disabled' };
  try {
    await refreshOpenPhish();
  } catch (e) {
    if (!openphish.urls.size) return { source: 'OpenPhish', status: 'error', detail: errMsg(e) };
  }
  if (openphish.urls.has(normUrl(url))) return { source: 'OpenPhish', status: 'hit', detail: 'exact URL is in the OpenPhish feed' };
  // host-level match is skipped for allowlisted brands (their shared hosts sometimes carry user content)
  if (openphish.hosts.has(host.toLowerCase()) && !officialBrandFor(host)) return { source: 'OpenPhish', status: 'hit', detail: `host ${host} appears in the OpenPhish feed` };
  return { source: 'OpenPhish', status: 'clean', detail: `${openphish.urls.size} feed URLs checked` };
}

async function checkSafeBrowsing(urls: string[]): Promise<FeedResult> {
  if (!config.safeBrowsingKey) return { source: 'Google Safe Browsing', status: 'skipped', detail: 'GOOGLE_SAFE_BROWSING_KEY not set' };
  try {
    const { status, json } = await apiJson<{ matches?: Array<{ threatType: string; threat: { url: string } }> }>(
      `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(config.safeBrowsingKey)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'websentinel', clientVersion: '0.1.0' },
          threatInfo: {
            threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries: [...new Set(urls)].map((url) => ({ url })),
          },
        }),
        timeoutMs: 5000,
      },
    );
    if (status !== 200) return { source: 'Google Safe Browsing', status: 'error', detail: `HTTP ${status}` };
    if (json?.matches?.length) return { source: 'Google Safe Browsing', status: 'hit', detail: [...new Set(json.matches.map((m) => m.threatType))].join(', ') };
    return { source: 'Google Safe Browsing', status: 'clean' };
  } catch (e) {
    return { source: 'Google Safe Browsing', status: 'error', detail: errMsg(e) };
  }
}

async function checkUrlhaus(url: string): Promise<FeedResult> {
  if (!config.urlhausKey) return { source: 'URLhaus', status: 'skipped', detail: 'URLHAUS_AUTH_KEY not set (free key from auth.abuse.ch)' };
  try {
    const { json } = await apiJson<{ query_status: string; url_status?: string; threat?: string }>('https://urlhaus-api.abuse.ch/v1/url/', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'Auth-Key': config.urlhausKey },
      body: new URLSearchParams({ url }).toString(),
      timeoutMs: 5000,
    });
    if (json?.query_status === 'ok') return { source: 'URLhaus', status: 'hit', detail: `${json.threat ?? 'malware'} (${json.url_status ?? 'listed'})` };
    if (json?.query_status === 'no_results') return { source: 'URLhaus', status: 'clean' };
    return { source: 'URLhaus', status: 'error', detail: json?.query_status ?? 'bad response' };
  } catch (e) {
    return { source: 'URLhaus', status: 'error', detail: errMsg(e) };
  }
}

async function checkPhishTank(url: string): Promise<FeedResult> {
  if (!config.phishtankKey) return { source: 'PhishTank', status: 'skipped', detail: 'PHISHTANK_APP_KEY not set (optional)' };
  try {
    const { json } = await apiJson<{ results?: { in_database: boolean; valid?: boolean; verified?: boolean } }>('https://checkurl.phishtank.com/checkurl/', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'phishtank/websentinel' },
      body: new URLSearchParams({ url, format: 'json', app_key: config.phishtankKey }).toString(),
      timeoutMs: 5000,
    });
    const r = json?.results;
    if (!r) return { source: 'PhishTank', status: 'error', detail: 'bad response' };
    if (r.in_database && r.valid) return { source: 'PhishTank', status: 'hit', detail: r.verified ? 'verified phish' : 'reported phish' };
    return { source: 'PhishTank', status: 'clean' };
  } catch (e) {
    return { source: 'PhishTank', status: 'error', detail: errMsg(e) };
  }
}

export async function analyzeThreatIntel(inputUrl: string, finalUrl?: string): Promise<AnalyzerResult<ThreatData>> {
  const t0 = performance.now();
  const host = new URL(inputUrl).hostname;
  const urls = [inputUrl, ...(finalUrl && finalUrl !== inputUrl ? [finalUrl] : [])];
  const results = await Promise.all([
    checkSafeBrowsing(urls),
    checkUrlhaus(inputUrl),
    checkOpenPhish(inputUrl, host),
    checkPhishTank(inputUrl),
    ...(finalUrl && finalUrl !== inputUrl ? [checkOpenPhish(finalUrl, new URL(finalUrl).hostname)] : []),
  ]);
  const hits = results.filter((r) => r.status === 'hit');
  const signals: Signal[] = hits.map((h) => ({
    id: `intel.${h.source.toLowerCase().replace(/\W+/g, '_')}`,
    points: 100,
    severity: 'critical' as const,
    reason: `This site is listed as malicious by ${h.source}${h.detail ? ` (${h.detail})` : ''}.`,
  }));
  return makeResult('threatIntel', signals, { hit: hits.length > 0, sources: results }, Math.round(performance.now() - t0));
}
