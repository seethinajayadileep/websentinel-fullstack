import PDFDocument from 'pdfkit';
import type { ScanResult } from '../scan.js';

const COLORS: Record<string, string> = { Safe: '#1e8e3e', Suspicious: '#e37400', 'High risk': '#d93025' };

/** Render a scan result as a PDF report. Returns a Buffer. */
export function renderReport(scan: ScanResult & { id?: string }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `WebSentinel report - ${scan.host}`, Author: 'WebSentinel' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const W = doc.page.width - 96;
    const color = COLORS[scan.band] ?? '#333';

    // header
    doc.rect(0, 0, doc.page.width, 70).fill('#0b1f3a');
    doc.fillColor('#fff').font('Helvetica-Bold').fontSize(22).text('WebSentinel', 48, 20);
    doc.font('Helvetica').fontSize(10).text('Website Security Assessment Report', 48, 46);
    doc.fillColor('#000').moveDown(2);
    doc.y = 90;

    doc.font('Helvetica-Bold').fontSize(11).text('Scanned URL: ', { continued: true }).font('Helvetica').text(scan.url, { width: W });
    if (scan.finalUrl && scan.finalUrl !== scan.url) doc.font('Helvetica-Bold').text('Final URL: ', { continued: true }).font('Helvetica').text(scan.finalUrl, { width: W });
    doc.font('Helvetica-Bold').text('Scanned at: ', { continued: true }).font('Helvetica').text(`${new Date(scan.scannedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`);
    if (scan.id) doc.font('Helvetica-Bold').text('Report ID: ', { continued: true }).font('Helvetica').text(scan.id);
    doc.moveDown(0.8);

    // gauge
    const gx = 48 + 70;
    const gy = doc.y + 70;
    const r = 60;
    const arc = (from: number, to: number, c: string) => {
      const a0 = Math.PI + (from / 100) * Math.PI;
      const a1 = Math.PI + (to / 100) * Math.PI;
      doc.save().lineWidth(14).strokeColor(c);
      doc.moveTo(gx + r * Math.cos(a0), gy + r * Math.sin(a0));
      const steps = 30;
      for (let i = 1; i <= steps; i++) {
        const a = a0 + ((a1 - a0) * i) / steps;
        doc.lineTo(gx + r * Math.cos(a), gy + r * Math.sin(a));
      }
      doc.stroke().restore();
    };
    arc(0, scan.bands.safeBelow, '#cdebd3');
    arc(scan.bands.safeBelow, scan.bands.highAtOrAbove, '#fde3c2');
    arc(scan.bands.highAtOrAbove, 100, '#f8cfcb');
    const na = Math.PI + (scan.score / 100) * Math.PI;
    doc.save().lineWidth(3).strokeColor('#222').moveTo(gx, gy).lineTo(gx + (r - 8) * Math.cos(na), gy + (r - 8) * Math.sin(na)).stroke().restore();
    doc.circle(gx, gy, 4).fill('#222');
    doc.fillColor(color).font('Helvetica-Bold').fontSize(30).text(`${scan.score}/100`, gx + 100, gy - 60);
    doc.fontSize(18).text(scan.band.toUpperCase(), gx + 100, gy - 25);
    doc.fillColor('#555').font('Helvetica').fontSize(8).text(`Risk score: 0 = no risk signals, 100 = maximum risk. Bands: Safe < ${scan.bands.safeBelow}, Suspicious ${scan.bands.safeBelow}-${scan.bands.highAtOrAbove - 1}, High risk >= ${scan.bands.highAtOrAbove} (uncalibrated).`, gx + 100, gy + 2, { width: W - 170 });
    doc.fillColor('#000');
    doc.y = gy + 30;
    doc.x = 48;

    doc.font('Helvetica').fontSize(10).text(scan.summary, { width: W });
    doc.moveDown(0.6);

    const section = (title: string) => {
      if (doc.y > doc.page.height - 120) doc.addPage();
      doc.moveDown(0.4).font('Helvetica-Bold').fontSize(13).fillColor('#0b1f3a').text(title, 48).fillColor('#000');
      doc.moveTo(48, doc.y + 2).lineTo(48 + W, doc.y + 2).strokeColor('#ccc').stroke();
      doc.moveDown(0.4);
    };
    const bullet = (t: string, c = '#000') => {
      if (doc.y > doc.page.height - 70) doc.addPage();
      doc.font('Helvetica').fontSize(9.5).fillColor(c).text(`-  ${t}`, 56, doc.y, { width: W - 8 }).fillColor('#000');
    };

    if (scan.overrides.length) {
      section('Decisive rules applied');
      scan.overrides.forEach((o) => bullet(o));
    }
    section('Top reasons (ordered by impact)');
    if (!scan.topReasons.length) bullet('No risk signals were raised.');
    scan.topReasons.forEach((r) => bullet(`[${r.severity.toUpperCase()}] ${r.reason}  (impact ${r.impact})`, r.severity === 'critical' || r.severity === 'high' ? '#a50e0e' : '#000'));
    if (scan.positives.length) {
      section('Positive findings');
      scan.positives.forEach((p) => bullet(p, '#1e6b33'));
    }

    section('Score breakdown by category');
    doc.font('Helvetica-Bold').fontSize(9);
    const cols = [48, 170, 250, 330, 410];
    const yH = doc.y;
    ['Category', 'Weight', 'Risk (0-100)', 'Points', 'Status'].forEach((h, i) => doc.text(h, cols[i], yH));
    doc.font('Helvetica');
    for (const c of scan.categories) {
      const y = doc.y + 2;
      doc.text(c.category, cols[0], y);
      doc.text(String(c.effectiveWeight), cols[1], y);
      doc.text(String(c.raw), cols[2], y);
      doc.text(String(c.contribution), cols[3], y);
      doc.text(c.skipped ? 'skipped' : 'used', cols[4], y);
    }
    doc.text(`Base score ${scan.baseScore}; final score ${scan.score} after decisive rules.${scan.aiUsed ? '' : ' AI content scan was not used (no API key), weights re-normalised.'}`, 48, doc.y + 4, { width: W });

    section('Module details');
    const m = scan.modules as Record<string, any>;
    const d = (k: string) => m[k]?.data ?? {};
    const tls = d('tls');
    bullet(`TLS: ${tls.available ? `${tls.hardFail ? 'INVALID' : 'valid'} certificate, issuer ${tls.issuerOrg ?? tls.issuer ?? '-'}, subject ${tls.subject ?? '-'}, valid to ${tls.validTo?.slice(0, 10) ?? '-'} (${tls.daysToExpiry ?? '-'} days left)${tls.authorizationError ? `, error ${tls.authorizationError}` : ''}` : `not available${m.tls?.error ? ` (${m.tls.error})` : ''}`}`);
    const dom = d('domain');
    bullet(`Domain: ${dom.domain ?? scan.registrableDomain}, created ${dom.createdAt?.slice(0, 10) ?? 'unknown'}${dom.ageDays != null ? ` (${dom.ageDays} days old)` : ''}, registrar ${dom.registrar ?? '-'}, source ${dom.source ?? '-'}`);
    const dns = d('dns');
    bullet(`DNS: A ${(dns.a ?? []).slice(0, 3).join(', ') || '-'}; MX ${dns.mx?.length ? 'yes' : 'no'}; SPF ${dns.spf ? 'yes' : 'no'}; DMARC ${dns.dmarc ? 'yes' : 'no'}; DNSSEC ${dns.dnssec === null || dns.dnssec === undefined ? 'unknown' : dns.dnssec ? 'yes' : 'no'}; hosting ${dns.hosting?.org ?? '-'} ${dns.hosting?.country ? `(${dns.hosting.country})` : ''}`);
    const red = d('redirects');
    bullet(`Redirects: ${red.hops ?? 0} hop(s)${red.loop ? ', LOOP detected' : ''}${red.crossDomain ? `, ends on ${red.finalDomain}` : ''}`);
    const lex = d('lexical');
    bullet(`URL: ${lex.length ?? '-'} chars, ${lex.isIpHost ? 'IP host, ' : ''}${lex.lookalikes?.length ? `look-alike of ${lex.lookalikes.map((l: any) => l.brand).join(', ')}, ` : ''}keywords: ${lex.pathKeywords?.join(', ') || 'none'}`);
    const pg = d('page');
    bullet(`Page: HTTP ${pg.status ?? '-'}, title "${pg.content?.title ?? '-'}", ${pg.content?.forms?.length ?? 0} form(s), sensitive fields: ${pg.content?.sensitiveFields?.join(', ') || 'none'}`);
    const tech = d('tech');
    bullet(`Technology: ${(tech.technologies ?? []).map((t: any) => t.name + (t.version ? ' ' + t.version : '')).join(', ') || '-'}; missing security headers: ${(tech.missingSecurityHeaders ?? []).join(', ') || 'none'}`);
    const ti = d('threatIntel');
    bullet(`Threat intelligence: ${(ti.sources ?? []).map((s: any) => `${s.source}: ${s.status}`).join('; ') || '-'}`);
    const ai = d('ai');
    bullet(`AI content scan: ${ai.verdict ? `${ai.verdict.verdict} (${Math.round(ai.verdict.confidence * 100)}%), claimed brand ${ai.verdict.claimed_brand ?? 'none'}` : `skipped${m.ai?.error ? ` - ${m.ai.error}` : ''}`}`);
    const br = d('brand');
    bullet(`Brand consistency: claimed ${br.claimedBrand ?? 'none'} (${br.claimedBrandSource ?? '-'}), ${br.allowlisted ? `official domain of ${br.officialBrandForHost}` : br.mismatch ? 'MISMATCH with domain' : br.consistent ? 'consistent' : 'no brand claim'}`);
    bullet(`Timings (ms): ${Object.entries(scan.timings).map(([k, v]) => `${k} ${v}`).join(', ')}`);

    section('Disclaimer');
    doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#444').text(scan.disclaimer, 48, doc.y, { width: W });
    doc.end();
  });
}
