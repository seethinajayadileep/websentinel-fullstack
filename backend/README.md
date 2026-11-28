# WebSentinel Backend

**WebSentinel: Website Security Assessment System for Detecting Phishing and Suspicious Websites** - backend API.

Node.js 20+ · TypeScript · Fastify 5 · Prisma (SQLite by default, PostgreSQL ready) · OpenAI (AI content scan) · zod · undici · pdfkit · node-cron

A user submits a URL. WebSentinel checks it through a **safe URL guard**, runs independent analyzers in parallel (domain/RDAP/WHOIS, DNS + hosting, TLS, full-URL lexical, redirects, page content, technology, threat intel), asks an **AI model to read the page** (what brand does it claim? what does it ask for? is it phishing?), checks **brand consistency** (claimed brand vs. real domain / certificate / registrant / official-domain list), and fuses everything into an **explained 0-100 risk score** with Safe / Suspicious / High risk bands, stored history, a PDF report and change monitoring.

> Scope decisions for this version: **no ML model** (AI content scan + rules drive the verdict). JWT login, rate limiting, Redis caching, OpenAPI docs, structured per-stage logs and Docker are **deferred**. Per-stage timings are already returned in every response (useful for the paper's tables).

---

## 1. Quick start

```bash
cd websentinel-backend
npm install                 # also runs `prisma generate`
#   npm 11+ may block install scripts; if `prisma generate` did not run:
#   npm install-scripts approve @prisma/client @prisma/engines prisma esbuild && npm rebuild
cp .env.example .env        # then fill OPENAI_API_KEY (optional but recommended)
npx prisma db push          # creates prisma/dev.db (SQLite)
npm run dev                 # http://localhost:8080  (tsx watch)
```

Production:

```bash
npm run build && npm start  # runs dist/index.js
```

Try it:

```bash
curl -s -X POST http://localhost:8080/api/scan -H 'content-type: application/json' -d '{"url":"sbi.co.in"}' | jq '.score,.band,.summary'
```

Tests and smoke test:

```bash
npm run typecheck
npm test                                    # vitest: guard, lexical, scorer, integration (local mock server)
npm run smoke                               # needs the server running; prints a results table + saves a sample PDF
```

> **If your server's DNS is a proxy / "fake-IP" resolver** (some VPNs, sandboxes and corporate networks answer every name with 198.18.x.x), set `DNS_MODE=doh`. The SSRF guard correctly blocks 198.18.0.0/15, so without DoH every scan would be rejected.

---

## 2. Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT`, `HOST` | `8080`, `0.0.0.0` | HTTP listen address |
| `FRONTEND_ORIGIN` | `https://project.seethinajayadileep.dev,http://localhost:5173` | Comma-separated CORS allow-list |
| `DATABASE_URL` | `file:./dev.db` | SQLite file (relative to `prisma/`) or a `postgresql://` URL (see §8) |
| `OPENAI_API_KEY` | *(empty)* | Enables the AI content scan. Empty = rules-only scoring (`ai.skipped=true`) |
| `OPENAI_MODEL` | `gpt-4o-mini` | Any chat model that supports JSON-schema structured output |
| `ENABLE_AI` | `true` | Set to `false` to force rules-only scoring even when a key is set |
| `GOOGLE_SAFE_BROWSING_KEY` | *(empty)* | Optional Google Safe Browsing v4 lookups |
| `URLHAUS_AUTH_KEY` | *(empty)* | Optional URLhaus lookups (free key from auth.abuse.ch) |
| `PHISHTANK_APP_KEY` | *(empty)* | Optional PhishTank lookups |
| `ENABLE_OPENPHISH`, `OPENPHISH_FEED_URL` | `true`, `https://openphish.com/feed.txt` | Free OpenPhish feed, cached in memory, refreshed hourly |
| `IP_INFO_PROVIDER` | `ipinfo` | `ipinfo` (Lite API with `IPINFO_TOKEN`, or public endpoint), `ip-api`, or `none` |
| `IPINFO_TOKEN` | *(empty)* | Free ipinfo Lite token (recommended - public endpoint is rate-limited) |
| `DNS_MODE`, `DOH_URL` | `system`, Cloudflare | `doh` = resolve via DNS-over-HTTPS |
| `ALLOWED_PORTS` | `80,443,8080,8443` | Ports a scanned URL may use |
| `MAX_URL_LENGTH` | `4096` | |
| `MAX_RESPONSE_BYTES` | `2097152` (2 MB) | Page download cap |
| `FETCH_TIMEOUT_MS` / `MODULE_TIMEOUT_MS` / `SCAN_TIMEOUT_MS` | `8000` / `9000` / `30000` | Timeouts (scan default is 30s so the AI stage can finish) |
| `MAX_REDIRECTS` | `5` | Redirect hops followed (each re-validated) |
| `BAND_SUSPICIOUS_AT` / `BAND_HIGH_AT` | `30` / `65` | Band thresholds (uncalibrated) |
| `ENABLE_SCREENSHOT` | `false` | Optional Playwright screenshot (`npm i playwright && npx playwright install chromium`) |
| `ENABLE_MONITOR_SCHEDULER` | `true` | node-cron job that re-scans monitored sites |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `ALERT_FROM` | *(empty)* | Optional email alerts for monitors (alerts are always stored in the DB) |

---

## 3. Architecture

```mermaid
flowchart LR
  FE[React / TanStack Start frontend] -->|POST /api/scan| API[Fastify API<br/>zod validation, CORS]
  API --> G[Safe URL guard<br/>scheme/port/creds, DNS check,<br/>private-IP block, IP pinning]
  G --> L[Lexical<br/>full URL, homoglyphs]
  G --> P[Page fetch via guard<br/>redirect chain, 2 MB cap]
  G --> D[Domain<br/>RDAP / rdap.org / WHOIS:43]
  G --> N[DNS + hosting<br/>MX SPF DMARC DNSSEC ASN]
  G --> T[TLS<br/>expiry, self-signed, mismatch]
  P --> R[Redirects<br/>loops, cross-site]
  P --> C[Content<br/>forms, secrets, obfuscation]
  P --> TE[Tech + security headers]
  P --> TI[Threat intel<br/>Safe Browsing, URLhaus,<br/>OpenPhish, PhishTank]
  C --> AI[AI content scan<br/>OpenAI, JSON schema,<br/>prompt-injection defence]
  AI --> B[Brand-consistency engine<br/>claimed brand vs domain,<br/>cert, registrant, allowlist]
  T --> B
  D --> B
  L & R & C & TE & N & T & D & TI & AI & B --> S[Fusion scorer<br/>weights + hard overrides]
  S --> DB[(Prisma DB<br/>Scan / Monitor / Alert)]
  S --> PDF[PDF report]
  DB --> MON[node-cron monitor<br/>cert/DNS/score diffs]
```

Stages: **0** guard (sync + DNS) → **1** parallel analyzers (`Promise.all` with per-module timeouts, each module failure is isolated and reported in `modules.<name>.error`) → **2** AI scan with the remaining time budget → brand engine → scorer. Overall budget `SCAN_TIMEOUT_MS` (15 s).

### Project layout

```
src/
  index.ts              server entry (starts scheduler + OpenPhish refresh)
  server.ts             Fastify + CORS
  config.ts             env config
  scan.ts               scan orchestrator (stages, timeouts, timings)
  guard/                ip.ts (IPv4/IPv6 classification) · url.ts (validation, DNS check) · fetch.ts (pinned undici Agent, redirects, size cap)
  analyzers/            lexical · domain · dns · tls · page (fetch, redirects, content) · tech · threatIntel · brand · screenshot (optional) · lists
  ai/contentScan.ts     OpenAI structured verdict + prompt-injection defence
  scoring/              weights.ts (documented weights) · scorer.ts (fusion + overrides)
  storage/db.ts         Prisma repositories
  report/pdf.ts         pdfkit report
  monitor/scheduler.ts  node-cron re-scans, diffs, alerts, optional email
  routes/api.ts         HTTP endpoints
  lib/                  brands.ts (allowlist, eTLD+1) · resolver.ts (system/DoH DNS) · util.ts
data/official-domains.json   official-domain allowlist (STARTER DATA - verify)
prisma/schema.prisma         Scan, Monitor, Alert
tests/                       vitest suites
scripts/smoke.ts             live smoke test against a running server
```

Every analyzer returns the same shape:

```ts
{ module, signals: [{ id, points, severity, reason }], points, reasons: string[], data: {...}, ms, error?, skipped? }
```

---

## 4. Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/scan` | Body `{"url": "...", "ai": true}` → full result with `id`. Set `"ai": false` for a rules-only scan (no OpenAI call). |
| `GET` | `/api/scan/:id` | Stored result |
| `GET` | `/api/scan/:id/report.pdf` | PDF report download |
| `GET` | `/api/history?limit=20` | Latest scans (id, url, host, score, band, createdAt) |
| `POST` | `/api/monitor` | Body `{"url": "...", "intervalHours": 24, "email": "optional"}` → 201 + monitor (baseline scan starts immediately) |
| `GET` | `/api/monitor` | Monitors with their 5 latest alerts |
| `DELETE` | `/api/monitor/:id` | 204 |
| `GET` | `/api/health` | Status, DB check, which optional features are enabled |

Errors: `400 {error, message, blocked: true}` for SSRF/invalid targets (`blocked_ip`, `blocked_host`, `scheme_not_allowed`, `credentials_in_url`, `port_not_allowed`), `422` for `dns_failed` / `invalid_url` (for `dns_failed` a `partial.lexical` URL analysis is still returned - useful for phishing sites that were already taken down), `500 scan_failed`.

### Example: `POST /api/scan`

```bash
curl -s -X POST http://localhost:8080/api/scan -H 'content-type: application/json' -d '{"url":"https://expired.badssl.com/"}'
```

Response (trimmed, real output):

```json
{
  "id": "cmwhyt72c00059vlil15pvc6x",
  "url": "https://expired.badssl.com/",
  "finalUrl": "https://expired.badssl.com/",
  "host": "expired.badssl.com",
  "registrableDomain": "badssl.com",
  "scannedAt": "2026-11-15T15:03:58.979Z",
  "summary": "Suspicious (45/100). Be careful and verify the site through an official source. Main reason: The site's security certificate EXPIRED on 2015-04-12. Browsers show a warning; do not enter data.",
  "score": 45,
  "band": "Suspicious",
  "baseScore": 23,
  "aiUsed": false,
  "overrides": [
    "Invalid, expired, self-signed or mismatched TLS certificate -> never Safe (at least Suspicious)."
  ],
  "topReasons": [
    {
      "module": "tls",
      "signal": "tls.expired",
      "severity": "critical",
      "impact": 17.6,
      "reason": "The site's security certificate EXPIRED on 2015-04-12. Browsers show a warning; do not enter data."
    },
    {
      "module": "dns",
      "signal": "dns.no_spf",
      "severity": "low",
      "impact": 1.2,
      "reason": "The domain has no SPF email-authentication record."
    }
  ],
  "positives": [
    "The domain has existed for 11 year(s) (since 2015-04-07)."
  ],
  "categories": [
    {
      "category": "brand",
      "weight": 20,
      "effectiveWeight": 23.5,
      "raw": 0,
      "contribution": 0,
      "modules": [
        "brand"
      ],
      "skipped": false
    },
    {
      "category": "ai",
      "weight": 15,
      "effectiveWeight": 0,
      "raw": 0,
      "contribution": 0,
      "modules": [
        "ai"
      ],
      "skipped": true
    },
    "..."
  ],
  "modules": {
    "tls": {
      "signals": [
        {
          "id": "tls.expired",
          "points": 100,
          "severity": "critical",
          "reason": "The site's security certificate EXPIRED on 2015-04-12. Browsers show a warning; do not enter data."
        }
      ],
      "points": 100,
      "data": {
        "authorized": false,
        "authorizationError": "CERT_HAS_EXPIRED",
        "issuerOrg": "COMODO CA Limited",
        "subject": "*.badssl.com",
        "validTo": "2015-04-12T23:59:59.000Z",
        "daysToExpiry": -4235,
        "expired": true,
        "hardFail": true
      },
      "ms": 869
    },
    "domain": {
      "data": {
        "domain": "badssl.com",
        "source": "rdap",
        "createdAt": "2015-04-07T22:09:30Z",
        "ageDays": 4239,
        "registrar": "MarkMonitor Inc."
      }
    },
    "...": "lexical, redirects, dns, page, tech, threatIntel, ai, brand"
  },
  "timings": {
    "guard": 32,
    "lexical": 1,
    "redirects": 1824,
    "domain": 102,
    "dns": 1312,
    "tls": 869,
    "page": 1824,
    "tech": 0,
    "threatIntel": 1,
    "ai": 0,
    "brand": 0,
    "total": 1857
  },
  "bands": {
    "safeBelow": 30,
    "highAtOrAbove": 65,
    "calibrated": false
  }
}
```

Blocked example:

```bash
curl -s -X POST http://localhost:8080/api/scan -H 'content-type: application/json' -d '{"url":"http://169.254.169.254/latest/meta-data/"}'
# 400 {"error":"blocked_ip","message":"Target address 169.254.169.254 is not public (link-local / cloud metadata)","blocked":true}
```

---

## 5. How scoring works

**Step 1 - signals.** Each analyzer emits signals with *category-local* points (0-100) and a plain-language reason, e.g. `tls.expired = 100`, `domain.very_new = 70`, `url.lookalike.homoglyph_or_digit_swap = 45`.

**Step 2 - weighted fusion** (`src/scoring/weights.ts`, weights sum to 100):

| Category | Weight | Modules |
|---|---|---|
| brand | 20 | brand-consistency engine |
| ai | 15 | AI content scan |
| tls | 15 | TLS |
| url | 15 | lexical + redirects |
| domain | 13 | RDAP / WHOIS |
| content | 12 | page forms / secrets / obfuscation |
| dns | 7 | DNS + hosting |
| tech | 3 | security headers, outdated software, kit markers |

`raw_c = min(100, Σ signal points)`, `score = Σ weight_c × raw_c / 100`. If the AI is skipped (no key / no content), its 15 points are redistributed proportionally so the scale stays 0-100.

AI contribution: `phishing → 60 + 40×confidence`, `suspicious → 30 + 30×confidence`, `legitimate → 0`, plus 40 if the page tried prompt injection.

**Step 3 - hard overrides** (applied after fusion, in this order):

| Rule | Effect |
|---|---|
| Threat-intel hit (Safe Browsing / URLhaus / OpenPhish / PhishTank) | score ≥ 90 → **High risk** |
| AI says phishing with confidence ≥ 0.8 **and** brand mismatch | score ≥ 85 → **High risk** |
| Brand impersonation while asking for password/OTP/card/Aadhaar/PAN/bank data | score ≥ 75 → **High risk** |
| Known phishing-kit markers in HTML | score ≥ 85 → **High risk** |
| Look-alike brand domain + asks for secrets / look-alike only | ≥ 70 High risk / ≥ 40 Suspicious |
| Domain < 30 days old + asks for secrets / new domain only | ≥ 70 High risk / ≥ 40 Suspicious |
| Free-hosting subdomain that is brand new (cert ≤ 7 days) or asks for secrets | ≥ 40 Suspicious |
| Raw IP host | ≥ 40 Suspicious |
| Invalid / expired / self-signed / hostname-mismatch TLS | ≥ 45 → **never Safe** |
| Allowlisted official domain **with valid TLS** and no threat-intel hit | capped at 29 → **Safe** |

**Bands:** Safe < 30 · Suspicious 30-64 · High risk ≥ 65 (env-configurable). **These weights and thresholds are starter values and are NOT calibrated** - calibrate them on a labelled dataset (e.g. PhishTank/OpenPhish phish + Tranco top sites) before reporting accuracy in the paper.

Output includes `score`, `band`, `baseScore` (before overrides), `overrides[]`, `topReasons[]` (ordered by impact = effective category weight × signal points), `positives[]`, `categories[]` (per-category breakdown), `modules{}` (full per-module data) and `timings{}` (ms per stage + total).

---

## 6. Security of the scanner itself (SSRF guard)

- Only `http`/`https`; max 4096 chars; no `user:pass@`; ports limited to `ALLOWED_PORTS`.
- Rejects `localhost`, `*.local`, `*.internal`, `*.home.arpa`, single-label names, `metadata.google.internal`.
- Resolves DNS and rejects if **any** address is loopback, private (10/8, 172.16/12, 192.168/16), CGNAT (100.64/10), link-local/metadata (169.254/16), multicast, reserved, documentation, benchmarking (198.18/15), `::`, `::1`, `fc00::/7` (incl. `fd00::/8`), `fe80::/10`, IPv4-mapped/compatible IPv6, NAT64 and 6to4 encodings of private IPv4.
- Decimal / octal / hex / short IPv4 forms (`2130706433`, `0x7f.1`, `0177.0.0.1`, `127.1`) are normalised by the WHATWG URL parser, then checked.
- **DNS-rebinding defence:** the validated IP is pinned into a per-request undici `Agent` via a custom `lookup`, so the TCP connection goes to exactly the IP that was checked (SNI/Host still use the hostname). The TLS analyzer also connects to the pinned IP.
- Redirects are followed manually (max 5); **every hop** is re-validated and re-resolved. Loops are detected (incl. cookie-check loops via a small per-scan cookie jar).
- 2 MB body cap, connect/header/body timeouts, page content is analysed only, never executed.

---

## 7. AI content scan

`src/ai/contentScan.ts` sends **only extracted text** (title, meta description, headings, logo alt text, form summaries, visible text ≤ 6 000 chars) plus *trusted* metadata (real registrable domain, TLS status, domain age) to OpenAI with `response_format: json_schema` (strict) and validates the result with zod:

```json
{ "claimed_brand": "State Bank of India", "page_purpose": "...", "requests_sensitive_data": ["password","otp"],
  "verdict": "phishing", "confidence": 0.93, "reasons": ["..."], "injection_attempt_detected": false }
```

Prompt-injection defence: page data is wrapped in `<<<UNTRUSTED_PAGE_DATA>>> … <<<END_UNTRUSTED_PAGE_DATA>>>` (delimiters inside the page are stripped), the system prompt says to treat it as data, ignore embedded instructions, never follow links, and to flag injection attempts (which themselves add risk). Temperature 0, 600 max tokens, 12 s timeout. Without `OPENAI_API_KEY` the module returns `skipped: true` and scoring is rules-only.

## 8. Brand-consistency engine and official domains

`data/official-domains.json` maps brands → keywords → official domains (SBI incl. `sbi.co.in`, `onlinesbi.sbi`, `sbi.bank.in`; HDFC, ICICI, Axis, Kotak, PNB incl. their `.bank.in` domains; Paytm, PhonePe, Google Pay, Amazon, Flipkart, PayPal, Microsoft, Google, Apple, Meta, Instagram, WhatsApp, Netflix, LinkedIn, Coinbase, Binance, IRCTC, Income Tax, UIDAI, EPFO, GitHub). It also lists **restricted registries** (`bank.in`, `gov.in`, `nic.in`, …). **This is starter data - verify each entry against official sources before production.** Never add shared-hosting suffixes (blogspot.com, web.app, windows.net…).

The engine takes the claimed brand (AI first, else page title / logo alt / headings), then checks it against the registrable domain (eTLD+1 via `tldts`), the allowlist, certificate subject org / SANs and RDAP registrant org. Mismatch + request for secrets = impersonation.

## 9. Storage - SQLite by default, PostgreSQL for production

Prisma supports one provider per schema, so the default is **SQLite** (zero setup). To switch:

1. In `prisma/schema.prisma` change `provider = "sqlite"` to `provider = "postgresql"`.
2. Set `DATABASE_URL="postgresql://user:pass@host:5432/websentinel?schema=public"` (Neon, Supabase, Railway, Render all offer free tiers).
3. Run `npx prisma generate && npx prisma db push`.

Result JSON is stored as text so the same schema works on both. Tables: `Scan`, `Monitor`, `Alert`.

## 10. Monitoring

`POST /api/monitor` stores the site and runs a baseline scan. A node-cron job (every 5 min) re-scans monitors whose `nextRunAt` has passed and records alerts for: certificate fingerprint change, A/NS record change, score jump ≥ 15, band change, failed re-scan. If `SMTP_*` is set, alerts are also emailed with nodemailer.

## 11. Connecting the Lovable / TanStack Start frontend

Deploy this backend (see §12), then set `VITE_WEBSENTINEL_API=https://<your-backend-host>` in the frontend and add the frontend origin to `FRONTEND_ORIGIN` here.

```ts
// src/lib/websentinel.ts (frontend)
const API = import.meta.env.VITE_WEBSENTINEL_API ?? 'http://localhost:8080';

export type Band = 'Safe' | 'Suspicious' | 'High risk';
export interface ScanResult {
  id: string; url: string; finalUrl: string | null; score: number; band: Band; summary: string;
  topReasons: { reason: string; severity: string; impact: number; module: string }[];
  positives: string[]; overrides: string[]; timings: Record<string, number>; modules: Record<string, any>;
}

export async function scanUrl(url: string): Promise<ScanResult> {
  const res = await fetch(`${API}/api/scan`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.message ?? 'Scan failed'); // 400 = blocked target, 422 = cannot resolve
  return body;
}

export const reportUrl = (id: string) => `${API}/api/scan/${id}/report.pdf`;
export const health = () => fetch(`${API}/api/health`).then((r) => r.json());
```

If you prefer to keep the existing TanStack server function (`action: "assess" | "health"`), make it a thin proxy so the browser never needs CORS:

```ts
// in the existing server function handler
if (action === 'assess') {
  const r = await fetch(`${process.env.WEBSENTINEL_API}/api/scan`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: data.url }),
  });
  return await r.json();
}
if (action === 'health') return await (await fetch(`${process.env.WEBSENTINEL_API}/api/health`)).json();
```

UI mapping: show `score` + `band` (green/orange/red), `summary`, the first 3-5 `topReasons[].reason`, `positives`, a "Download PDF report" link (`reportUrl(id)`), and per-module cards from `modules.*.data`.

## 12. Hosting (your choice)

Any Node 20+ host works: Render / Railway / Fly.io (free or cheap tiers), a small VPS, or Google Cloud Run. Requirements: outbound HTTPS, outbound TCP 43 for WHOIS fallback (optional), a persistent disk for SQLite **or** a PostgreSQL URL. Serverless platforms with short timeouts (e.g. 10 s) are not ideal because a full scan can take up to 15 s and the monitor scheduler needs a long-running process.

## 13. Known limitations

- Scores/weights/thresholds are uncalibrated starter values; accuracy numbers for the paper must come from a proper labelled evaluation.
- Without an OpenAI key the system is rules-only, and JavaScript-rendered phishing pages (content built in the browser) are hard to judge because the fetcher does not execute JS (optional Playwright screenshot module exists but is off and not used in scoring).
- RDAP/WHOIS: some registries hide creation dates; WHOIS over port 43 is blocked on some networks.
- ipinfo's public endpoint is rate-limited without a token.
- Official-domain allowlist is starter data and must be maintained.
- Deferred: auth (JWT), rate limiting, Redis cache, OpenAPI docs, structured logs, Docker.
