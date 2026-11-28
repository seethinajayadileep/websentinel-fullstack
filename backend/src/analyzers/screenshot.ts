import { config } from '../config.js';
import { resolveAndCheck, validateUrlObject } from '../guard/url.js';
import { errMsg } from '../lib/util.js';
import { makeResult, type AnalyzerResult } from '../types.js';

/**
 * OPTIONAL headless-browser screenshot (ENABLE_SCREENSHOT=true + `npm i playwright && npx playwright install chromium`).
 * Off by default. Every browser request is re-checked by the SSRF guard via page.route().
 * Note: the browser does its own DNS, so the guard check here is a best-effort filter, not IP pinning;
 * run it in an isolated container/network if you enable it in production.
 */
export async function captureScreenshot(url: string): Promise<AnalyzerResult<{ jpegBase64: string | null }>> {
  const t0 = performance.now();
  if (!config.enableScreenshot) return makeResult('screenshot', [], { jpegBase64: null }, 0, { skipped: true, error: 'ENABLE_SCREENSHOT is off' });
  let browser: any;
  try {
    const modName = 'playwright';
    const pw: any = await import(modName).catch(() => null);
    if (!pw) return makeResult('screenshot', [], { jpegBase64: null }, 0, { skipped: true, error: 'playwright is not installed' });
    browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, javaScriptEnabled: true });
    await page.route('**/*', async (route: any) => {
      try {
        const u = new URL(route.request().url());
        if (u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
        const v = validateUrlObject(u);
        await resolveAndCheck(v.host);
        return route.continue();
      } catch {
        return route.abort();
      }
    });
    await page.goto(url, { timeout: 10_000, waitUntil: 'domcontentloaded' });
    const buf: Buffer = await page.screenshot({ type: 'jpeg', quality: 50 });
    return makeResult('screenshot', [], { jpegBase64: buf.toString('base64') }, Math.round(performance.now() - t0));
  } catch (e) {
    return makeResult('screenshot', [], { jpegBase64: null }, Math.round(performance.now() - t0), { skipped: true, error: errMsg(e) });
  } finally {
    await browser?.close().catch(() => {});
  }
}
