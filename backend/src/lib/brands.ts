import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse } from 'tldts';

export interface BrandEntry {
  brand: string;
  category: string;
  country: string;
  keywords: string[];
  domains: string[];
}

interface OfficialFile {
  restricted_registries: { suffixes: string[] };
  brands: BrandEntry[];
}

const here = path.dirname(fileURLToPath(import.meta.url));
const dataPath = process.env.OFFICIAL_DOMAINS_PATH || path.resolve(here, '../../data/official-domains.json');
const file: OfficialFile = JSON.parse(readFileSync(dataPath, 'utf8'));

export const BRANDS = file.brands;
export const RESTRICTED_SUFFIXES = file.restricted_registries.suffixes;

/** ICANN registrable domain (eTLD+1), e.g. www.onlinesbi.sbi -> onlinesbi.sbi, sbi.bank.in -> sbi.bank.in */
export function registrableDomain(host: string): string {
  return parse(host).domain ?? host.toLowerCase();
}

/** Registrable domain including private suffixes (foo.github.io stays foo.github.io). */
export function siteDomain(host: string): string {
  return parse(host, { allowPrivateDomains: true }).domain ?? registrableDomain(host);
}

export function hostMatchesDomain(host: string, domain: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  const d = domain.toLowerCase();
  return h === d || h.endsWith('.' + d);
}

/** Brand whose official domain list covers this host, if any. */
export function officialBrandFor(host: string): BrandEntry | null {
  for (const b of BRANDS) if (b.domains.some((d) => hostMatchesDomain(host, d))) return b;
  return null;
}

export function isRestrictedRegistry(host: string): string | null {
  const ps = parse(host).publicSuffix ?? '';
  const hit = RESTRICTED_SUFFIXES.find((s) => ps === s || hostMatchesDomain(host, s));
  return hit ?? null;
}

const norm = (s: string) => s.toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();

/** Find a brand from a free-text name (AI claimed_brand, page title...). */
export function findBrandByName(name: string | null | undefined): BrandEntry | null {
  if (!name) return null;
  const n = norm(name);
  if (!n || n === 'none' || n === 'unknown' || n === 'n/a') return null;
  // exact brand / keyword match first, then whole-word containment
  for (const b of BRANDS) if (norm(b.brand) === n || b.keywords.some((k) => norm(k) === n)) return b;
  for (const b of BRANDS) {
    const keys = [b.brand, ...b.keywords].map(norm).filter((k) => k.length >= 3);
    if (keys.some((k) => new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(n))) return b;
  }
  return null;
}

/** Brands mentioned in a block of text, with hit counts (used on title / logo alt / headings). */
export function brandsMentioned(text: string): Array<{ brand: BrandEntry; hits: number }> {
  const t = ' ' + norm(text) + ' ';
  const out: Array<{ brand: BrandEntry; hits: number }> = [];
  for (const b of BRANDS) {
    let hits = 0;
    for (const k of [b.brand, ...b.keywords].map(norm)) {
      if (k.length < 3) continue;
      const re = new RegExp(`[^a-z0-9]${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^a-z0-9]`, 'g');
      hits += (t.match(re) ?? []).length;
    }
    if (hits) out.push({ brand: b, hits });
  }
  return out.sort((a, b) => b.hits - a.hits);
}

/** Distinctive name tokens for typosquat detection, e.g. "paypal", "onlinesbi", "hdfcbank". */
const GENERIC_TOKENS = new Set(['live', 'office', 'bank', 'meta', 'apple', 'outlook', 'android', 'skype', 'prime', 'retail', 'business', 'yono', 'money', 'direct', 'epf']);

let tokenCache: Array<{ token: string; brand: BrandEntry }> | null = null;
export function brandTokens(): Array<{ token: string; brand: BrandEntry }> {
  if (tokenCache) return tokenCache;
  const out: Array<{ token: string; brand: BrandEntry }> = [];
  const seen = new Set<string>();
  for (const b of BRANDS) {
    for (const d of b.domains) {
      const p = parse(d);
      const label = (p.domainWithoutSuffix ?? '').split('.').pop() ?? '';
      if (label.length >= 3 && !GENERIC_TOKENS.has(label) && !seen.has(label)) {
        seen.add(label);
        out.push({ token: label, brand: b });
      }
    }
    for (const k of b.keywords) {
      const t = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (t.length >= 5 && !GENERIC_TOKENS.has(t) && !seen.has(t)) {
        seen.add(t);
        out.push({ token: t, brand: b });
      }
    }
  }
  tokenCache = out;
  return out;
}
