# WebSentinel

This branch is the dark interface. The light site stays on `main`.

Paste a link. WebSentinel checks the domain, certificate, redirects and the page, then returns a risk score from 0 to 100.

Safe is 0 to 29, Suspicious is 30 to 64, and High risk is 65 to 100. A higher score means more risk.

This site is a standalone front end. The checks run on the existing WebSentinel service. This app does not reimplement them.

## Run locally

```bash
npm install
npm run dev
```

The dev server uses port 3847:

```bash
npm run dev -- --port 3847
```

Open [http://127.0.0.1:3847](http://127.0.0.1:3847).

Production build:

```bash
npm run build
npm start
```

## What you can do

- Paste an `http` or `https` address and run a check.
- Read a plain-language verdict, then open domain and RDAP, certificate, DNS and hosting, redirects, technology, and findings.
- Download the PDF report for a finished check.
- Browse recent checks returned by the service. That list is shared by the API, not a private account.
- Turn off the page read for a faster rules-only check. The request sends `{ "url", "ai": false }`.

## API

The browser calls this app at `/api/ws/...`. The server forwards only these calls:

| This app | Upstream |
| --- | --- |
| `POST /api/ws/scan` | `POST /api/scan` with `{ "url" }` or `{ "url", "ai": false }` |
| `GET /api/ws/scan/:id` | `GET /api/scan/:id` |
| `GET /api/ws/scan/:id/report.pdf` | `GET /api/scan/:id/report.pdf` |
| `GET /api/ws/history?limit=` | `GET /api/history?limit=` |
| `GET /api/ws/health` | `GET /api/health` |

Optional environment variable `WEBSENTINEL_API_BASE` overrides the upstream. The default is `https://websentinel-backend-production.up.railway.app`.

### CORS

The upstream answers with `Vary: Origin` and does not send `Access-Control-Allow-Origin` for a new site origin. Direct browser calls from this app, from `http://localhost:3847`, and from a fresh `*.vercel.app` origin are blocked. Server-side fetches are not subject to that header, so the proxy above is how checks run. The backend was not changed. To allow a browser to call the Railway API directly, add this site’s origin to `FRONTEND_ORIGIN` on that service.

Scans can take around 45 seconds when the page is read. The proxy route sets `maxDuration` to 60 seconds. On Vercel, the function limit needs to allow at least that long.

## Deploy on Vercel

1. Push this repository and import it at [vercel.com/new](https://vercel.com/new). Vercel detects Next.js.
2. Leave the build command as `next build` and the output as the Next.js default.
3. Add `WEBSENTINEL_API_BASE` only if the API host changes. No other secrets are required.
4. Set the serverless function max duration for `src/app/api/ws/[...path]/route.ts` to at least 60 seconds, so a slow check is not cut off.
5. Deploy. The site calls its own origin, so the Railway CORS list does not need this domain unless you remove the proxy.

## Scripts

```bash
npm run dev     # local development
npm run build   # production build
npm run start   # serve the production build
npm run lint    # eslint
```
