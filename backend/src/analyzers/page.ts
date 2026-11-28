import { parse as parseHtml, type HTMLElement } from 'node-html-parser';
import { safeFetch, type SafeFetchResult } from '../guard/fetch.js';
import { officialBrandFor, registrableDomain, siteDomain } from '../lib/brands.js';
import { errMsg } from '../lib/util.js';
import { makeResult, type AnalyzerResult, type Signal } from '../types.js';

export interface FormInfo {
  action: string | null;
  actionResolved: string | null;
  method: string;
  external: boolean;
  insecureAction: boolean;
  inputs: Array<{ type: string; name: string | null; placeholder: string | null; autocomplete: string | null }>;
  sensitive: string[];
}

export interface PageContent {
  title: string | null;
  metaDescription: string | null;
  generator: string | null;
  text: string;
  textLength: number;
  headings: string[];
  forms: FormInfo[];
  sensitiveFields: string[];
  externalFormPosts: string[];
  logoAlts: string[];
  favicon: string | null;
  faviconExternal: boolean;
  links: { total: number; external: number; empty: number; externalDomains: string[]; sample: string[] };
  iframes: number;
  hiddenIframes: number;
  metaRefresh: string | null;
  scripts: { inline: number; external: number; obfuscationHints: string[] };
  html: string;
}

export interface PageData {
  fetched: boolean;
  finalUrl: string | null;
  status: number | null;
  ip: string | null;
  contentType: string | null;
  bytes: number;
  truncated: boolean;
  headers: Record<string, string>;
  content: PageContent | null;
}

export interface RedirectData {
  chain: SafeFetchResult['chain'];
  hops: number;
  loop: boolean;
  tooMany: boolean;
  crossDomain: boolean;
  finalDomain: string | null;
  domainsVisited: string[];
  downgradedToHttp: boolean;
}

const SENSITIVE_PATTERNS: Array<[string, RegExp]> = [
  ['password', /pass(word|wd|code)?|pwd|pin\b|mpin|login.?pin/i],
  ['otp', /\botp\b|one.?time|verification.?code|sms.?code|2fa|auth.?code/i],
  ['card', /card.?(no|num)|cc.?(num|no)|cvv|cvc|expiry|exp.?(date|month|year)|debit|credit/i],
  ['aadhaar', /aadh?aar|uid(ai)?\b/i],
  ['pan', /\bpan\b|pan.?(no|card|number)/i],
  ['bank', /account.?(no|num)|ifsc|net.?banking|customer.?id|user.?id|upi/i],
  ['email', /e-?mail/i],
  ['phone', /mobile|phone|tel\b/i],
];

function textOf(el: HTMLElement | null | undefined): string {
  return (el?.text ?? '').replace(/\s+/g, ' ').trim();
}

