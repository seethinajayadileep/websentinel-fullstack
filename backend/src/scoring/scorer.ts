import { config } from '../config.js';
import type { AnalyzerResult, Band, Signal } from '../types.js';
import { CATEGORY_WEIGHTS, MODULE_CATEGORY, OVERRIDE_SCORES, type Category } from './weights.js';

export interface CategoryScore {
  category: Category;
  weight: number;
  effectiveWeight: number;
  raw: number;
  contribution: number;
  modules: string[];
  skipped: boolean;
}

export interface RankedReason {
  module: string;
  signal: string;
  severity: Signal['severity'];
  impact: number;
  reason: string;
}

export interface ScoreResult {
  score: number;
  band: Band;
  baseScore: number;
  aiUsed: boolean;
  overrides: string[];
  topReasons: RankedReason[];
  positives: string[];
  categories: CategoryScore[];
  bands: { safeBelow: number; highAtOrAbove: number; calibrated: false };
}

export function bandFor(score: number): Band {
  if (score >= config.bandHighAt) return 'High risk';
  if (score >= config.bandSuspiciousAt) return 'Suspicious';
  return 'Safe';
}

export interface ScoreInputs {
  modules: Record<string, AnalyzerResult<any> | undefined>;
}

/**
 * Fusion scorer: weighted rule categories + AI category -> 0-100, then hard overrides.
 */
