import dns from 'node:dns/promises';
import { config } from '../config.js';

/**
 * DNS resolution with two modes (DNS_MODE env):
 *  - "system": the OS resolver (node:dns)
 *  - "doh":    DNS-over-HTTPS JSON API (default Cloudflare). Use this when the host's resolver
 *              is a proxy/fake-IP resolver, or to get consistent answers independent of the server's DNS.
 * The safe URL guard always checks whatever addresses are returned, in either mode.
 */
export type RRType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'NS' | 'TXT' | 'DS';
const TYPE_CODES: Record<RRType, number> = { A: 1, AAAA: 28, CNAME: 5, MX: 15, NS: 2, TXT: 16, DS: 43 };

export class DnsError extends Error {
  code: string;
  constructor(code: string, msg: string) {
    super(msg);
    this.code = code;
  }
}

async function doh(name: string, type: RRType): Promise<string[]> {
  const url = `${config.dohUrl}?name=${encodeURIComponent(name)}&type=${type}`;
  const res = await fetch(url, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new DnsError('EDOH', `DoH HTTP ${res.status}`);
  const j = (await res.json()) as { Status: number; Answer?: Array<{ type: number; data: string }> };
  if (j.Status === 3) throw new DnsError('ENOTFOUND', `${name} does not exist (NXDOMAIN)`);
  if (j.Status !== 0) throw new DnsError('ESERVFAIL', `DNS status ${j.Status}`);
  return (j.Answer ?? []).filter((a) => a.type === TYPE_CODES[type]).map((a) => a.data);
}

/** Raw record strings: MX -> "10 mx.example.com", TXT -> joined string, NS/CNAME -> name without trailing dot. */
export async function resolveRecords(name: string, type: RRType): Promise<string[]> {
  if (config.dnsMode === 'doh' || type === 'DS') {
    const out = await doh(name, type);
    if (type === 'TXT') return out.map((t) => t.replace(/^"|"$/g, '').replace(/"\s*"/g, ''));
    if (type === 'MX' || type === 'NS' || type === 'CNAME') return out.map((t) => t.replace(/\.$/, '').toLowerCase());
    return out;
  }
  try {
    switch (type) {
      case 'A': return await dns.resolve4(name);
      case 'AAAA': return await dns.resolve6(name);
      case 'CNAME': return await dns.resolveCname(name);
      case 'NS': return await dns.resolveNs(name);
      case 'MX': return (await dns.resolveMx(name)).map((m) => `${m.priority} ${m.exchange.toLowerCase()}`);
      case 'TXT': return (await dns.resolveTxt(name)).map((r) => r.join(''));
    }
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? 'EDNS';
    if (code === 'ENODATA') return [];
    throw new DnsError(code, `${type} ${name}: ${code}`);
  }
  return [];
}

/** All A + AAAA addresses for a host (used by the SSRF guard). */
export async function lookupAll(host: string): Promise<Array<{ address: string; family: 4 | 6 }>> {
  if (config.dnsMode === 'system') {
    const r = await dns.lookup(host, { all: true, verbatim: true });
    return r.map((a) => ({ address: a.address, family: a.family as 4 | 6 }));
  }
  const [a, aaaa] = await Promise.allSettled([resolveRecords(host, 'A'), resolveRecords(host, 'AAAA')]);
  const out: Array<{ address: string; family: 4 | 6 }> = [];
  if (a.status === 'fulfilled') out.push(...a.value.map((address) => ({ address, family: 4 as const })));
  if (aaaa.status === 'fulfilled') out.push(...aaaa.value.map((address) => ({ address, family: 6 as const })));
  if (!out.length) {
    const err = a.status === 'rejected' ? a.reason : null;
    throw err instanceof DnsError ? err : new DnsError('ENOTFOUND', `no addresses for ${host}`);
  }
  return out;
}
