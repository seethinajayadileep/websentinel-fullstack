import net from 'node:net';
import { domainToUnicode } from 'node:url';
import { parse } from 'tldts';
import { makeResult, type AnalyzerResult, type Signal } from '../types.js';
import { brandTokens, officialBrandFor, registrableDomain, type BrandEntry } from '../lib/brands.js';
import { DIGIT_SWAPS, FREE_HOSTING, HOMOGLYPHS, SUSPICIOUS_PATH_WORDS, SUSPICIOUS_TLDS, URL_SHORTENERS } from './lists.js';

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Map confusable unicode + digit swaps to plain latin "skeletons" (returns several variants). */
export function skeletons(label: string): string[] {
  let s = [...label.normalize('NFKC').toLowerCase()].map((c) => HOMOGLYPHS[c] ?? c).join('');
  s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // strip accents (é -> e)
  const out = new Set([s]);
  let swapped = s;
  for (const [re, rep] of DIGIT_SWAPS) swapped = swapped.replace(re, rep);
  out.add(swapped);
  out.add(s.replace(/1/g, 'i').replace(/0/g, 'o'));
  out.add(s.replace(/-/g, ''));
  out.add(swapped.replace(/-/g, ''));
  return [...out];
}

export interface LookalikeHit {
  brand: string;
  token: string;
  label: string;
  kind: 'homoglyph_or_digit_swap' | 'edit_distance' | 'brand_in_subdomain' | 'brand_in_path' | 'brand_combo' | 'exact_name_other_tld';
}

export function findLookalikes(hostname: string, pathAndQuery = ''): LookalikeHit[] {
  const host = hostname.toLowerCase();
  if (officialBrandFor(host)) return [];
  const unicodeHost = domainToUnicode(host) || host;
  const p = parse(unicodeHost);
  const mainLabel = (p.domainWithoutSuffix ?? '').split('.').pop() ?? '';
  const sub = p.subdomain ?? '';
  const hits: LookalikeHit[] = [];
  const tokens = brandTokens();
  const mainSkels = skeletons(mainLabel);
  for (const { token, brand } of tokens) {
    if (mainLabel === token) {
      // exact brand name on a non-official TLD, e.g. paypal.xyz / sbi.co (not in allowlist)
      hits.push({ brand: brand.brand, token, label: mainLabel, kind: 'exact_name_other_tld' });
      continue;
    }
    if (mainSkels.some((s) => s === token)) {
      hits.push({ brand: brand.brand, token, label: mainLabel, kind: 'homoglyph_or_digit_swap' });
      continue;
    }
    if (token.length >= 6 && mainSkels.some((s) => Math.abs(s.length - token.length) <= 1 && levenshtein(s, token) === 1)) {
      hits.push({ brand: brand.brand, token, label: mainLabel, kind: 'edit_distance' });
      continue;
    }
    // brand + extra words: sbi-kyc-update, paypal-secure-login
    if (mainSkels.some((s) => s !== token && ((token.length >= 5 && s.includes(token)) || s.split('-').includes(token)))) {
      hits.push({ brand: brand.brand, token, label: mainLabel, kind: 'brand_combo' });
      continue;
    }
    if (token.length >= 3 && sub && skeletons(sub.replace(/\./g, '-')).some((s) => s.split('-').includes(token) || (token.length >= 5 && s.includes(token)))) {
      hits.push({ brand: brand.brand, token, label: sub, kind: 'brand_in_subdomain' });
      continue;
    }
    if (token.length >= 5 && pathAndQuery.toLowerCase().includes(token)) {
      hits.push({ brand: brand.brand, token, label: 'path', kind: 'brand_in_path' });
    }
  }
  // de-duplicate by brand, keep strongest kind
  const order = ['homoglyph_or_digit_swap', 'edit_distance', 'brand_combo', 'exact_name_other_tld', 'brand_in_subdomain', 'brand_in_path'];
  const best = new Map<string, LookalikeHit>();
  for (const h of hits) {
    const cur = best.get(h.brand);
    if (!cur || order.indexOf(h.kind) < order.indexOf(cur.kind)) best.set(h.brand, h);
  }
  return [...best.values()];
}

export interface LexicalData {
  url: string;
  host: string;
  registrableDomain: string;
  length: number;
  hostLength: number;
  pathLength: number;
  hyphensInHost: number;
  digitsInHost: number;
  subdomainDepth: number;
  hasAt: boolean;
  isIpHost: boolean;
  isPunycode: boolean;
  unicodeHost: string;
  tld: string;
  suspiciousTld: boolean;
  shortener: boolean;
  freeHosting: string | null;
  pathKeywords: string[];
  lookalikes: LookalikeHit[];
  encodedChars: number;
  hasDoubleSlashInPath: boolean;
  queryParamCount: number;
  official: string | null;
}

