import { Agent, request } from 'undici';
import type { LookupFunction } from 'node:net';
import { config } from '../config.js';
import { GuardError, resolveAndCheck, validateUrlObject } from './url.js';

export interface RedirectHop {
  url: string;
  status: number;
  ip?: string;
  location?: string;
}

export interface SafeFetchResult {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  bodyBytes: number;
  truncated: boolean;
  ip: string;
  chain: RedirectHop[];
  redirectLoop: boolean;
  tooManyRedirects: boolean;
  contentType: string;
}

/**
 * undici Agent whose DNS lookup always returns the IP we already validated.
 * This defeats DNS rebinding: the hostname cannot re-resolve to 127.0.0.1
 * between our check and the TCP connect. TLS SNI / Host header still use the hostname.
 */
export function pinnedAgent(ip: string, family: 4 | 6): Agent {
  const lookup: LookupFunction = (_hostname, options, cb) => {
    if ((options as { all?: boolean })?.all) {
      (cb as unknown as (e: null, a: Array<{ address: string; family: number }>) => void)(null, [{ address: ip, family }]);
    } else {
      cb(null, ip, family);
    }
  };
  return new Agent({
    connect: { lookup, timeout: config.fetchTimeoutMs, rejectUnauthorized: false },
    headersTimeout: config.fetchTimeoutMs,
    bodyTimeout: config.fetchTimeoutMs,
    connections: 1,
    pipelining: 0,
  });
}

function flattenHeaders(h: Record<string, string | string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) if (v !== undefined) out[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : v;
  return out;
}

/** Canonical form used for loop detection (ignores fragment, trailing slash). */
function loopKey(u: URL): string {
  return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '') || '/'}${u.search}`;
}

/**
 * Fetch a URL through the safe guard: validate -> resolve -> check IP -> pin IP ->
 * request with timeout + size cap -> manually follow redirects, re-validating every hop.
 * TLS certificate errors are tolerated here on purpose (the TLS analyzer reports them);
 * the page content is only ever analysed, never trusted.
 */
export async function safeFetch(startUrl: string | URL, opts: { method?: 'GET' | 'HEAD'; maxRedirects?: number } = {}): Promise<SafeFetchResult> {
  const maxRedirects = opts.maxRedirects ?? config.maxRedirects;
  let current = typeof startUrl === 'string' ? new URL(startUrl) : startUrl;
  const chain: RedirectHop[] = [];
  const seen = new Set<string>();
  let redirectLoop = false;
  let tooManyRedirects = false;
  // minimal per-scan cookie jar (host -> name -> value) so cookie-check redirects resolve instead of looping
  const jar = new Map<string, Map<string, string>>();
  const cookieHeader = (h: string) => [...(jar.get(h) ?? new Map()).entries()].map(([k, v]) => `${k}=${v}`).join('; ');

  for (let hop = 0; ; hop++) {
    const v = validateUrlObject(current); // re-validate every hop (scheme, creds, port, literal IPs)
    const target = await resolveAndCheck(v.host); // re-resolve + re-check every hop
    const key = loopKey(current) + '|' + cookieHeader(v.host);
    if (seen.has(key)) {
      // e.g. A -> B -> A (common same-site http<->https or cookie-check loops): stop instead of spinning
      redirectLoop = true;
      const last = chain[chain.length - 1];
      return finish(current, last?.status ?? 0, {}, '', 0, false, target.address);
    }
    seen.add(key);

    const agent = pinnedAgent(target.address, target.family);
    try {
      const res = await request(current, {
        method: opts.method ?? 'GET',
        dispatcher: agent,
        headers: {
          'user-agent': config.userAgent,
          accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'accept-language': 'en-IN,en;q=0.9',
          ...(cookieHeader(v.host) ? { cookie: cookieHeader(v.host) } : {}),
        },
        signal: AbortSignal.timeout(config.fetchTimeoutMs),
      });
      const headers = flattenHeaders(res.headers as Record<string, string | string[] | undefined>);
      const sc = res.headers['set-cookie'];
      for (const c of Array.isArray(sc) ? sc : sc ? [sc] : []) {
        const m = c.match(/^\s*([^=;\s]+)=([^;]*)/);
        if (m) {
          if (!jar.has(v.host)) jar.set(v.host, new Map());
          const hostJar = jar.get(v.host)!;
          if (hostJar.size < 30) hostJar.set(m[1], m[2].slice(0, 512));
        }
      }
      const hopInfo: RedirectHop = { url: current.href, status: res.statusCode, ip: target.address };
      const isRedirect = [301, 302, 303, 307, 308].includes(res.statusCode) && headers.location;

      if (isRedirect) {
        await res.body.dump({ limit: 64 * 1024 }).catch(() => {});
        hopInfo.location = headers.location;
        chain.push(hopInfo);
        if (hop >= maxRedirects) {
          tooManyRedirects = true;
          return finish(current, res.statusCode, headers, '', 0, false, target.address);
        }
        let next: URL;
        try {
          next = new URL(headers.location, current);
        } catch {
          throw new GuardError('bad_redirect', `Invalid redirect location: ${headers.location}`);
        }
        current = next;
        continue;
      }

      chain.push(hopInfo);
      // read body with a hard size cap
      let bytes = 0;
      let truncated = false;
      const chunks: Buffer[] = [];
      for await (const chunk of res.body) {
        const buf = chunk as Buffer;
        if (bytes + buf.length > config.maxResponseBytes) {
          chunks.push(buf.subarray(0, config.maxResponseBytes - bytes));
          bytes = config.maxResponseBytes;
          truncated = true;
          res.body.destroy();
          break;
        }
        chunks.push(buf);
        bytes += buf.length;
      }
      const ct = headers['content-type'] || '';
      const isText = !ct || /text|html|xml|json|javascript/i.test(ct);
      const body = isText ? Buffer.concat(chunks).toString('utf8') : '';
      return finish(current, res.statusCode, headers, body, bytes, truncated, target.address);
    } finally {
      agent.close().catch(() => {});
    }
  }

  function finish(u: URL, status: number, headers: Record<string, string>, body: string, bytes: number, truncated: boolean, ip: string): SafeFetchResult {
    return {
      requestedUrl: typeof startUrl === 'string' ? startUrl : startUrl.href,
      finalUrl: u.href,
      status,
      headers,
      body,
      bodyBytes: bytes,
      truncated,
      ip,
      chain,
      redirectLoop,
      tooManyRedirects,
      contentType: headers['content-type'] || '',
    };
  }
}

/** Small JSON GET for trusted third-party APIs (RDAP, threat intel, DoH). Not used for user targets. */
export async function apiJson<T = unknown>(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {}): Promise<{ status: number; json: T | null; text: string }> {
  const res = await fetch(url, {
    method: init.method ?? 'GET',
    headers: { 'user-agent': 'WebSentinel/0.1', accept: 'application/json, */*', ...(init.headers ?? {}) },
    body: init.body,
    signal: AbortSignal.timeout(init.timeoutMs ?? 6000),
    redirect: 'follow',
  });
  const text = await res.text();
  let json: T | null = null;
  try {
    json = JSON.parse(text) as T;
  } catch {
    /* not json */
  }
  return { status: res.status, json, text };
}