export function extractContent(html: string, baseUrl: string): PageContent {
  const root = parseHtml(html, { comment: false, blockTextElements: { script: true, style: true, noscript: true, pre: true } });
  const base = new URL(baseUrl);
  const baseSite = siteDomain(base.hostname);
  const abs = (href: string | undefined | null): URL | null => {
    if (!href) return null;
    try {
      return new URL(href, base);
    } catch {
      return null;
    }
  };

  const title = textOf(root.querySelector('title')) || null;
  const metaDescription = root.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() || null;
  const generator = root.querySelector('meta[name="generator"]')?.getAttribute('content')?.trim() || null;
  const refresh = root.querySelector('meta[http-equiv="refresh"]')?.getAttribute('content') ?? root.querySelector('meta[http-equiv="Refresh"]')?.getAttribute('content') ?? null;

  const scripts = root.querySelectorAll('script');
  const inlineJs = scripts.filter((s) => !s.getAttribute('src')).map((s) => s.text).join('\n');
  const obf: string[] = [];
  if (/\beval\s*\(/.test(inlineJs)) obf.push('eval()');
  if (/atob\s*\(|unescape\s*\(|String\.fromCharCode\(/.test(inlineJs)) obf.push('decoding functions (atob/unescape/fromCharCode)');
  if (/document\.write\s*\(\s*(unescape|atob)/.test(inlineJs)) obf.push('document.write of decoded content');
  if (/[A-Za-z0-9+/]{400,}={0,2}/.test(inlineJs)) obf.push('large base64 blob');
  if (/event\.button\s*==\s*2|contextmenu.*preventDefault|oncontextmenu\s*=\s*["']?return false/i.test(html)) obf.push('right-click disabled');
  if (/api\.telegram\.org\/bot/i.test(html)) obf.push('sends data to a Telegram bot');

  // visible text
  for (const sel of ['script', 'style', 'noscript', 'svg', 'template']) root.querySelectorAll(sel).forEach((n) => n.remove());
  const body = root.querySelector('body') ?? root;
  const fullText = textOf(body);
  const text = fullText.slice(0, 6000);
  const headings = root.querySelectorAll('h1,h2,h3').map(textOf).filter(Boolean).slice(0, 15);

  const forms: FormInfo[] = root.querySelectorAll('form').slice(0, 20).map((f) => {
    const action = f.getAttribute('action') ?? null;
    const resolved = action && !/^\s*(javascript:|#)/i.test(action) ? abs(action) : abs(baseUrl);
    const inputs = f.querySelectorAll('input,select,textarea').slice(0, 50).map((i) => ({
      type: (i.getAttribute('type') || i.tagName.toLowerCase()).toLowerCase(),
      name: i.getAttribute('name') ?? i.getAttribute('id') ?? null,
      placeholder: i.getAttribute('placeholder') ?? null,
      autocomplete: i.getAttribute('autocomplete') ?? null,
    }));
    const sensitive = new Set<string>();
    for (const inp of inputs) {
      if (inp.type === 'password') sensitive.add('password');
      if (['hidden', 'submit', 'button', 'checkbox', 'radio'].includes(inp.type)) continue;
      const hay = `${inp.name ?? ''} ${inp.placeholder ?? ''} ${inp.autocomplete ?? ''}`;
      if (/cc-number|cc-csc|cc-exp/.test(inp.autocomplete ?? '')) sensitive.add('card');
      if (inp.autocomplete === 'one-time-code') sensitive.add('otp');
      for (const [k, re] of SENSITIVE_PATTERNS) if (re.test(hay)) sensitive.add(k);
    }
    const external = !!resolved && /^https?:$/.test(resolved.protocol) && siteDomain(resolved.hostname) !== baseSite;
    return {
      action,
      actionResolved: resolved?.href ?? null,
      method: (f.getAttribute('method') || 'get').toLowerCase(),
      external: external || (!!action && /^mailto:/i.test(action)),
      insecureAction: resolved?.protocol === 'http:',
      inputs,
      sensitive: [...sensitive],
    };
  });
  // password fields outside <form> (JS-driven login pages)
  const looseSensitive = new Set<string>();
  if (root.querySelectorAll('input[type="password"]').length && !forms.some((f) => f.sensitive.includes('password'))) looseSensitive.add('password');
  for (const i of root.querySelectorAll('input')) {
    const hay = `${i.getAttribute('name') ?? ''} ${i.getAttribute('placeholder') ?? ''} ${i.getAttribute('autocomplete') ?? ''}`;
    for (const [k, re] of SENSITIVE_PATTERNS) if (['otp', 'card', 'aadhaar', 'pan'].includes(k) && re.test(hay)) looseSensitive.add(k);
  }
  const sensitiveFields = [...new Set([...forms.flatMap((f) => f.sensitive), ...looseSensitive])];

  const logoAlts = root
    .querySelectorAll('img')
    .filter((i) => /logo|brand/i.test(`${i.getAttribute('alt') ?? ''} ${i.getAttribute('src') ?? ''} ${i.getAttribute('class') ?? ''} ${i.getAttribute('id') ?? ''}`))
    .map((i) => (i.getAttribute('alt') || i.getAttribute('src') || '').trim())
    .filter(Boolean)
    .slice(0, 10);
  const favEl = root.querySelector('link[rel~="icon"]') ?? root.querySelector('link[rel="shortcut icon"]');
  const fav = abs(favEl?.getAttribute('href'));

  const anchors = root.querySelectorAll('a');
  const extDomains = new Set<string>();
  let external = 0;
  let empty = 0;
  const sample: string[] = [];
  for (const a of anchors) {
    const href = a.getAttribute('href');
    if (!href || href === '#' || /^javascript:/i.test(href)) {
      empty++;
      continue;
    }
    const u = abs(href);
    if (!u || !/^https?:$/.test(u.protocol)) continue;
    if (siteDomain(u.hostname) !== baseSite) {
      external++;
      extDomains.add(registrableDomain(u.hostname));
    }
    if (sample.length < 25) sample.push(u.href);
  }
  const iframes = root.querySelectorAll('iframe');
  const hiddenIframes = iframes.filter((f) => /display\s*:\s*none|visibility\s*:\s*hidden/i.test(f.getAttribute('style') ?? '') || f.getAttribute('width') === '0' || f.getAttribute('height') === '0').length;

  return {
    title,
    metaDescription,
    generator,
    text,
    textLength: fullText.length,
    headings,
    forms,
    sensitiveFields,
    externalFormPosts: forms.filter((f) => f.external).map((f) => f.actionResolved ?? f.action ?? ''),
    logoAlts,
    favicon: fav?.href ?? null,
    faviconExternal: !!fav && siteDomain(fav.hostname) !== baseSite,
    links: { total: anchors.length, external, empty, externalDomains: [...extDomains].slice(0, 30), sample },
    iframes: iframes.length,
    hiddenIframes,
    metaRefresh: refresh,
    scripts: { inline: scripts.filter((s) => !s.getAttribute('src')).length, external: scripts.filter((s) => s.getAttribute('src')).length, obfuscationHints: obf },
    html,
  };
}

export async function fetchPage(url: string): Promise<{ result: SafeFetchResult | null; error?: string; ms: number }> {
  const t0 = performance.now();
  try {
    let result = await safeFetch(url);
    // follow a meta-refresh "redirect page" (small HTML whose only job is to bounce) once, through the guard
    const m = result.body.length < 8000 ? result.body.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["']?\s*\d+\s*;\s*url=([^"'>\s]+)/i) : null;
    if (m && result.chain.length < 5) {
      try {
        const next = new URL(m[1].replace(/&amp;/g, '&'), result.finalUrl);
        if (next.href !== result.finalUrl && /^https?:$/.test(next.protocol)) {
          const prevChain = result.chain;
          prevChain[prevChain.length - 1] = { ...prevChain[prevChain.length - 1], location: `${next.href} (meta refresh)` };
          const second = await safeFetch(next, { maxRedirects: Math.max(0, 5 - prevChain.length) });
          result = { ...second, requestedUrl: url, chain: [...prevChain, ...second.chain] };
        }
      } catch {
        /* keep the first page */
      }
    }
    return { result, ms: Math.round(performance.now() - t0) };
  } catch (e) {
    return { result: null, error: errMsg(e), ms: Math.round(performance.now() - t0) };
  }
}

export function analyzeRedirects(inputUrl: string, fetched: SafeFetchResult | null, ms: number, error?: string): AnalyzerResult<RedirectData> {
  const signals: Signal[] = [];
  const add = (id: string, points: number, severity: Signal['severity'], reason: string) => signals.push({ id, points, severity, reason });
  if (!fetched) {
    return makeResult('redirects', [], { chain: [], hops: 0, loop: false, tooMany: false, crossDomain: false, finalDomain: null, domainsVisited: [], downgradedToHttp: false }, ms, { error: error ?? 'page not fetched' });
  }
  const startDomain = registrableDomain(new URL(inputUrl).hostname);
  const domains = [...new Set(fetched.chain.map((h) => registrableDomain(new URL(h.url).hostname)))];
  const finalDomain = registrableDomain(new URL(fetched.finalUrl).hostname);
  const hops = fetched.chain.filter((h) => h.location).length;
  const crossDomain = finalDomain !== startDomain;
  const downgraded = fetched.chain.some((h, i) => i > 0 && h.url.startsWith('http:') && fetched.chain[i - 1].url.startsWith('https:'));
  if (fetched.redirectLoop) add('redirect.loop', 30, 'medium', 'The site keeps redirecting in a loop, so its final page could not be loaded.');
  if (fetched.tooManyRedirects) add('redirect.too_many', 35, 'medium', `The link goes through more than ${hops} redirects, a common way to hide the destination.`);
  const startBrand = officialBrandFor(new URL(inputUrl).hostname);
  const sameBrand = !!startBrand && startBrand === officialBrandFor(new URL(fetched.finalUrl).hostname);
  if (crossDomain && sameBrand) add('redirect.same_brand', 0, 'info', `Redirects between ${startBrand!.brand}'s official domains (${startDomain} -> ${finalDomain}).`);
  else if (crossDomain) add('redirect.cross_domain', domains.length > 2 ? 40 : 25, 'medium', `The link redirects from ${startDomain} to a different site: ${finalDomain}${domains.length > 2 ? ` (via ${domains.length - 2} other site(s))` : ''}.`);
  if (downgraded) add('redirect.https_downgrade', 30, 'medium', 'A redirect downgraded the connection from HTTPS to unencrypted HTTP.');
  if (hops >= 3 && !fetched.tooManyRedirects) add('redirect.many', 10, 'low', `The link passed through ${hops} redirects.`);
  return makeResult('redirects', signals, { chain: fetched.chain, hops, loop: fetched.redirectLoop, tooMany: fetched.tooManyRedirects, crossDomain, finalDomain, domainsVisited: domains, downgradedToHttp: downgraded }, ms);
}

export function analyzePage(fetched: SafeFetchResult | null, ms: number, error?: string): AnalyzerResult<PageData> {
  const t0 = performance.now();
  const signals: Signal[] = [];
  const add = (id: string, points: number, severity: Signal['severity'], reason: string) => signals.push({ id, points, severity, reason });
  if (!fetched) {
    return makeResult('page', [], { fetched: false, finalUrl: null, status: null, ip: null, contentType: null, bytes: 0, truncated: false, headers: {}, content: null }, ms, { error: error ?? 'not fetched' });
  }
  const isHtml = /html|xml/i.test(fetched.contentType) || (!fetched.contentType && /<html|<body|<form/i.test(fetched.body));
  const content = isHtml && fetched.body ? extractContent(fetched.body, fetched.finalUrl) : null;
  const finalHttp = fetched.finalUrl.startsWith('http:');
  if (content) {
    const s = content.sensitiveFields;
    if (s.includes('password') && finalHttp) add('page.password_over_http', 60, 'high', 'The page asks for a password over an unencrypted (HTTP) connection.');
    if (content.externalFormPosts.length && content.forms.some((f) => f.external && f.sensitive.length))
      add('page.external_sensitive_form', 55, 'high', `A form asking for sensitive details sends them to a different website (${hostOf(content.externalFormPosts[0])}).`);
    else if (content.externalFormPosts.length) add('page.external_form', 15, 'low', `A form on the page submits to another website (${hostOf(content.externalFormPosts[0])}).`);
    if (content.forms.some((f) => f.insecureAction && f.sensitive.length) && !finalHttp) add('page.insecure_form_action', 40, 'high', 'A form sends sensitive data to an unencrypted http:// address.');
    const highRisk = s.filter((x) => ['card', 'otp', 'aadhaar', 'pan', 'bank'].includes(x));
    if (highRisk.length) add('page.asks_sensitive', 20 + highRisk.length * 8, 'medium', `The page asks for highly sensitive information: ${highRisk.join(', ')}.`);
    if (s.includes('password') && content.textLength < 400 && content.links.total < 5) add('page.bare_login', 20, 'medium', 'The page is almost nothing but a login form, with very little other content or links.');
    if (content.hiddenIframes) add('page.hidden_iframe', 20, 'medium', `The page contains ${content.hiddenIframes} hidden frame(s).`);
    if (content.metaRefresh && /url=/i.test(content.metaRefresh) && content.textLength > 0) add('page.meta_refresh', 10, 'low', 'The page auto-redirects you elsewhere with a meta refresh.');
    if (content.scripts.obfuscationHints.length) add('page.obfuscation', Math.min(40, 12 * content.scripts.obfuscationHints.length), 'medium', `The page uses code-hiding tricks: ${content.scripts.obfuscationHints.join(', ')}.`);
    if (content.links.total >= 10 && content.links.empty / content.links.total > 0.6) add('page.dead_links', 15, 'low', 'Most links on the page lead nowhere - typical of cloned phishing pages.');
    if (content.faviconExternal && s.includes('password')) add('page.external_favicon', 10, 'low', 'The login page loads its icon from another website (possible copied brand assets).');
  }
  if (fetched.status >= 400) add('page.http_error', 5, 'info', `The site answered with HTTP ${fetched.status}.`);
  if (fetched.truncated) add('page.truncated', 0, 'info', 'The page was larger than the 2 MB analysis limit and was truncated.');
  return makeResult('page', signals, {
    fetched: true, finalUrl: fetched.finalUrl, status: fetched.status, ip: fetched.ip, contentType: fetched.contentType, bytes: fetched.bodyBytes,
    truncated: fetched.truncated, headers: fetched.headers, content,
  }, ms + Math.round(performance.now() - t0));
}

function hostOf(u: string): string {
  try {
    return new URL(u).hostname;
  } catch {
    return u;
  }
}
