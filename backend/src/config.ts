import dotenv from 'dotenv';

// Do not override variables already present in the process environment
// (e.g. a secret injected at runtime). An empty .env value must never wipe them.
dotenv.config({ override: false });

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== undefined && v !== '' ? n : d;
};
const bool = (v: string | undefined, d: boolean) =>
  v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
const list = (v: string | undefined, d: string[]) =>
  v ? v.split(',').map((s) => s.trim()).filter(Boolean) : d;

export const config = {
  port: num(process.env.PORT, 8080),
  host: process.env.HOST || '0.0.0.0',
  frontendOrigins: list(process.env.FRONTEND_ORIGIN, [
    'https://project.seethinajayadileep.dev',
    'http://localhost:5173',
  ]),
  openaiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  enableAi: bool(process.env.ENABLE_AI, true),
  safeBrowsingKey: process.env.GOOGLE_SAFE_BROWSING_KEY || '',
  urlhausKey: process.env.URLHAUS_AUTH_KEY || '',
  phishtankKey: process.env.PHISHTANK_APP_KEY || '',
  openphishUrl: process.env.OPENPHISH_FEED_URL || 'https://openphish.com/feed.txt',
  enableOpenphish: bool(process.env.ENABLE_OPENPHISH, true),
  ipInfoProvider: (process.env.IP_INFO_PROVIDER || 'ipinfo') as 'ipinfo' | 'ip-api' | 'none',
  ipinfoToken: process.env.IPINFO_TOKEN || '',
  dnsMode: (process.env.DNS_MODE || 'system') as 'system' | 'doh',
  dohUrl: process.env.DOH_URL || 'https://cloudflare-dns.com/dns-query',
  allowedPorts: list(process.env.ALLOWED_PORTS, ['80', '443', '8080', '8443']).map(Number),
  maxUrlLength: num(process.env.MAX_URL_LENGTH, 4096),
  maxResponseBytes: num(process.env.MAX_RESPONSE_BYTES, 2 * 1024 * 1024),
  fetchTimeoutMs: num(process.env.FETCH_TIMEOUT_MS, 8000),
  maxRedirects: num(process.env.MAX_REDIRECTS, 5),
  scanTimeoutMs: num(process.env.SCAN_TIMEOUT_MS, 30000),
  moduleTimeoutMs: num(process.env.MODULE_TIMEOUT_MS, 9000),
  bandSuspiciousAt: num(process.env.BAND_SUSPICIOUS_AT, 30),
  bandHighAt: num(process.env.BAND_HIGH_AT, 65),
  enableScreenshot: bool(process.env.ENABLE_SCREENSHOT, false),
  enableMonitorScheduler: bool(process.env.ENABLE_MONITOR_SCHEDULER, true),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: num(process.env.SMTP_PORT, 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.ALERT_FROM || 'WebSentinel <alerts@example.com>',
  },
  /** Test hook: exact IPs exempt from the private-address block (ONLY for integration tests against a local mock server). Never set in production. */
  testAllowedIps: list(process.env.WEBSENTINEL_TEST_ALLOW_IPS, []),
  userAgent:
    'Mozilla/5.0 (compatible; WebSentinel/0.1; +https://project.seethinajayadileep.dev) AppleWebKit/537.36 (KHTML, like Gecko)',
};
export type Config = typeof config;
