import net from 'node:net';
import { config } from '../config.js';
import { blockedReason } from './ip.js';
import { lookupAll } from '../lib/resolver.js';

export class GuardError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'GuardError';
    this.code = code;
  }
}

export interface ValidatedUrl {
  url: URL;
  /** hostname without IPv6 brackets */
  host: string;
  port: number;
  isIpLiteral: boolean;
}

/**
 * Parse + statically validate a user-supplied URL.
 * Adds https:// if the user typed a bare domain. The WHATWG URL parser
 * normalises decimal/octal/hex IPv4 forms (e.g. http://2130706433,
 * http://0x7f.1, http://0177.0.0.1 -> 127.0.0.1) so the IP check below sees the real address.
 */
export function parseUserUrl(raw: string): ValidatedUrl {
  if (typeof raw !== 'string') throw new GuardError('invalid_url', 'URL must be a string');
  let input = raw.trim();
  if (!input) throw new GuardError('invalid_url', 'URL is empty');
  if (input.length > config.maxUrlLength)
    throw new GuardError('url_too_long', `URL longer than ${config.maxUrlLength} characters`);
  // control chars / whitespace inside URL
  if (/[\u0000-\u001f\u007f\s]/.test(input)) throw new GuardError('invalid_url', 'URL contains whitespace or control characters');
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) || /^[^:/]+:\d+(\/|$)/.test(input)) input = 'https://' + input;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new GuardError('invalid_url', 'Not a valid URL');
  }
  return validateUrlObject(url);
}

export function validateUrlObject(url: URL): ValidatedUrl {
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new GuardError('scheme_not_allowed', `Only http and https URLs are allowed (got ${url.protocol})`);
  if (url.username || url.password)
    throw new GuardError('credentials_in_url', 'URLs containing a username or password are not allowed');
  if (url.href.length > config.maxUrlLength) throw new GuardError('url_too_long', 'URL too long');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host) throw new GuardError('invalid_url', 'URL has no host');
  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
  if (!config.allowedPorts.includes(port))
    throw new GuardError('port_not_allowed', `Port ${port} is not allowed (allowed: ${config.allowedPorts.join(', ')})`);
  const isIpLiteral = net.isIP(host) !== 0;
  if (isIpLiteral) {
    const r = blockedReason(host);
    if (r && !config.testAllowedIps.includes(host)) throw new GuardError('blocked_ip', `Target address ${host} is not public (${r})`);
  } else {
    const lower = host.toLowerCase();
    if (
      lower === 'localhost' ||
      lower.endsWith('.localhost') ||
      lower.endsWith('.local') ||
      lower.endsWith('.internal') ||
      lower.endsWith('.home.arpa') ||
      lower === 'metadata.google.internal' ||
      !lower.includes('.')
    ) {
      throw new GuardError('blocked_host', `Host "${host}" is an internal or single-label name`);
    }
  }
  return { url, host, port, isIpLiteral };
}

export interface ResolvedTarget {
  address: string;
  family: 4 | 6;
  all: Array<{ address: string; family: number }>;
}

/** Resolve host and reject if ANY returned address is non-public (prevents mixed-record tricks). */
export async function resolveAndCheck(host: string): Promise<ResolvedTarget> {
  if (net.isIP(host)) {
    const r = blockedReason(host);
    if (r && !config.testAllowedIps.includes(host)) throw new GuardError('blocked_ip', `Target address ${host} is not public (${r})`);
    const family = net.isIP(host) as 4 | 6;
    return { address: host, family, all: [{ address: host, family }] };
  }
  let all: Array<{ address: string; family: number }>;
  try {
    all = await lookupAll(host);
  } catch (e) {
    throw new GuardError('dns_failed', `Could not resolve ${host}: ${(e as NodeJS.ErrnoException).code || e}`);
  }
  if (!all.length) throw new GuardError('dns_failed', `No addresses for ${host}`);
  for (const a of all) {
    const r = blockedReason(a.address);
    if (r && !config.testAllowedIps.includes(a.address))
      throw new GuardError('blocked_ip', `${host} resolves to non-public address ${a.address} (${r})`);
  }
  const v4 = all.find((a) => a.family === 4) ?? all[0];
  return { address: v4.address, family: v4.family as 4 | 6, all };
}
