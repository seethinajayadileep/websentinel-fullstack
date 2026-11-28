# WebSentinel

WebSentinel checks a website and returns an explained risk score from 0 to 100.

It looks at domain and registration data, DNS and hosting, the TLS certificate, redirects, page content, technology, and optional threat-intelligence feeds, then fuses those signals with an optional language-model reading of the page. Scores fall into three bands: **Safe** (0–29), **Suspicious** (30–64), and **High risk** (65–100).

This repository has both sides of the product:

- `frontend/` — the dark-themed Next.js site (the same UI as [websentinel-dark.vercel.app](https://websentinel-dark.vercel.app))
- `backend/` — the Node.js / Fastify / TypeScript API (the same service as [websentinel-backend-production.up.railway.app](https://websentinel-backend-production.up.railway.app))

By default the frontend talks to the deployed Railway API. You can also run the backend locally and point the frontend at it.

## Quick start

You need **Node.js 20+**.

### Frontend (dark site)

```bash
cd frontend
cp .env.example .env.local   # optional; the default API already works
npm install
npm run dev -- --port 3847
```

Open [http://127.0.0.1:3847](http://127.0.0.1:3847).

The browser calls this app at `/api/ws/...`. A Next.js route on the server forwards those requests to the backend.

| This app | Upstream API |
| --- | --- |
| `POST /api/ws/scan` | `POST /api/scan` with `{ "url" }` or `{ "url", "ai": false }` |
| `GET /api/ws/scan/:id` | `GET /api/scan/:id` |
| `GET /api/ws/scan/:id/report.pdf` | `GET /api/scan/:id/report.pdf` |
| `GET /api/ws/history?limit=` | `GET /api/history?limit=` |
| `GET /api/ws/health` | `GET /api/health` |

Set `WEBSENTINEL_API_BASE` to override the upstream host. If the variable is unset, the frontend uses:

```
https://websentinel-backend-production.up.railway.app
```

`frontend/.env.example` already contains that default. Copy it to `.env.local` only when you want a different API, for example a local backend:

```
WEBSENTINEL_API_BASE=http://127.0.0.1:8080
```

No other frontend secrets are required.

### Backend (API)

```bash
cd backend
cp .env.example .env         # then fill optional keys you want to use
npm install
npx prisma db push           # creates prisma/dev.db (SQLite)
npm run dev                  # http://127.0.0.1:8080
```

Production-style run:

```bash
cd backend
npm run build && npm start
```

Try a scan:

```bash
curl -s -X POST http://127.0.0.1:8080/api/scan \
  -H 'content-type: application/json' \
  -d '{"url":"example.com"}'
```

Tests:

```bash
cd backend
npm run typecheck
npm test
```

If your machine’s DNS is a proxy or “fake-IP” resolver, set `DNS_MODE=doh` in `backend/.env`.

## Backend environment variables

Copy `backend/.env.example` to `backend/.env`. Leave unused keys empty. The important ones:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT`, `HOST` | `8080`, `0.0.0.0` | Listen address |
| `FRONTEND_ORIGIN` | `https://project.seethinajayadileep.dev,http://localhost:5173` | Comma-separated CORS allow-list for browser clients that call the API directly |
| `DATABASE_URL` | `file:./dev.db` | SQLite path (relative to `prisma/`) or a `postgresql://` URL |
| `OPENAI_API_KEY` | empty | Enables the AI page read. Empty = rules-only scoring |
| `OPENAI_MODEL` | `gpt-4o-mini` | Chat model used for the AI content scan |
| `ENABLE_AI` | `true` | Set `false` to force rules-only scoring even when a key is set |
| `GOOGLE_SAFE_BROWSING_KEY`, `URLHAUS_AUTH_KEY`, `PHISHTANK_APP_KEY` | empty | Optional threat-intel lookups |
| `ENABLE_OPENPHISH`, `OPENPHISH_FEED_URL` | `true`, OpenPhish feed | Optional OpenPhish feed |
| `IP_INFO_PROVIDER`, `IPINFO_TOKEN` | `ipinfo` | IP / ASN / country lookup |
| `DNS_MODE`, `DOH_URL` | `system`, Cloudflare DoH | Use `doh` when the local resolver is unreliable |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `ALERT_FROM` | empty | Optional email alerts for monitors |

The full list, with timeout and scoring-band settings, is in `backend/.env.example` and `backend/README.md`.

### CORS and the frontend proxy

The live Railway API may not send `Access-Control-Allow-Origin` for a new origin. The dark frontend avoids that by proxying `/api/ws/*` from its own server, so you do not need to add `http://127.0.0.1:3847` (or a Vercel URL) to `FRONTEND_ORIGIN` unless you remove the proxy and call Railway from the browser.

If you do call the API directly from a browser, add that page’s origin to `FRONTEND_ORIGIN` on the backend.

## Live deployments

These existing deployments were not changed by this repository:

- Dark frontend: [https://websentinel-dark.vercel.app](https://websentinel-dark.vercel.app)
- Backend: [https://websentinel-backend-production.up.railway.app](https://websentinel-backend-production.up.railway.app)

## License

Private project source. All rights reserved unless a license file is added later.
# websentinel-fullstack
