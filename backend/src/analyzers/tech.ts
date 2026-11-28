import { makeResult, type AnalyzerResult, type Signal } from '../types.js';

export interface TechData {
  server: string | null;
  poweredBy: string | null;
  generator: string | null;
  technologies: Array<{ name: string; category: string; version?: string; evidence: string }>;
  securityHeaders: Record<string, boolean>;
  missingSecurityHeaders: string[];
  cookiesWithoutSecure: number;
}

const FINGERPRINTS: Array<{ name: string; category: string; html?: RegExp; header?: [string, RegExp]; version?: RegExp }> = [
  { name: 'WordPress', category: 'CMS', html: /wp-content\/|wp-includes\//i, version: /ver=(\d+\.\d+(?:\.\d+)?)/ },
  { name: 'Joomla', category: 'CMS', html: /\/media\/jui\/|Joomla!/i },
  { name: 'Drupal', category: 'CMS', html: /Drupal\.settings|\/sites\/default\/files/i, header: ['x-generator', /drupal/i] },
  { name: 'Shopify', category: 'E-commerce', html: /cdn\.shopify\.com/i, header: ['x-shopid', /./] },
  { name: 'Magento', category: 'E-commerce', html: /Mage\.Cookies|\/static\/version\d+\/frontend\//i },
  { name: 'Wix', category: 'Site builder', html: /static\.wixstatic\.com|wix-code/i },
  { name: 'Squarespace', category: 'Site builder', html: /static1\.squarespace\.com/i },
  { name: 'Webflow', category: 'Site builder', html: /webflow\.js|data-wf-page/i },
  { name: 'Next.js', category: 'Framework', html: /\/_next\/static|__NEXT_DATA__/i, header: ['x-powered-by', /next\.js/i] },
  { name: 'Nuxt', category: 'Framework', html: /\/_nuxt\/|__NUXT__/i },
  { name: 'React', category: 'JS library', html: /data-reactroot|react(-dom)?(\.production)?(\.min)?\.js|__REACT_DEVTOOLS/i },
  { name: 'Angular', category: 'Framework', html: /ng-version=|ng-app/i, version: /ng-version="([\d.]+)"/ },
  { name: 'Vue.js', category: 'JS library', html: /data-v-[0-9a-f]{8}|vue(\.min)?\.js/i },
  { name: 'jQuery', category: 'JS library', html: /jquery[.-]?(\d+\.\d+\.\d+)?(\.min)?\.js/i, version: /jquery[.-](\d+\.\d+\.\d+)/i },
  { name: 'Bootstrap', category: 'UI', html: /bootstrap(\.min)?\.(css|js)/i },
  { name: 'Laravel', category: 'Framework', header: ['set-cookie', /laravel_session/i] },
  { name: 'PHP', category: 'Language', header: ['x-powered-by', /php/i], version: /PHP\/([\d.]+)/i },
  { name: 'ASP.NET', category: 'Framework', header: ['x-powered-by', /asp\.net/i] },
  { name: 'Express', category: 'Framework', header: ['x-powered-by', /express/i] },
  { name: 'Cloudflare', category: 'CDN', header: ['server', /cloudflare/i] },
  { name: 'Akamai', category: 'CDN', header: ['server', /akamai/i] },
  { name: 'Vercel', category: 'Hosting', header: ['server', /vercel/i] },
  { name: 'Netlify', category: 'Hosting', header: ['server', /netlify/i] },
  { name: 'nginx', category: 'Web server', header: ['server', /nginx/i], version: /nginx\/([\d.]+)/i },
  { name: 'Apache', category: 'Web server', header: ['server', /apache/i], version: /Apache\/([\d.]+)/i },
  { name: 'Microsoft IIS', category: 'Web server', header: ['server', /iis/i] },
  { name: 'Google reCAPTCHA', category: 'Security', html: /recaptcha\/api\.js|g-recaptcha/i },
  { name: 'Google Analytics', category: 'Analytics', html: /googletagmanager\.com|google-analytics\.com/i },
  { name: 'Phishing kit marker', category: 'Threat', html: /(16shop|kr3pto|xbalti|z118|ex-robotos)/i },
];

const SEC_HEADERS = ['strict-transport-security', 'content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy'];

export function analyzeTech(headers: Record<string, string>, html: string, generator: string | null, ms0 = performance.now()): AnalyzerResult<TechData> {
  const techs: TechData['technologies'] = [];
  for (const f of FINGERPRINTS) {
    let evidence = '';
    let src = '';
    if (f.html && f.html.test(html)) {
      evidence = 'HTML';
      src = html;
    }
    if (f.header && headers[f.header[0]] && f.header[1].test(headers[f.header[0]])) {
      evidence = `header ${f.header[0]}`;
      src = headers[f.header[0]];
    }
    if (evidence) techs.push({ name: f.name, category: f.category, version: f.version ? src.match(f.version)?.[1] : undefined, evidence });
  }
  if (generator && !techs.some((t) => generator.toLowerCase().includes(t.name.toLowerCase())))
    techs.push({ name: generator, category: 'Generator', evidence: 'meta generator' });

  const sec: Record<string, boolean> = {};
  for (const h of SEC_HEADERS) sec[h] = !!headers[h];
  if (!sec['x-frame-options'] && /frame-ancestors/i.test(headers['content-security-policy'] ?? '')) sec['x-frame-options'] = true;
  const missing = SEC_HEADERS.filter((h) => !sec[h]);
  const cookies = (headers['set-cookie'] ?? '').split(/,(?=\s*[^;,=\s]+=)/).filter((c) => c.trim());
  const insecureCookies = cookies.filter((c) => !/;\s*secure/i.test(c)).length;

  const signals: Signal[] = [];
  const add = (id: string, points: number, severity: Signal['severity'], reason: string) => signals.push({ id, points, severity, reason });
  if (techs.some((t) => t.category === 'Threat')) add('tech.phishing_kit', 100, 'critical', 'The page contains markers of a known phishing kit.');
  if (!sec['strict-transport-security']) add('tech.no_hsts', 25, 'low', 'The site does not enforce HTTPS with an HSTS header.');
  if (!sec['content-security-policy']) add('tech.no_csp', 20, 'low', 'The site has no Content-Security-Policy header.');
  if (!sec['x-frame-options']) add('tech.no_xfo', 15, 'low', 'The site does not block being embedded in other pages (clickjacking protection).');
  if (!sec['x-content-type-options']) add('tech.no_xcto', 10, 'info', 'The X-Content-Type-Options header is missing.');
  const wp = techs.find((t) => t.name === 'WordPress' && t.version);
  if (wp && Number(wp.version!.split('.')[0]) < 6) add('tech.outdated_cms', 20, 'medium', `The site runs an old WordPress version (${wp.version}).`);
  const php = techs.find((t) => t.name === 'PHP' && t.version);
  if (php && /^[5-7]\./.test(php.version!)) add('tech.outdated_php', 15, 'low', `The server reveals an outdated PHP version (${php.version}).`);
  const jq = techs.find((t) => t.name === 'jQuery' && t.version);
  if (jq && /^1\./.test(jq.version!)) add('tech.outdated_jquery', 10, 'low', `The page uses an outdated jQuery (${jq.version}).`);

  return makeResult('tech', signals, {
    server: headers['server'] ?? null,
    poweredBy: headers['x-powered-by'] ?? null,
    generator,
    technologies: techs,
    securityHeaders: sec,
    missingSecurityHeaders: missing,
    cookiesWithoutSecure: insecureCookies,
  }, Math.round(performance.now() - ms0));
}
