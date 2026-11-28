import net from 'node:net';
import { config } from '../config.js';
import { apiJson } from '../guard/fetch.js';
import { registrableDomain } from '../lib/brands.js';
import { errMsg } from '../lib/util.js';
import { resolveRecords } from '../lib/resolver.js';
import { makeResult, type AnalyzerResult, type Signal } from '../types.js';

export interface HostingInfo {
  ip: string;
  asn: string | null;
  org: string | null;
  country: string | null;
  provider: string;
  error?: string;
}

export interface DnsData {
  host: string;
  domain: string;
  a: string[];
  aaaa: string[];
  cname: string[];
  mx: Array<{ exchange: string; priority: number }>;
  ns: string[];
  txt: string[];
  spf: string | null;
  dmarc: string | null;
  dnssec: boolean | null;
  hosting: HostingInfo | null;
  errors: string[];
}


async function safe<T>(p: Promise<T>, fallback: T, errors: string[], label: string): Promise<T> {
  try {
    return await p;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code !== 'ENODATA' && code !== 'ENOTFOUND') errors.push(`${label}: ${code ?? errMsg(e)}`);
    return fallback;
  }
}

/** DNSSEC: look for a DS record at the parent via Cloudflare DNS-over-HTTPS (node:dns has no DS type). */
async function hasDnssec(domain: string): Promise<boolean | null> {
  try {
    return (await resolveRecords(domain, 'DS')).length > 0;
  } catch {
    return null;
  }
}

/** Known hosting providers that are cheap / frequently abused (weak signal). Matched on org name. */
const BULLETPROOF_HINTS = /(bulletproof|ddos-guard|stark industries|aeza|prospero|proton66|alexhost|pq hosting|serverion)/i;

export async function lookupHosting(ip: string): Promise<HostingInfo | null> {
  if (config.ipInfoProvider === 'none') return null;
  try {
    if (config.ipInfoProvider === 'ip-api') {
      const { json } = await apiJson<{ status: string; as?: string; org?: string; isp?: string; countryCode?: string; message?: string }>(
        `http://ip-api.com/json/${ip}?fields=status,message,countryCode,isp,org,as`, { timeoutMs: 4000 });
      if (json?.status !== 'success') return { ip, asn: null, org: null, country: null, provider: 'ip-api', error: json?.message ?? 'failed' };
      return { ip, asn: json.as?.split(' ')[0] ?? null, org: json.org || json.isp || null, country: json.countryCode ?? null, provider: 'ip-api' };
    }
    // ipinfo: Lite API with token, or the public (rate-limited) endpoint without one
    const url = config.ipinfoToken ? `https://api.ipinfo.io/lite/${ip}?token=${config.ipinfoToken}` : `https://ipinfo.io/${ip}/json`;
    const { status, json } = await apiJson<{ asn?: string; as_name?: string; org?: string; country?: string; country_code?: string }>(url, { timeoutMs: 4000 });
    if (status !== 200 || !json) return { ip, asn: null, org: null, country: null, provider: 'ipinfo', error: `HTTP ${status}` };
    if (json.org && !json.asn) {
      const [asn, ...rest] = json.org.split(' ');
      return { ip, asn, org: rest.join(' ') || null, country: json.country ?? null, provider: 'ipinfo' };
    }
    return { ip, asn: json.asn ?? null, org: json.as_name ?? null, country: json.country_code ?? json.country ?? null, provider: 'ipinfo' };
  } catch (e) {
    return { ip, asn: null, org: null, country: null, provider: config.ipInfoProvider, error: errMsg(e) };
  }
}

export async function analyzeDns(host: string, pinnedIp?: string): Promise<AnalyzerResult<DnsData>> {
  const t0 = performance.now();
  const domain = registrableDomain(host);
  const errors: string[] = [];
  const isIp = net.isIP(host) !== 0;
  const R = (name: string, t: Parameters<typeof resolveRecords>[1]) => (isIp ? Promise.resolve([] as string[]) : safe(resolveRecords(name, t), [] as string[], errors, t));
  const [a0, aaaa0, cname, mxRaw, ns, txtFlat, dmarcTxt, dnssec] = await Promise.all([
    R(host, 'A'), R(host, 'AAAA'), R(host, 'CNAME'), R(domain, 'MX'), R(domain, 'NS'), R(domain, 'TXT'), R(`_dmarc.${domain}`, 'TXT'),
    isIp ? Promise.resolve(null) : hasDnssec(domain),
  ]);
  const a = isIp && net.isIP(host) === 4 ? [host] : a0;
  const aaaa = isIp && net.isIP(host) === 6 ? [host] : aaaa0;
  const mx = mxRaw.map((m) => {
    const [p, ...rest] = m.split(' ');
    return { priority: Number(p), exchange: rest.join(' ') };
  });
  const spf = txtFlat.find((t) => /^v=spf1/i.test(t)) ?? null;
  const dmarc = dmarcTxt.find((t) => /^v=DMARC1/i.test(t)) ?? null;
  const ip = pinnedIp ?? a[0] ?? aaaa[0];
  const hosting = ip ? await lookupHosting(ip) : null;

  const signals: Signal[] = [];
  const add = (id: string, points: number, severity: Signal['severity'], reason: string) => signals.push({ id, points, severity, reason });
  if (!isIp) {
    if (!mx.length) add('dns.no_mx', 15, 'low', 'The domain has no mail (MX) records - genuine businesses usually receive email on their domain.');
    if (!spf) add('dns.no_spf', 15, 'low', 'The domain has no SPF email-authentication record.');
    if (!dmarc) add('dns.no_dmarc', 15, 'low', 'The domain has no DMARC email-protection policy.');
    if (dnssec === true) add('dns.dnssec', 0, 'info', 'The domain is protected with DNSSEC.');
    if (ns.some((n) => /(freenom|afraid\.org|duckdns|1984hosting)/i.test(n))) add('dns.free_dns', 20, 'medium', `The domain uses a free DNS provider (${ns[0]}).`);
  }
  if (hosting?.org && BULLETPROOF_HINTS.test(hosting.org)) add('dns.risky_hosting', 35, 'high', `The site is hosted by ${hosting.org}, a provider often associated with abuse.`);
  if (a.length + aaaa.length === 0 && !isIp) add('dns.no_address', 30, 'medium', 'The domain has no web address (A/AAAA) records.');

  return makeResult('dns', signals, { host, domain, a, aaaa, cname, mx, ns, txt: txtFlat.slice(0, 20), spf, dmarc, dnssec, hosting, errors }, Math.round(performance.now() - t0));
}
