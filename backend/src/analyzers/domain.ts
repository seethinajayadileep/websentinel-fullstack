import net from 'node:net';
import { apiJson } from '../guard/fetch.js';
import { makeResult, type AnalyzerResult, type Signal } from '../types.js';
import { registrableDomain } from '../lib/brands.js';
import { daysBetween, errMsg } from '../lib/util.js';

/**
 * Domain intelligence: RDAP (IANA bootstrap) -> rdap.org redirector -> WHOIS port 43 fallback.
 * Fixes the old frontend bug where domain age was never found.
 */

export interface DomainData {
  domain: string;
  source: 'rdap' | 'rdap.org' | 'whois' | null;
  rdapServer?: string;
  createdAt: string | null;
  updatedAt: string | null;
  expiresAt: string | null;
  ageDays: number | null;
  registrar: string | null;
  registrantOrg: string | null;
  nameServers: string[];
  status: string[];
  attempts: string[];
}

let bootstrap: { at: number; map: Map<string, string> } | null = null;
const BOOT_TTL = 24 * 3600 * 1000;

async function rdapBaseFor(tld: string): Promise<string | null> {
  if (!bootstrap || Date.now() - bootstrap.at > BOOT_TTL) {
    const { json } = await apiJson<{ services: [string[], string[]][] }>('https://data.iana.org/rdap/dns.json', { timeoutMs: 6000 });
    const map = new Map<string, string>();
    for (const [tlds, urls] of json?.services ?? []) {
      const https = urls.find((x) => x.startsWith('https://')) ?? urls[0];
      for (const t of tlds) map.set(t.toLowerCase(), https);
    }
    if (map.size) bootstrap = { at: Date.now(), map };
  }
  return bootstrap?.map.get(tld.toLowerCase()) ?? null;
}

interface RdapEvent { eventAction: string; eventDate: string }
interface RdapEntity { roles?: string[]; vcardArray?: [string, Array<[string, unknown, string, unknown]>]; entities?: RdapEntity[] }
interface RdapDomain {
  events?: RdapEvent[];
  entities?: RdapEntity[];
  nameservers?: Array<{ ldhName?: string }>;
  status?: string[];
  errorCode?: number;
}

function vcardField(e: RdapEntity, field: string): string | null {
  const row = e.vcardArray?.[1]?.find((r) => r[0] === field);
  const v = row?.[3];
  return typeof v === 'string' && v.trim() ? v.trim() : Array.isArray(v) ? v.join(' ').trim() || null : null;
}

function findEntity(entities: RdapEntity[] | undefined, role: string): RdapEntity | null {
  for (const e of entities ?? []) {
    if (e.roles?.includes(role)) return e;
    const nested = findEntity(e.entities, role);
    if (nested) return nested;
  }
  return null;
}

function parseRdap(d: RdapDomain) {
  const ev = (a: string) => d.events?.find((e) => e.eventAction === a)?.eventDate ?? null;
  const registrar = findEntity(d.entities, 'registrar');
  const registrant = findEntity(d.entities, 'registrant');
  const org = registrant ? vcardField(registrant, 'org') ?? vcardField(registrant, 'fn') : null;
  return {
    createdAt: ev('registration'),
    updatedAt: ev('last changed') ?? ev('last update of RDAP database'),
    expiresAt: ev('expiration'),
    registrar: registrar ? vcardField(registrar, 'fn') ?? vcardField(registrar, 'org') : null,
    registrantOrg: org && !/redacted|privacy|withheld|data protected|not disclosed/i.test(org) ? org : null,
    nameServers: (d.nameservers ?? []).map((n) => (n.ldhName ?? '').toLowerCase()).filter(Boolean),
    status: d.status ?? [],
  };
}

