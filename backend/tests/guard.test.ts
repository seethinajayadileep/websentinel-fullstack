import { describe, expect, it, vi } from 'vitest';

const mockLookup = vi.hoisted(() => ({ impl: null as null | ((h: string) => Promise<Array<{ address: string; family: 4 | 6 }>>) }));
vi.mock('../src/lib/resolver.js', async (orig) => {
  const real = await orig<typeof import('../src/lib/resolver.js')>();
  return { ...real, lookupAll: (h: string) => (mockLookup.impl ? mockLookup.impl(h) : real.lookupAll(h)) };
});
import { parseUserUrl, resolveAndCheck, GuardError } from '../src/guard/url.js';
import { blockedReason } from '../src/guard/ip.js';

const rejectCode = (u: string) => {
  try {
    parseUserUrl(u);
    return 'ACCEPTED';
  } catch (e) {
    return (e as GuardError).code;
  }
};

describe('safe URL guard - static checks', () => {
  it.each([
    ['ftp://example.com/file', 'scheme_not_allowed'],
    ['file:///etc/passwd', 'scheme_not_allowed'],
    ['javascript:alert(1)', 'scheme_not_allowed'],
    ['data:text/html,<script>alert(1)</script>', 'scheme_not_allowed'],
    ['gopher://example.com', 'scheme_not_allowed'],
    ['http://user:pass@example.com/', 'credentials_in_url'],
    ['http://admin@example.com/', 'credentials_in_url'],
    ['http://example.com:22/', 'port_not_allowed'],
    ['http://example.com:6379/', 'port_not_allowed'],
    ['http://localhost/', 'blocked_host'],
    ['http://foo.localhost/', 'blocked_host'],
    ['http://metadata.google.internal/', 'blocked_host'],
    ['http://intranet/', 'blocked_host'],
    ['http://printer.local/', 'blocked_host'],
  ])('rejects %s', (u, code) => expect(rejectCode(u)).toBe(code));

  it.each([
    'http://127.0.0.1/',
    'http://127.1/', // short form
    'http://2130706433/', // decimal
    'http://0x7f000001/', // hex
    'http://0x7f.0.0.1/', // hex octet
    'http://0177.0.0.1/', // octal
    'http://017700000001/', // octal whole
    'http://0.0.0.0/',
    'http://10.0.0.5/',
    'http://172.16.3.4/',
    'http://192.168.1.1/',
    'http://100.64.0.1/', // CGNAT
    'http://169.254.169.254/latest/meta-data/', // AWS/GCP/Azure metadata
    'http://[::1]/',
    'http://[::]/',
    'http://[::ffff:127.0.0.1]/', // IPv4-mapped
    'http://[::ffff:7f00:1]/', // IPv4-mapped hex
    'http://[::ffff:169.254.169.254]/',
    'http://[fd00::1]/', // ULA
    'http://[fc00::1]/',
    'http://[fe80::1]/', // link-local
    'http://[ff02::1]/', // multicast
    'http://224.0.0.1/', // multicast
    'http://255.255.255.255/',
    'http://198.18.0.1/', // benchmarking
    'http://[64:ff9b::a9fe:a9fe]/', // NAT64 of 169.254.169.254
    'http://[2002:7f00:1::]/', // 6to4 of 127.0.0.1
  ])('rejects non-public IP form %s', (u) => expect(rejectCode(u)).toBe('blocked_ip'));

  it('rejects over-long URLs', () => expect(rejectCode('https://example.com/' + 'a'.repeat(5000))).toBe('url_too_long'));
  it('rejects whitespace / control characters', () => expect(rejectCode('https://exa mple.com')).toBe('invalid_url'));
  it('rejects garbage', () => expect(rejectCode('http://')).toBe('invalid_url'));

  it('accepts normal URLs and keeps the full path + query', () => {
    const v = parseUserUrl('https://example.com/login/verify?next=/account#x');
    expect(v.url.pathname).toBe('/login/verify');
    expect(v.url.search).toBe('?next=/account');
  });
  it('adds https:// to bare domains', () => {
    expect(parseUserUrl('sbi.co.in').url.href).toBe('https://sbi.co.in/');
    expect(parseUserUrl('example.com:8443/x').url.port).toBe('8443');
  });
  it('accepts public IPs', () => expect(rejectCode('http://8.8.8.8/')).toBe('ACCEPTED'));
});

describe('IP classification', () => {
  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '2404:6800:4009:80b::200e'])('public %s allowed', (ip) => expect(blockedReason(ip)).toBeNull());
  it.each(['127.0.0.1', '10.1.2.3', '169.254.169.254', '::1', '::ffff:10.0.0.1', 'fd12:3456::1', 'fe80::abcd', '100.100.100.100'])('private %s blocked', (ip) => expect(blockedReason(ip)).not.toBeNull());
});

describe('DNS-based checks (rebinding / private resolution)', () => {
  it('rejects a hostname that resolves to a private address', async () => {
    mockLookup.impl = async () => [{ address: '93.184.216.34', family: 4 }, { address: '127.0.0.1', family: 4 }];
    await expect(resolveAndCheck('evil-rebind.example')).rejects.toMatchObject({ code: 'blocked_ip' });
    mockLookup.impl = null;
  });
  it('rejects metadata resolution', async () => {
    mockLookup.impl = async () => [{ address: '169.254.169.254', family: 4 }];
    await expect(resolveAndCheck('metadata.attacker.example')).rejects.toMatchObject({ code: 'blocked_ip' });
    mockLookup.impl = null;
  });
  it('accepts a hostname that resolves only to public addresses', async () => {
    mockLookup.impl = async () => [{ address: '93.184.216.34', family: 4 }];
    await expect(resolveAndCheck('example.com')).resolves.toMatchObject({ address: '93.184.216.34' });
    mockLookup.impl = null;
  });
});
