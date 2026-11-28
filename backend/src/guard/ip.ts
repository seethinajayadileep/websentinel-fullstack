import net from 'node:net';

/**
 * IP classification for SSRF defence. Everything that is not a public,
 * globally routable unicast address is blocked.
 */

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, o) => (acc << 8) + Number(o), 0) >>> 0;
}

const V4_BLOCKS: Array<[string, number, string]> = [
  ['0.0.0.0', 8, 'this-network'],
  ['10.0.0.0', 8, 'private'],
  ['100.64.0.0', 10, 'carrier-grade NAT'],
  ['127.0.0.0', 8, 'loopback'],
  ['169.254.0.0', 16, 'link-local / cloud metadata'],
  ['172.16.0.0', 12, 'private'],
  ['192.0.0.0', 24, 'IETF protocol assignments'],
  ['192.0.2.0', 24, 'documentation'],
  ['192.88.99.0', 24, '6to4 relay'],
  ['192.168.0.0', 16, 'private'],
  ['198.18.0.0', 15, 'benchmarking'],
  ['198.51.100.0', 24, 'documentation'],
  ['203.0.113.0', 24, 'documentation'],
  ['224.0.0.0', 4, 'multicast'],
  ['240.0.0.0', 4, 'reserved'],
];

export function classifyIPv4(ip: string): string | null {
  const n = ipv4ToInt(ip);
  for (const [base, bits, label] of V4_BLOCKS) {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    if ((n & mask) === (ipv4ToInt(base) & mask)) return label;
  }
  return null;
}

/** Expand an IPv6 address (incl. embedded dotted IPv4) to a BigInt. */
export function ipv6ToBigInt(ip: string): bigint {
  let addr = ip.toLowerCase();
  const zone = addr.indexOf('%');
  if (zone >= 0) addr = addr.slice(0, zone);
  // embedded IPv4 tail
  const v4 = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = ipv4ToInt(v4[1]);
    addr = addr.slice(0, -v4[1].length) + ((n >>> 16) & 0xffff).toString(16) + ':' + (n & 0xffff).toString(16);
  }
  const [head, tail] = addr.split('::');
  const h = head ? head.split(':') : [];
  const t = tail !== undefined ? (tail ? tail.split(':') : []) : [];
  const fill = addr.includes('::') ? 8 - h.length - t.length : 0;
  const groups = [...h, ...Array(fill).fill('0'), ...t];
  if (groups.length !== 8) throw new Error(`bad IPv6 ${ip}`);
  return groups.reduce((acc, g) => (acc << 16n) + BigInt(parseInt(g || '0', 16)), 0n);
}

function inV6(n: bigint, base: string, bits: number): boolean {
  const b = ipv6ToBigInt(base);
  const shift = BigInt(128 - bits);
  return n >> shift === b >> shift;
}

function v4FromLow32(n: bigint): string {
  const x = Number(n & 0xffffffffn);
  return [x >>> 24, (x >>> 16) & 255, (x >>> 8) & 255, x & 255].join('.');
}

export function classifyIPv6(ip: string): string | null {
  const n = ipv6ToBigInt(ip);
  if (n === 0n) return 'unspecified';
  if (n === 1n) return 'loopback';
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d -> check embedded IPv4
  if (inV6(n, '::ffff:0:0', 96) || inV6(n, '::', 96)) {
    const c = classifyIPv4(v4FromLow32(n));
    return c ? `IPv4-mapped ${c}` : 'IPv4-mapped/compatible address';
  }
  if (inV6(n, '64:ff9b::', 96) || inV6(n, '64:ff9b:1::', 48)) {
    const c = classifyIPv4(v4FromLow32(n));
    return c ? `NAT64 ${c}` : null;
  }
  if (inV6(n, '2002::', 16)) {
    const embedded = Number((n >> 80n) & 0xffffffffn);
    const v4 = [embedded >>> 24, (embedded >>> 16) & 255, (embedded >>> 8) & 255, embedded & 255].join('.');
    const c = classifyIPv4(v4);
    if (c) return `6to4 ${c}`;
  }
  if (inV6(n, 'fc00::', 7)) return 'unique-local (fc00::/7, incl. fd00::/8)';
  if (inV6(n, 'fe80::', 10)) return 'link-local';
  if (inV6(n, 'fec0::', 10)) return 'site-local (deprecated)';
  if (inV6(n, 'ff00::', 8)) return 'multicast';
  if (inV6(n, '2001:db8::', 32)) return 'documentation';
  if (inV6(n, '100::', 64)) return 'discard-only';
  if (inV6(n, '2001::', 23)) return 'IETF protocol assignments';
  return null;
}

/** Returns a human label if the IP must be blocked, otherwise null. */
export function blockedReason(ip: string): string | null {
  const fam = net.isIP(ip);
  if (fam === 4) return classifyIPv4(ip);
  if (fam === 6) return classifyIPv6(ip);
  return 'not a valid IP address';
}

export const isBlockedIp = (ip: string) => blockedReason(ip) !== null;