/** Raw WHOIS query over TCP port 43. */
export function whoisQuery(server: string, query: string, timeoutMs = 6000): Promise<string> {
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host: server, port: 43 });
    let buf = '';
    const t = setTimeout(() => {
      sock.destroy();
      reject(new Error(`WHOIS ${server} timed out`));
    }, timeoutMs);
    sock.setEncoding('utf8');
    sock.on('connect', () => sock.write(query + '\r\n'));
    sock.on('data', (c) => {
      buf += c;
      if (buf.length > 200_000) sock.destroy();
    });
    sock.on('error', (e) => {
      clearTimeout(t);
      reject(e);
    });
    sock.on('close', () => {
      clearTimeout(t);
      resolve(buf);
    });
  });
}

const WHOIS_SERVERS: Record<string, string> = {
  in: 'whois.nixiregistry.in',
  io: 'whois.nic.io',
  co: 'whois.nic.co',
  me: 'whois.nic.me',
  ai: 'whois.nic.ai',
  uk: 'whois.nic.uk',
};

export function parseWhois(text: string) {
  const line = (...keys: string[]) => {
    for (const k of keys) {
      const m = text.match(new RegExp(`^\\s*${k}\\s*:\\s*(.+)$`, 'im'));
      if (m && m[1].trim()) return m[1].trim();
    }
    return null;
  };
  const all = (k: string) => [...text.matchAll(new RegExp(`^\\s*${k}\\s*:\\s*(.+)$`, 'gim'))].map((m) => m[1].trim());
  const toIso = (s: string | null) => {
    if (!s) return null;
    const d = new Date(s.replace(/\s+UTC$/, 'Z'));
    return isNaN(d.getTime()) ? null : d.toISOString();
  };
  return {
    createdAt: toIso(line('Creation Date', 'Created On', 'Registered On', 'created', 'Registration Time', 'Domain Registration Date')),
    updatedAt: toIso(line('Updated Date', 'Last Updated On', 'last-update', 'Last Modified', 'changed')),
    expiresAt: toIso(line('Registry Expiry Date', 'Registrar Registration Expiration Date', 'Expiration Date', 'Expiry Date', 'paid-till')),
    registrar: line('Registrar', 'Sponsoring Registrar', 'registrar'),
    registrantOrg: (() => {
      const o = line('Registrant Organization', 'Registrant Organisation', 'org');
      return o && !/redacted|privacy|withheld|not disclosed/i.test(o) ? o : null;
    })(),
    nameServers: all('Name Server').concat(all('nserver')).map((s) => s.toLowerCase().split(/\s/)[0]).filter(Boolean),
    status: all('Domain Status').map((s) => s.split(/\s/)[0]),
  };
}

async function whoisLookup(domain: string, tld: string, attempts: string[]) {
  let server = WHOIS_SERVERS[tld];
  if (!server) {
    attempts.push('whois.iana.org referral');
    const iana = await whoisQuery('whois.iana.org', tld);
    server = iana.match(/^whois:\s*(\S+)/im)?.[1] ?? '';
  }
  if (!server) throw new Error(`no WHOIS server known for .${tld}`);
  attempts.push(`whois ${server}`);
  let text = await whoisQuery(server, domain);
  // thin registries (e.g. .com) refer to the registrar's WHOIS
  const referral = text.match(/Registrar WHOIS Server:\s*(\S+)/i)?.[1];
  const parsed = parseWhois(text);
  if (referral && !parsed.createdAt && referral !== server) {
    attempts.push(`whois ${referral}`);
    text = await whoisQuery(referral, domain);
    return parseWhois(text);
  }
  return parsed;
}