export function scoreScan({ modules }: ScoreInputs): ScoreResult {
  const aiUsed = !!modules.ai && !modules.ai.skipped;
  const cats = Object.keys(CATEGORY_WEIGHTS) as Category[];
  const activeWeight = cats.reduce((s, c) => s + (c === 'ai' && !aiUsed ? 0 : CATEGORY_WEIGHTS[c]), 0);
  const scale = 100 / activeWeight;

  const categories: CategoryScore[] = cats.map((c) => {
    const mods = Object.entries(MODULE_CATEGORY).filter(([, cat]) => cat === c).map(([m]) => m);
    const skipped = c === 'ai' && !aiUsed;
    const raw = Math.min(100, mods.reduce((s, m) => s + Math.max(0, modules[m]?.points ?? 0), 0));
    const effectiveWeight = skipped ? 0 : CATEGORY_WEIGHTS[c] * scale;
    return { category: c, weight: CATEGORY_WEIGHTS[c], effectiveWeight: round1(effectiveWeight), raw, contribution: round1((effectiveWeight * raw) / 100), modules: mods, skipped };
  });
  const baseScore = Math.round(categories.reduce((s, c) => s + c.contribution, 0));

  // ---- ranked reasons by impact on the score ----
  const reasons: RankedReason[] = [];
  const positives: string[] = [];
  for (const [name, res] of Object.entries(modules)) {
    if (!res) continue;
    const cat = MODULE_CATEGORY[name];
    const w = cat ? categories.find((c) => c.category === cat)!.effectiveWeight : 100;
    for (const s of res.signals) {
      if (s.points <= 0) {
        if (s.severity === 'info') positives.push(s.reason);
        continue;
      }
      reasons.push({ module: name, signal: s.id, severity: s.severity, impact: round1((w * Math.min(100, s.points)) / 100), reason: s.reason });
    }
  }

  // ---- hard overrides ----
  const overrides: string[] = [];
  let score = baseScore;
  const floor = (v: number, why: string) => {
    if (score < v) score = v;
    overrides.push(why);
  };
  const tls = modules.tls?.data as { hardFail?: boolean; available?: boolean } | undefined;
  const brand = modules.brand?.data as { mismatch?: boolean; allowlisted?: boolean; knownBrand?: string | null } | undefined;
  const ai = modules.ai?.data as { verdict?: { verdict: string; confidence: number } | null } | undefined;
  const intelHit = !!(modules.threatIntel?.data as { hit?: boolean } | undefined)?.hit;
  const sig = (id: string) => Object.values(modules).some((m) => m?.signals.some((s) => s.id === id));

  if (intelHit) floor(OVERRIDE_SCORES.threatIntelFloor, 'Listed on a threat-intelligence blocklist -> High risk.');
  if (aiUsed && ai?.verdict?.verdict === 'phishing' && ai.verdict.confidence >= 0.8 && brand?.mismatch)
    floor(OVERRIDE_SCORES.aiPhishingMismatchFloor, 'AI judged the page phishing with high confidence AND the claimed brand does not match the domain -> High risk.');
  if (sig('brand.mismatch_sensitive'))
    floor(OVERRIDE_SCORES.impersonationFloor, 'Brand impersonation while asking for passwords/OTP/card details -> High risk.');
  // secrets requested by the page (form analysis or AI)
  const pageSens: string[] = (modules.page?.data as any)?.content?.sensitiveFields ?? [];
  const aiSens: string[] = ai?.verdict ? ((ai.verdict as any).requests_sensitive_data ?? []) : [];
  const asksSecrets = [...pageSens, ...aiSens].some((k) => ['password', 'otp', 'card', 'aadhaar', 'pan', 'bank', 'crypto_wallet'].includes(k));
  const lookalike = ['url.lookalike.homoglyph_or_digit_swap', 'url.lookalike.edit_distance', 'url.lookalike.brand_combo', 'url.lookalike.brand_in_subdomain'].some(sig) || (sig('url.punycode') && (modules.lexical?.signals.find((s) => s.id === 'url.punycode')?.points ?? 0) >= 30);
  if (lookalike && asksSecrets) floor(OVERRIDE_SCORES.lookalikeWithSecretsFloor, 'Look-alike brand domain that asks for sensitive data -> High risk.');
  else if (lookalike) floor(OVERRIDE_SCORES.lookalikeFloor, 'Domain imitates a known brand -> at least Suspicious.');
  if (sig('domain.very_new') && asksSecrets) floor(OVERRIDE_SCORES.newDomainWithSecretsFloor, 'Domain registered less than 30 days ago and asks for sensitive data -> High risk.');
  else if (sig('domain.very_new')) floor(OVERRIDE_SCORES.newDomainFloor, 'Domain registered less than 30 days ago -> at least Suspicious.');
  if (sig('url.free_hosting') && (asksSecrets || sig('tls.brand_new_cert'))) floor(OVERRIDE_SCORES.freeHostingRiskFloor, 'Throwaway free-hosting site that is brand new or asks for sensitive data -> at least Suspicious.');
  if (sig('url.ip_host')) floor(OVERRIDE_SCORES.ipHostFloor, 'Raw IP address instead of a domain name -> at least Suspicious.');
  if (sig('tech.phishing_kit')) floor(OVERRIDE_SCORES.phishingKitFloor, 'Known phishing-kit markers found in the page -> High risk.');
  if (tls?.hardFail) floor(Math.max(OVERRIDE_SCORES.tlsHardFailFloor, config.bandSuspiciousAt), 'Invalid, expired, self-signed or mismatched TLS certificate -> never Safe (at least Suspicious).');

  // allowlisted official domain + valid TLS -> cap at Safe unless a threat-intel hit
  const tlsValid = tls?.available && !tls.hardFail;
  if (brand?.allowlisted && tlsValid && !intelHit && score >= config.bandSuspiciousAt) {
    score = config.bandSuspiciousAt - 1;
    overrides.push(`Official ${brand.knownBrand ?? ''} domain from the allowlist with a valid certificate -> capped at Safe.`.replace('  ', ' '));
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  const band = bandFor(score);

  // overrides that fired should explain first
  const ordered = reasons.sort((a, b) => b.impact - a.impact || sevRank(b.severity) - sevRank(a.severity));
  return {
    score,
    band,
    baseScore,
    aiUsed,
    overrides: overrides.filter((o) => !(o.startsWith('Invalid') && !tls?.hardFail)),
    topReasons: ordered.slice(0, 8),
    positives: positives.slice(0, 8),
    categories,
    bands: { safeBelow: config.bandSuspiciousAt, highAtOrAbove: config.bandHighAt, calibrated: false },
  };
}

const sevRank = (s: Signal['severity']) => ({ info: 0, low: 1, medium: 2, high: 3, critical: 4 })[s];
const round1 = (n: number) => Math.round(n * 10) / 10;