/** Pure, offline analysis of the FULL URL (host + path + query). */
export function analyzeLexical(rawUrl: string, ms0 = performance.now()): AnalyzerResult<LexicalData> {
  const u = new URL(rawUrl);
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const p = parse(host, { allowPrivateDomains: true });
  const icann = parse(host);
  const reg = registrableDomain(host);
  const unicodeHost = domainToUnicode(host) || host;
  const pathQ = decodeURIComponentSafe(u.pathname + u.search);
  const official: BrandEntry | null = officialBrandFor(host);
  const signals: Signal[] = [];
  const add = (id: string, points: number, severity: Signal['severity'], reason: string) => signals.push({ id, points, severity, reason });

  const isIp = net.isIP(host) !== 0;
  const free = [...FREE_HOSTING].find((f) => host.endsWith('.' + f)) ?? null; // customer subdomains only, not the platform itself
  const tld = icann.publicSuffix?.split('.').pop() ?? '';
  const pathKeywords = SUSPICIOUS_PATH_WORDS.filter((w) => pathQ.toLowerCase().includes(w));
  const lookalikes = isIp ? [] : findLookalikes(host, pathQ);
  const subdomainDepth = (icann.subdomain ?? '').split('.').filter(Boolean).length;
  const hyphens = (icann.domainWithoutSuffix ?? '').split('-').length - 1 + ((icann.subdomain ?? '').match(/-/g)?.length ?? 0);
  const digits = (host.match(/\d/g) ?? []).length;
  const isPuny = host.split('.').some((l) => l.startsWith('xn--'));

  if (isIp) add('url.ip_host', 35, 'high', 'The link uses a raw IP address instead of a domain name, which real brands almost never do.');
  if (u.href.includes('@') && /@/.test(u.href.split('?')[0].replace(/^https?:\/\//, ''))) add('url.at_symbol', 20, 'medium', 'The link contains "@", a trick that can hide the real destination.');
  if (isPuny) {
    const containsConfusable = [...unicodeHost].some((c) => HOMOGLYPHS[c]);
    add('url.punycode', containsConfusable ? 35 : 12, containsConfusable ? 'high' : 'low',
      containsConfusable
        ? `The domain uses look-alike foreign letters (${unicodeHost}) that imitate normal English letters.`
        : `The domain uses an internationalised (punycode) name: ${unicodeHost}.`);
  }
  for (const h of lookalikes) {
    const map: Record<LookalikeHit['kind'], [number, string]> = {
      homoglyph_or_digit_swap: [45, `The domain "${h.label}" imitates ${h.brand} using swapped characters (e.g. 1 for l, 0 for o).`],
      edit_distance: [35, `The domain "${h.label}" is one letter away from ${h.brand}'s name.`],
      exact_name_other_tld: [20, `The domain uses ${h.brand}'s name ("${h.token}") on a domain that is not in ${h.brand}'s official list - verify it is genuine.`],
      brand_combo: [30, `The domain contains the brand name "${h.token}" (${h.brand}) but is not one of ${h.brand}'s official domains.`],
      brand_in_subdomain: [30, `The brand name "${h.token}" appears in the subdomain, but the real domain is ${reg}, not ${h.brand}.`],
      brand_in_path: [8, `The brand name "${h.token}" appears in the link path while the site is ${reg}.`],
    };
    const [pts, reason] = map[h.kind];
    add(`url.lookalike.${h.kind}`, pts, pts >= 30 ? 'high' : 'medium', reason);
  }
  if (URL_SHORTENERS.has(reg) || URL_SHORTENERS.has(host)) add('url.shortener', 15, 'medium', 'The link is a URL shortener, which hides the final destination.');
  if (free && !official) add('url.free_hosting', 18, 'medium', `The site is hosted on a free hosting / site-builder platform (${free}), often used for throwaway phishing pages.`);
  if (SUSPICIOUS_TLDS.has(tld) && !official) add('url.suspicious_tld', 8, 'low', `The ".${tld}" domain ending is frequently abused for scams.`);
  if (pathKeywords.length && !official) {
    add('url.path_keywords', Math.min(20, 6 + pathKeywords.length * 4), 'medium',
      `The link contains sensitive words often used in phishing (${pathKeywords.slice(0, 5).join(', ')}).`);
  }
  if (u.href.length > 120) add('url.long', u.href.length > 250 ? 10 : 5, 'low', `The link is unusually long (${u.href.length} characters).`);
  if (hyphens >= 3) add('url.many_hyphens', 10, 'low', `The domain has many hyphens (${hyphens}), common in fake "brand-secure-login" names.`);
  if (digits >= 5 && !isIp) add('url.many_digits', 6, 'low', `The domain has many digits (${digits}).`);
  if (subdomainDepth >= 4) add('url.deep_subdomains', 10, 'low', `The link has ${subdomainDepth} levels of subdomains, which can bury the real domain.`);
  const encoded = (u.href.match(/%[0-9a-f]{2}/gi) ?? []).length;
  if (encoded > 15) add('url.heavy_encoding', 6, 'low', 'The link contains heavy percent-encoding that can disguise its content.');
  if (/\/\//.test(u.pathname)) add('url.double_slash', 4, 'low', 'The link path contains "//", sometimes used to embed another URL.');
  if (/(https?:|www\.)/i.test(pathQ)) add('url.embedded_url', 8, 'low', 'The link carries another web address inside it (possible open redirect).');
  if (u.protocol === 'http:') add('url.no_https', 10, 'medium', 'The link uses plain HTTP, so data sent to it is not encrypted.');

  return makeResult('lexical', signals, {
    url: u.href,
    host,
    registrableDomain: reg,
    length: u.href.length,
    hostLength: host.length,
    pathLength: u.pathname.length + u.search.length,
    hyphensInHost: hyphens,
    digitsInHost: digits,
    subdomainDepth,
    hasAt: /@/.test(u.href.replace(/^https?:\/\//, '').split(/[?#]/)[0]),
    isIpHost: isIp,
    isPunycode: isPuny,
    unicodeHost,
    tld,
    suspiciousTld: SUSPICIOUS_TLDS.has(tld),
    shortener: URL_SHORTENERS.has(reg),
    freeHosting: free,
    pathKeywords,
    lookalikes,
    encodedChars: encoded,
    hasDoubleSlashInPath: /\/\//.test(u.pathname),
    queryParamCount: [...u.searchParams.keys()].length,
    official: official?.brand ?? null,
  }, Math.round(performance.now() - ms0));
  void p;
}

function decodeURIComponentSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
