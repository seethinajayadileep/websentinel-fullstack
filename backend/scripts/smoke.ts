/**
 * Smoke test against a RUNNING server (npm run dev / npm start).
 *   API=http://localhost:8080 npx tsx scripts/smoke.ts [url ...]
 * Prints a markdown table and saves a sample PDF report for the first successful scan.
 */
import { writeFileSync } from 'node:fs';

const API = process.env.API || 'http://localhost:8080';
const targets = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['google.com', 'github.com', 'sbi.co.in', 'https://expired.badssl.com', 'https://self-signed.badssl.com', 'http://127.0.0.1', 'http://169.254.169.254'];
const pdfFor = process.env.PDF_FOR || 'https://expired.badssl.com';
const pdfOut = process.env.PDF_OUT || 'WebSentinel_sample_report.pdf';

const rows: string[] = ['| URL | Score | Band | Top reason | Decisive rule | Time (ms) |', '|---|---|---|---|---|---|'];
const health = await (await fetch(`${API}/api/health`)).json();
console.log('health:', JSON.stringify(health));
for (const url of targets) {
  const t0 = Date.now();
  const res = await fetch(`${API}/api/scan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) });
  const body = (await res.json()) as any;
  const ms = Date.now() - t0;
  if (res.status !== 200) {
    rows.push(`| ${url} | - | BLOCKED (${res.status} ${body.error}) | ${body.message} | SSRF guard | ${ms} |`);
    continue;
  }
  const top = body.topReasons?.[0]?.reason ?? body.positives?.[0] ?? '-';
  rows.push(`| ${url} | ${body.score} | ${body.band} | ${String(top).replace(/\|/g, '/')} | ${(body.overrides ?? []).join(' ').replace(/\|/g, '/') || '-'} | ${body.timings?.total ?? ms} |`);
  if (url === pdfFor) {
    const pdf = await fetch(`${API}/api/scan/${body.id}/report.pdf`);
    writeFileSync(pdfOut, Buffer.from(await pdf.arrayBuffer()));
    console.log(`saved ${pdfOut} (scan ${body.id})`);
  }
}
console.log(rows.join('\n'));
