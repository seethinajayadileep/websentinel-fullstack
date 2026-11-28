import { brandsMentioned, findBrandByName, hostMatchesDomain, isRestrictedRegistry, officialBrandFor, registrableDomain, type BrandEntry } from '../lib/brands.js';
import { makeResult, type AnalyzerResult, type Signal } from '../types.js';
import type { AiVerdict } from '../ai/contentScan.js';
import type { PageContent } from './page.js';
import type { TlsData } from './tls.js';
import type { DomainData } from './domain.js';

/**
 * Brand-consistency engine (core novelty of WebSentinel):
 * the brand a page CLAIMS to be (AI + title + logo + headings) must agree with
 * WHERE it is actually hosted (registrable domain, certificate identity, registrant org,
 * official-domain allowlist / restricted registries like .bank.in).
 */

export interface BrandData {
  claimedBrand: string | null;
  claimedBrandSource: 'ai' | 'title_logo' | 'none';
  knownBrand: string | null;
  officialDomains: string[];
  host: string;
  registrableDomain: string;
  officialBrandForHost: string | null;
  restrictedRegistry: string | null;
  allowlisted: boolean;
  consistent: boolean | null;
  mismatch: boolean;
  evidence: string[];
}

const normTok = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function analyzeBrand(input: {
  host: string;
  ai?: AiVerdict | null;
  page?: PageContent | null;
  tls?: TlsData | null;
  domain?: DomainData | null;
}): AnalyzerResult<BrandData> {
  const t0 = performance.now();
  const { host, ai, page, tls, domain } = input;
  const reg = registrableDomain(host);
  const officialForHost = officialBrandFor(host);
  const restricted = isRestrictedRegistry(host);
  const evidence: string[] = [];
  const signals: Signal[] = [];
  const add = (id: string, points: number, severity: Signal['severity'], reason: string) => signals.push({ id, points, severity, reason });
  const sensitive = new Set([...(page?.sensitiveFields ?? []), ...(ai?.requests_sensitive_data ?? [])]);
  const asksSecrets = ['password', 'otp', 'card', 'aadhaar', 'pan', 'bank', 'crypto_wallet'].some((k) => sensitive.has(k));

  // 1) What brand does the page claim to be?
  let claimed: string | null = null;
  let source: BrandData['claimedBrandSource'] = 'none';
  let known: BrandEntry | null = null;
  if (ai?.claimed_brand) {
    claimed = ai.claimed_brand;
    source = 'ai';
    known = findBrandByName(ai.claimed_brand);
  }
  let titleLogoOnly = false;
  if (!claimed && page) {
    const strong = brandsMentioned(`${page.title ?? ''} | ${page.logoAlts.join(' | ')}`);
    const weak = brandsMentioned(page.headings.join(' | '));
    const top = strong[0] ?? weak[0];
    if (top) {
      known = top.brand;
      claimed = top.brand.brand;
      source = 'title_logo';
      titleLogoOnly = true;
      evidence.push(`Brand "${top.brand.brand}" found in page title/logo/headings.`);
    }
  }

  // 2) Is the host official?
  const allowlisted = !!officialForHost;
  if (officialForHost) evidence.push(`${host} is in the official-domain list for ${officialForHost.brand}.`);
  if (restricted) evidence.push(`${reg} is under the restricted registry zone .${restricted} (only vetted organisations can register).`);

  let consistent: boolean | null = null;
  let mismatch = false;
  if (known) {
    const ok = known.domains.some((d) => hostMatchesDomain(host, d));
    if (ok) {
      consistent = true;
      evidence.push(`Claimed brand ${known.brand} matches the official domain ${reg}.`);
      add('brand.consistent', 0, 'info', `The page claims to be ${known.brand} and is hosted on ${known.brand}'s official domain.`);
    } else if (officialForHost && officialForHost !== known) {
      // e.g. a Google page that mentions YouTube - both official, different brand entries
      consistent = true;
      evidence.push(`Host belongs to ${officialForHost.brand}; page mentions ${known.brand}.`);
    } else if (restricted === 'bank.in' && known.category === 'bank') {
      consistent = null;
      evidence.push(`Bank brand on a .bank.in domain not yet in the allowlist - likely a genuine bank domain; add it to data/official-domains.json after verifying.`);
      add('brand.unlisted_bank_in', 10, 'low', `${reg} is a .bank.in domain (RBI-regulated banks only) but is not in WebSentinel's list for ${known.brand}.`);
    } else {
      consistent = false;
      mismatch = true;
      const certOrg = tls?.subjectOrg && normTok(tls.subjectOrg).includes(normTok(known.brand).slice(0, 6));
      if (certOrg) evidence.push(`Certificate organisation "${tls!.subjectOrg}" does mention the brand - partial consistency.`);
      const official = known.domains.slice(0, 3).join(', ');
      if (asksSecrets && !titleLogoOnly) {
        add('brand.mismatch_sensitive', certOrg ? 60 : 100, 'critical', `The page pretends to be ${known.brand} and asks for ${[...sensitive].filter((s) => s !== 'email' && s !== 'phone').join('/') || 'your details'}, but it is NOT on ${known.brand}'s official website (${official}). It is on ${host}.`);
      } else if (asksSecrets) {
        add('brand.mismatch_sensitive', certOrg ? 50 : 85, 'high', `The page shows ${known.brand}'s name and asks for sensitive data, but it is hosted on ${host}, not ${known.brand}'s official domain (${official}).`);
      } else if (!titleLogoOnly) {
        add('brand.mismatch', certOrg ? 25 : 50, 'medium', `The page presents itself as ${known.brand} but is hosted on ${host}, not on ${known.brand}'s official domain (${official}).`);
      } else {
        add('brand.mention_other_domain', 15, 'low', `The page mentions ${known.brand} but is hosted on ${host}.`);
        mismatch = false; // a mere mention is not an impersonation claim
      }
    }
  } else if (claimed) {
    // brand not in our list: check the domain / certificate / registrant for the name
    const tok = normTok(claimed);
    const label = normTok(reg.split('.')[0]);
    const inDomain = tok.length >= 3 && (label.includes(tok.slice(0, Math.max(3, Math.min(tok.length, 8)))) || tok.includes(label));
    const inCert = !!tls?.subjectOrg && normTok(tls.subjectOrg).includes(tok.slice(0, 6));
    const inSans = (tls?.sans ?? []).some((s) => normTok(s).includes(tok.slice(0, 6)));
    const inRegistrant = !!domain?.registrantOrg && normTok(domain.registrantOrg).includes(tok.slice(0, 6));
    if (inDomain || inCert || inSans || inRegistrant) {
      consistent = true;
      evidence.push(`Claimed brand "${claimed}" is consistent with ${[inDomain && 'domain', inCert && 'certificate org', inSans && 'certificate SAN', inRegistrant && 'registrant'].filter(Boolean).join(', ')}.`);
    } else {
      consistent = false;
      if (asksSecrets) {
        mismatch = true;
        add('brand.unverified_claim', 35, 'medium', `The page claims to be "${claimed}" and asks for sensitive data, but nothing in the domain (${reg}) or certificate confirms that identity.`);
      } else {
        evidence.push(`Claimed brand "${claimed}" not reflected in domain - no sensitive data requested, so treated as informational.`);
      }
    }
  }
  if (allowlisted && consistent !== false) consistent = consistent ?? true;

  return makeResult('brand', signals, {
    claimedBrand: claimed,
    claimedBrandSource: source,
    knownBrand: known?.brand ?? null,
    officialDomains: known?.domains ?? [],
    host,
    registrableDomain: reg,
    officialBrandForHost: officialForHost?.brand ?? null,
    restrictedRegistry: restricted,
    allowlisted,
    consistent,
    mismatch,
    evidence,
  }, Math.round(performance.now() - t0));
}
