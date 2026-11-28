/**
 * WebSentinel fusion weights (STARTER VALUES - not yet calibrated on a labelled dataset).
 *
 * Each analyzer emits signals with "category-local" points on a 0-100 scale.
 * For every category: raw = min(100, sum of its modules' signal points).
 * Final score = sum(weight * raw / 100) over categories.  Weights sum to 100.
 * If the AI module is skipped (no API key / no page content), the remaining
 * weights are re-normalised to 100 so the score stays on the same 0-100 scale.
 *
 * Threat-intelligence hits are not weighted: they are a hard override (High risk).
 */
export const CATEGORY_WEIGHTS = {
  brand: 20, //   brand-consistency engine (claimed brand vs real domain/cert/registrant)
  ai: 15, //      AI content scan verdict (OpenAI)
  tls: 15, //     certificate validity, age, protocol
  url: 15, //     full-URL lexical features + redirect chain
  domain: 13, //  domain age / registration status (RDAP / WHOIS)
  content: 12, // page structure: forms, sensitive fields, external posts, obfuscation
  dns: 7, //      MX/SPF/DMARC/DNSSEC, hosting reputation
  tech: 3, //     security headers, outdated software, phishing-kit markers
} as const;

export type Category = keyof typeof CATEGORY_WEIGHTS;

/** Which analyzer modules feed which category. */
export const MODULE_CATEGORY: Record<string, Category | null> = {
  brand: 'brand',
  ai: 'ai',
  tls: 'tls',
  lexical: 'url',
  redirects: 'url',
  domain: 'domain',
  page: 'content',
  dns: 'dns',
  tech: 'tech',
  threatIntel: null, // override only
  screenshot: null, // evidence only (optional)
};

export const TOTAL_WEIGHT = Object.values(CATEGORY_WEIGHTS).reduce((a, b) => a + b, 0);
if (TOTAL_WEIGHT !== 100) throw new Error(`CATEGORY_WEIGHTS must sum to 100 (got ${TOTAL_WEIGHT})`);

/** Floors / caps applied by hard overrides (score values). */
export const OVERRIDE_SCORES = {
  threatIntelFloor: 90,
  aiPhishingMismatchFloor: 85,
  impersonationFloor: 75,
  phishingKitFloor: 85,
  tlsHardFailFloor: 45,
  /** corroboration rules: a strong rule signal + a request for secrets */
  lookalikeFloor: 40,
  lookalikeWithSecretsFloor: 70,
  newDomainFloor: 40,
  newDomainWithSecretsFloor: 70,
  freeHostingRiskFloor: 40,
  ipHostFloor: 40,
} as const;
