# Deploy CarSure client on cPanel (Standard Node.js — LiteSpeed / Passenger)

This Next.js app uses **server-side rendering, proxy/middleware (`proxy.ts`), dynamic pages, and API rewrites** (`/api/*` -> your Bun backend). Deploy it with **cPanel "Setup Node.js App"** using the standard `.next` production build (no `standalone` output).

## 1. Environment variables (set before build)

Create `.env.production` from `.env.production.example`:

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_BACKEND_URL` | Backend **root** URL (e.g. `https://api.carsure.dz`) — **do not** add `/api` |
| `BACKEND_URL` | **Required** for `/api/*` and `/uploads/*` rewrites — same as `NEXT_PUBLIC_BACKEND_URL` |
| `NEXT_PUBLIC_APP_URL` | Public site URL (e.g. `https://carsure.dz`) |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Maps on register/workshop (optional if using OSM) |
| `NEXT_PUBLIC_WORKSHOP_MAP_PROVIDER` | `osm` or `google` |

## 2. Build locally (or on cPanel)

```bash
cd client
npm ci
npm run build
```

`npm run build` automatically runs `prebuild` (`scripts/check-i18n-duplicates.js`) before compiling `.next`.

## 3. Files and folders to upload to cPanel

Upload these into your cPanel **Application root** (e.g. `~/carsure-client`):

- `.next/` (the production build folder — exclude `.next/cache` and `.next/dev` if present)
- `public/`
- `package.json`
- `package-lock.json`
- `next.config.ts`
- `server.cpanel.js`
- `.env.production` (configured with your production values)

Do **not** upload `node_modules/`.

## 4. Configure Node.js App in cPanel

1. Open **Setup Node.js App** -> **Create Application**
2. **Node.js version**: `20.x` (or `22.x`)
3. **Application mode**: `Production`
4. **Application root**: `carsure-client` (folder containing `package.json`)
5. **Application URL**: your domain (e.g. `carsure.dz`)
6. **Application startup file**: `server.cpanel.js`
7. **Environment variables**:
   - `NODE_ENV=production`
   - `BACKEND_URL=https://api.carsure.dz`
   - `NEXT_PUBLIC_BACKEND_URL=https://api.carsure.dz`
   - `NEXT_PUBLIC_APP_URL=https://carsure.dz`
   - (and any other variables from `.env.production`)

## 5. Install production dependencies & start

In cPanel SSH/Terminal (or via **Run NPM Install** in the cPanel UI):

```bash
cd ~/carsure-client
npm ci --omit=dev
```

Then click **Restart** in cPanel **Setup Node.js App** (or run `npm start` if launching from CLI).
