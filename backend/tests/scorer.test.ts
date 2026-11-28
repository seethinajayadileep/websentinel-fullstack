import { describe, expect, it } from 'vitest';
import { scoreScan } from '../src/scoring/scorer.js';
import { CATEGORY_WEIGHTS } from '../src/scoring/weights.js';
import { analyzeBrand } from '../src/analyzers/brand.js';
import { aiSignals, type AiVerdict } from '../src/ai/contentScan.js';
import { makeResult, type Signal } from '../src/types.js';

const mod = (name: string, signals: Signal[] = [], data: Record<string, unknown> = {}, extra = {}) => makeResult(name, signals, data, 1, extra);
const sig = (id: string, points: number, severity: Signal['severity'] = 'medium'): Signal => ({ id, points, severity, reason: id });
const validTls = { available: true, hardFail: false };
const page = (sensitiveFields: string[] = []) => ({ content: { sensitiveFields } });

describe('fusion scorer', () => {
  it('weights sum to 100', () => {
    expect(Object.values(CATEGORY_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('expired certificate is NEVER Safe', () => {
    const r = scoreScan({ modules: { tls: mod('tls', [sig('tls.expired', 100, 'critical')], { available: true, hardFail: true }), ai: mod('ai', [], {}, { skipped: true }) } });
    expect(r.band).not.toBe('Safe');
    expect(r.score).toBeGreaterThanOrEqual(30);
  });

  it('expired certificate stays not-Safe even on an allowlisted domain', () => {
    const brand = analyzeBrand({ host: 'sbi.co.in' });
    const r = scoreScan({ modules: { tls: mod('tls', [sig('tls.expired', 100, 'critical')], { available: true, hardFail: true }), brand, ai: mod('ai', [], {}, { skipped: true }) } });
    expect(r.band).not.toBe('Safe');
  });

  it('allowlisted bank (.bank.in) with valid TLS is Safe even with noisy rule signals', () => {
    const brand = analyzeBrand({ host: 'sbi.bank.in', page: { title: 'State Bank of India', logoAlts: ['SBI logo'], headings: [], sensitiveFields: ['password'] } as any });
    expect(brand.data.allowlisted).toBe(true);
    const r = scoreScan({
      modules: {
        tls: mod('tls', [], validTls),
        domain: mod('domain', [sig('domain.young', 20, 'low')]),
        dns: mod('dns', [sig('dns.no_dmarc', 15), sig('dns.no_spf', 15)]),
        tech: mod('tech', [sig('tech.no_csp', 20), sig('tech.no_hsts', 25)]),
        lexical: mod('lexical', [sig('url.path_keywords', 30)]),
        brand,
        ai: mod('ai', [], {}, { skipped: true }),
      },
    });
    expect(r.band).toBe('Safe');
  });

  it('allowlisted domain + threat-intel hit is High risk (cap does not apply)', () => {
    const r = scoreScan({ modules: { tls: mod('tls', [], validTls), brand: analyzeBrand({ host: 'www.paypal.com' }), threatIntel: mod('threatIntel', [sig('intel.gsb', 100, 'critical')], { hit: true }) } });
    expect(r.band).toBe('High risk');
  });

  it('AI phishing (confidence >= 0.8) + brand mismatch -> High risk', () => {
    const verdict: AiVerdict = { claimed_brand: 'State Bank of India', page_purpose: 'Login', requests_sensitive_data: ['password', 'otp'], verdict: 'phishing', confidence: 0.92, reasons: ['Asks for OTP on unofficial domain'], injection_attempt_detected: false };
    const brand = analyzeBrand({ host: 'sbi-yono-kyc.top', ai: verdict, page: { title: 'SBI', logoAlts: [], headings: [], sensitiveFields: ['password', 'otp'] } as any });
    expect(brand.data.mismatch).toBe(true);
    const r = scoreScan({ modules: { tls: mod('tls', [], validTls), ai: mod('ai', aiSignals(verdict), { skipped: false, verdict }), brand, page: mod('page', [], page(['password', 'otp'])) } });
    expect(r.band).toBe('High risk');
    expect(r.overrides.join(' ')).toMatch(/AI judged the page phishing/);
  });

  it('threat-intel hit alone -> High risk', () => {
    const r = scoreScan({ modules: { tls: mod('tls', [], validTls), threatIntel: mod('threatIntel', [sig('intel.openphish', 100, 'critical')], { hit: true }) } });
    expect(r.band).toBe('High risk');
    expect(r.score).toBeGreaterThanOrEqual(65);
  });

  it('clean site is Safe and AI skipped re-normalises weights', () => {
    const r = scoreScan({ modules: { tls: mod('tls', [], validTls), ai: mod('ai', [], {}, { skipped: true }) } });
    expect(r.band).toBe('Safe');
    expect(r.aiUsed).toBe(false);
    const eff = r.categories.filter((c) => !c.skipped).reduce((s, c) => s + c.effectiveWeight, 0);
    expect(Math.round(eff)).toBe(100);
  });

  it('top reasons are ordered by impact', () => {
    const r = scoreScan({ modules: { tls: mod('tls', [], validTls), tech: mod('tech', [sig('tech.no_csp', 20)]), domain: mod('domain', [sig('domain.very_new', 70, 'high')]) } });
    expect(r.topReasons[0].signal).toBe('domain.very_new');
  });

  it('bands follow thresholds', async () => {
    const { bandFor } = await import('../src/scoring/scorer.js');
    expect(bandFor(0)).toBe('Safe');
    expect(bandFor(29)).toBe('Safe');
    expect(bandFor(30)).toBe('Suspicious');
    expect(bandFor(64)).toBe('Suspicious');
    expect(bandFor(65)).toBe('High risk');
  });
});