export async function analyzeDomain(host: string): Promise<AnalyzerResult<DomainData>> {
  const t0 = performance.now();
  const domain = registrableDomain(host);
  const tld = domain.split('.').pop() ?? '';
  const attempts: string[] = [];
  const data: DomainData = {
    domain, source: null, createdAt: null, updatedAt: null, expiresAt: null, ageDays: null,
    registrar: null, registrantOrg: null, nameServers: [], status: [], attempts,
  };
  const errors: string[] = [];

  if (net.isIP(host)) {
    return makeResult('domain', [], data, Math.round(performance.now() - t0), { skipped: true, error: 'IP address - no domain registration data' });
  }

  // 1) RDAP via IANA bootstrap
  try {
    const base = await rdapBaseFor(tld);
    if (base) {
      const url = `${base.replace(/\/?$/, '/')}domain/${encodeURIComponent(domain)}`;
      attempts.push(`rdap ${url}`);
      const { status, json } = await apiJson<RdapDomain>(url, { headers: { accept: 'application/rdap+json, application/json' }, timeoutMs: 7000 });
      if (status === 200 && json && !json.errorCode) {
        Object.assign(data, parseRdap(json), { source: 'rdap', rdapServer: base });
      } else errors.push(`RDAP HTTP ${status}`);
    } else {
      attempts.push(`rdap: .${tld} not in IANA bootstrap`);
    }
  } catch (e) {
    errors.push(`RDAP: ${errMsg(e)}`);
  }

  // 2) rdap.org redirector (covers some ccTLDs missing from bootstrap)
  if (!data.createdAt) {
    try {
      const url = `https://rdap.org/domain/${encodeURIComponent(domain)}`;
      attempts.push(`rdap ${url}`);
      const { status, json } = await apiJson<RdapDomain>(url, { headers: { accept: 'application/rdap+json, application/json' }, timeoutMs: 7000 });
      if (status === 200 && json && !json.errorCode) {
        const p = parseRdap(json);
        if (p.createdAt) Object.assign(data, p, { source: 'rdap.org' });
      } else errors.push(`rdap.org HTTP ${status}`);
    } catch (e) {
      errors.push(`rdap.org: ${errMsg(e)}`);
    }
  }

  // 3) WHOIS port 43 fallback
  if (!data.createdAt) {
    try {
      const w = await whoisLookup(domain, tld, attempts);
      if (w.createdAt || w.registrar) {
        Object.assign(data, Object.fromEntries(Object.entries(w).filter(([, v]) => (Array.isArray(v) ? v.length : v))), { source: 'whois' });
      } else errors.push('WHOIS returned no creation date');
    } catch (e) {
      errors.push(`WHOIS: ${errMsg(e)}`);
    }
  }

  const signals: Signal[] = [];
  const add = (id: string, points: number, severity: Signal['severity'], reason: string) => signals.push({ id, points, severity, reason });
  if (data.createdAt) {
    data.ageDays = daysBetween(new Date(data.createdAt), new Date());
    const a = data.ageDays;
    if (a < 30) add('domain.very_new', 70, 'high', `The domain was registered only ${a} day(s) ago. Most phishing sites use brand-new domains.`);
    else if (a < 90) add('domain.new', 45, 'medium', `The domain is only ${a} days old (registered ${data.createdAt.slice(0, 10)}).`);
    else if (a < 365) add('domain.young', 20, 'low', `The domain is less than a year old (${a} days).`);
    else add('domain.established', 0, 'info', `The domain has existed for ${Math.floor(a / 365)} year(s) (since ${data.createdAt.slice(0, 10)}).`);
  } else {
    add('domain.age_unknown', 10, 'low', 'The domain registration date could not be found (registry hides it or lookup failed).');
  }
  if (data.updatedAt && data.createdAt && daysBetween(new Date(data.updatedAt), new Date()) < 7 && (data.ageDays ?? 0) > 30)
    add('domain.recently_changed', 5, 'low', 'The domain registration was changed in the last week.');
  if (data.status.some((s) => /hold|pendingdelete|redemption/i.test(s)))
    add('domain.bad_status', 40, 'high', `The registry has this domain on hold / pending deletion (${data.status.join(', ')}), often a sign of abuse takedown.`);
  if (data.expiresAt) {
    const left = daysBetween(new Date(), new Date(data.expiresAt));
    if (left >= 0 && left < 30 && (data.ageDays ?? 9999) < 400) add('domain.expiring', 5, 'low', `The domain expires in ${left} days and was registered for a short term.`);
  }

  return makeResult('domain', signals, data, Math.round(performance.now() - t0), {
    error: data.createdAt ? undefined : errors.join('; ') || undefined,
  });
}
