import tls from 'node:tls';
import type { PeerCertificate, DetailedPeerCertificate } from 'node:tls';
import { config } from '../config.js';
import { resolveAndCheck } from '../guard/url.js';
import { daysBetween, errMsg } from '../lib/util.js';
import { makeResult, type AnalyzerResult, type Signal } from '../types.js';

export interface TlsData {
  host: string;
  port: number;
  available: boolean;
  authorized: boolean;
  authorizationError: string | null;
  protocol: string | null;
  issuer: string | null;
  issuerOrg: string | null;
  subject: string | null;
  subjectOrg: string | null;
  sans: string[];
  validFrom: string | null;
  validTo: string | null;
  daysToExpiry: number | null;
  certAgeDays: number | null;
  selfSigned: boolean;
  expired: boolean;
  notYetValid: boolean;
  hostnameMismatch: boolean;
  /** true if the certificate is broken in a way that must never be shown as Safe */
  hardFail: boolean;
  fingerprint256: string | null;
}

function nameOf(x: Record<string, string | string[]> | undefined, k: string): string | null {
  const v = x?.[k];
  return Array.isArray(v) ? v.join(', ') : v ?? null;
}

/** Open a TLS connection to the pinned public IP (SNI = hostname) without trusting it, and inspect the cert. */
export function fetchCertificate(host: string, ip: string, port = 443): Promise<{ cert: DetailedPeerCertificate; authorized: boolean; authorizationError: string | null; protocol: string | null }> {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host: ip, port, servername: host, rejectUnauthorized: false, timeout: config.fetchTimeoutMs, ALPNProtocols: ['http/1.1'] });
    const fail = (e: Error) => {
      sock.destroy();
      reject(e);
    };
    sock.once('secureConnect', () => {
      const cert = sock.getPeerCertificate(true);
      const authErr = sock.authorizationError ? String(sock.authorizationError) : null;
      const res = { cert, authorized: sock.authorized, authorizationError: authErr, protocol: sock.getProtocol() };
      sock.end();
      resolve(res);
    });
    sock.once('timeout', () => fail(new Error('TLS handshake timed out')));
    sock.once('error', fail);
  });
}

export async function analyzeTls(host: string, port = 443, wasHttps = true): Promise<AnalyzerResult<TlsData>> {
  const t0 = performance.now();
  const data: TlsData = {
    host, port, available: false, authorized: false, authorizationError: null, protocol: null, issuer: null, issuerOrg: null,
    subject: null, subjectOrg: null, sans: [], validFrom: null, validTo: null, daysToExpiry: null, certAgeDays: null,
    selfSigned: false, expired: false, notYetValid: false, hostnameMismatch: false, hardFail: false, fingerprint256: null,
  };
  const signals: Signal[] = [];
  const add = (id: string, points: number, severity: Signal['severity'], reason: string) => signals.push({ id, points, severity, reason });
  try {
    const target = await resolveAndCheck(host);
    const { cert, authorized, authorizationError, protocol } = await fetchCertificate(host, target.address, port);
    data.available = true;
    data.authorized = authorized;
    data.authorizationError = authorizationError;
    data.protocol = protocol;
    const c = cert as PeerCertificate;
    data.issuer = nameOf(c.issuer as unknown as Record<string, string>, 'CN');
    data.issuerOrg = nameOf(c.issuer as unknown as Record<string, string>, 'O');
    data.subject = nameOf(c.subject as unknown as Record<string, string>, 'CN');
    data.subjectOrg = nameOf(c.subject as unknown as Record<string, string>, 'O');
    data.sans = (c.subjectaltname ?? '').split(',').map((s) => s.trim().replace(/^DNS:/, '')).filter((s) => s && !s.startsWith('IP Address'));
    data.validFrom = c.valid_from ? new Date(c.valid_from).toISOString() : null;
    data.validTo = c.valid_to ? new Date(c.valid_to).toISOString() : null;
    data.fingerprint256 = c.fingerprint256 ?? null;
    const now = new Date();
    if (data.validTo) data.daysToExpiry = daysBetween(now, new Date(data.validTo));
    if (data.validFrom) data.certAgeDays = daysBetween(new Date(data.validFrom), now);
    const err = authorizationError ?? '';
    data.expired = err === 'CERT_HAS_EXPIRED' || (data.daysToExpiry !== null && new Date(data.validTo!) < now);
    data.notYetValid = err === 'CERT_NOT_YET_VALID';
    data.selfSigned = /SELF_SIGNED/.test(err) || (!!c.issuer && JSON.stringify(c.issuer) === JSON.stringify(c.subject) && !authorized);
    const mismatch = tls.checkServerIdentity(host, c);
    data.hostnameMismatch = !!mismatch || err === 'ERR_TLS_CERT_ALTNAME_INVALID' || err === 'HOSTNAME_MISMATCH';
    data.hardFail = !authorized || data.expired || data.selfSigned || data.hostnameMismatch || data.notYetValid;

    if (data.expired) add('tls.expired', 100, 'critical', `The site's security certificate EXPIRED on ${data.validTo?.slice(0, 10)}. Browsers show a warning; do not enter data.`);
    if (data.selfSigned) add('tls.self_signed', 100, 'critical', 'The site uses a self-signed certificate that no trusted authority vouches for.');
    if (data.hostnameMismatch) add('tls.hostname_mismatch', 100, 'critical', `The certificate was issued for a different site (${data.subject ?? 'unknown'}), not ${host}.`);
    if (data.notYetValid) add('tls.not_yet_valid', 100, 'critical', 'The certificate is not valid yet.');
    if (!authorized && !data.expired && !data.selfSigned && !data.hostnameMismatch && !data.notYetValid)
      add('tls.untrusted', 90, 'critical', `The certificate is not trusted (${authorizationError}).`);
    if (!data.hardFail) {
      if (data.certAgeDays !== null && data.certAgeDays <= 7) add('tls.brand_new_cert', 25, 'medium', `The certificate was issued only ${data.certAgeDays} day(s) ago.`);
      if (data.daysToExpiry !== null && data.daysToExpiry < 7) add('tls.expiring_soon', 10, 'low', `The certificate expires in ${data.daysToExpiry} day(s).`);
      if (protocol && /TLSv1(\.0|\.1)?$/.test(protocol)) add('tls.old_protocol', 20, 'medium', `The site uses an outdated encryption protocol (${protocol}).`);
      add('tls.valid', 0, 'info', `Valid certificate issued by ${data.issuerOrg ?? data.issuer ?? 'a trusted authority'}.`);
    }
    if (!wasHttps) add('tls.http_link', 10, 'low', 'The link itself was plain HTTP even though the site supports HTTPS.');
  } catch (e) {
    const msg = errMsg(e);
    if (wasHttps) {
      data.hardFail = true;
      add('tls.handshake_failed', 80, 'high', `A secure (HTTPS) connection could not be made: ${msg}.`);
    } else {
      add('tls.no_https', 40, 'medium', 'The site does not offer HTTPS at all, so anything you type is sent unencrypted.');
    }
    return makeResult('tls', signals, data, Math.round(performance.now() - t0), { error: msg });
  }
  return makeResult('tls', signals, data, Math.round(performance.now() - t0));
}
