import { describe, expect, it } from 'vitest';
import { analyzeLexical, findLookalikes, skeletons } from '../src/analyzers/lexical.js';

const ids = (u: string) => analyzeLexical(u).signals.map((s) => s.id);

describe('lexical / homoglyph analysis', () => {
  it('detects digit swaps (paypa1, g00gle)', () => {
    expect(findLookalikes('paypa1.com').map((h) => h.kind)).toContain('homoglyph_or_digit_swap');
    expect(findLookalikes('www.g00gle.com')[0]?.brand).toBe('Google');
    expect(findLookalikes('rnicrosoft.com')[0]?.brand).toBe('Microsoft');
  });
  it('detects Cyrillic homoglyph punycode (xn--pple-43d.com = аpple)', () => {
    const r = analyzeLexical('https://xn--pple-43d.com/');
    expect(r.data.unicodeHost).toBe('аpple.com');
    expect(ids('https://xn--pple-43d.com/')).toContain('url.punycode');
    expect(r.signals.find((s) => s.id === 'url.punycode')!.points).toBeGreaterThanOrEqual(30);
  });
  it('skeletons map confusables to latin', () => {
    expect(skeletons('pаypаl')).toContain('paypal'); // Cyrillic а
    expect(skeletons('hdfcbank')).toContain('hdfcbank');
  });
  it('detects brand + extra words and suspicious TLD (sbi-kyc-update.xyz)', () => {
    const s = ids('https://sbi-kyc-update.xyz/');
    expect(s).toContain('url.suspicious_tld');
    expect(findLookalikes('sbi-kyc-update.xyz').length).toBeGreaterThan(0);
  });
  it('detects brand in subdomain (paypal.com.secure-login.top)', () => {
    expect(ids('https://paypal.com.secure-login.top/')).toContain('url.lookalike.brand_in_subdomain');
  });
  it('one-letter typo (hdfcbamk.com)', () => {
    expect(findLookalikes('hdfcbamk.com')[0]?.kind).toBe('edit_distance');
  });
  it('analyses the FULL URL path, not just the domain', () => {
    const r = analyzeLexical('https://example-shop.top/secure/login/verify-account?session=1');
    expect(r.data.pathKeywords).toEqual(expect.arrayContaining(['login', 'verify', 'secure', 'account']));
    expect(ids(r.data.url)).toContain('url.path_keywords');
  });
  it('flags raw IP hosts, @ tricks, shorteners and free hosting', () => {
    expect(ids('http://45.33.32.156/login')).toContain('url.ip_host');
    expect(ids('https://bit.ly/abc')).toContain('url.shortener');
    expect(ids('https://axis-kyc.firebaseapp.com/')).toContain('url.free_hosting');
  });
  it('does not flag official domains (incl. .bank.in)', () => {
    for (const u of ['https://sbi.bank.in/', 'https://www.onlinesbi.sbi/', 'https://www.hdfcbank.com/', 'https://accounts.google.com/signin', 'https://www.paypal.com/in/signin']) {
      const r = analyzeLexical(u);
      expect(r.data.lookalikes, u).toHaveLength(0);
      expect(r.points, u).toBe(0);
    }
  });
});
