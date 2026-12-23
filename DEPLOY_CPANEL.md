# Deploy CarSure client on cPanel (Node.js)

This Next.js app uses **server-side API rewrites** (`/api/*` → your Bun backend). You need **cPanel “Setup Node.js App”**, not static HTML-only hosting.

## 1. Fix build errors before upload

Duplicate translation keys in `utils/i18n.ts` break TypeScript and fail the build. The repo includes a guard:

```bash
cd client
npm run prebuild          # checks fr / en / ar for duplicate keys
npm run build:cpanel      # prebuild + build + copy files for standalone
```

If `prebuild` fails, remove the duplicate key lines it reports (keep the first occurrence in each locale block).

## 2. Environment variables (set before build)

Create `.env.production` from `.env.production.example`:

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_BACKEND_URL` | Backend **root** URL (e.g. `https://server-bun.onrender.com`) — **do not** add `/api` |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Maps on register/workshop (optional if using OSM) |
| `NEXT_PUBLIC_WORKSHOP_MAP_PROVIDER` | `osm` or `google` |
| `BACKEND_URL` | **Required** for `/api/*` rewrites (sponsor Chargily pay uses this proxy) — same as `NEXT_PUBLIC_BACKEND_URL` |

Build on the server (recommended) or locally with the **same** values you will use in production.

## 3. Build on cPanel (SSH or terminal in app root)

```bash
cd ~/your-domain/client   # folder containing package.json
npm ci
npm run build:cpanel
```

Upload alternatively: zip `client/` (excluding `node_modules`), upload, then run `npm ci` and `npm run build:cpanel` on the server.

## 4. Configure Node.js application in cPanel

1. **Setup Node.js App** → Create application  
2. **Application root**: folder with `package.json` (e.g. `client`)  
3. **Application startup file**: leave default or use a small `server.cpanel.js` that only runs:
   ```js
   require("./.next/standalone/server.js");
   ```
   Or set start command to: `npm run start:cpanel`  
4. **Environment variables**: `PORT` (often auto), `NODE_ENV=production`, `BACKEND_URL`, `NEXT_PUBLIC_*` if not baked in at build time  
5. After build, ensure these exist under app root:
   - `.next/standalone/server.js`
   - `.next/standalone/.next/static` (created by `prepare:cpanel`)
   - `.next/standalone/public` (created by `prepare:cpanel`)

6. **Start / Restart** the Node app and map your domain to it.

## 5. What gets deployed

With `output: "standalone"` in `next.config.ts`, the runnable app lives in:

```
client/.next/standalone/
```

`npm run prepare:cpanel` copies `public/` and `.next/static/` into that folder.

## 6. Common failures

| Symptom | Fix |
|---------|-----|
| TypeScript duplicate key in `i18n.ts` | Run `npm run prebuild`, delete duplicate keys |
| API 404 on production | Set `NEXT_PUBLIC_BACKEND_URL` / `BACKEND_URL` to live backend (no `/api` suffix) |
| `Failed to fetch` on home / stats | Rebuild after setting env vars; client now auto-uses `https://api.carsure.dz` when opened on `carsure.dz`. Also set `BACKEND_URL=https://api.carsure.dz` in cPanel Node app env. |
| Blank page / missing CSS | Run `npm run prepare:cpanel` after build |
| Only static hosting | Enable Node.js app; static export is not supported for all routes |

## 7. Prevent regressions

- Always run `npm run build` or `npm run build:cpanel` before deploying (runs `prebuild` automatically).
- Do not add the same French/English/Arabic string twice in the same `fr` / `en` / `ar` block in `utils/i18n.ts`.