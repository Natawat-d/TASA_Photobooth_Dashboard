# TASA Snap Studio — Staff Lookup Dashboard

Internal Next.js dashboard for event staff to look up pre-registered customers from the Google Sheet.
Built per [DESIGN.md](./DESIGN.md).

- **Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · `googleapis`
- **Routes:** `/dashboard` (UI) · `/api/customers/search` (JSON)
- **Hosting:** Vercel

---

## 1. Local development

### 1.1 Prerequisites
- Node.js 20 LTS or newer
- A Google Cloud service account JSON with the Google Sheets API enabled
- The Sheet shared with that service account email as **Viewer**

### 1.2 Install & run
```bash
cd /Users/natawatd/Desktop/TASA/Dashboard
npm install
cp .env.local.example .env.local
# fill in GOOGLE_SERVICE_ACCOUNT_BASE64 in .env.local
npm run dev
```

Open http://localhost:3000 — the root redirects to `/dashboard`.

### 1.3 Producing `GOOGLE_SERVICE_ACCOUNT_BASE64`
The service account key from Google Cloud is a JSON file. Encode it as a single base64 string:

```bash
# macOS / Linux
base64 -i path/to/service-account.json | tr -d '\n' | pbcopy
```

Paste the result into `.env.local` as the value of `GOOGLE_SERVICE_ACCOUNT_BASE64`.

### 1.4 Service account setup (one-time)
1. Google Cloud Console → **APIs & Services → Library** → enable **Google Sheets API**.
2. **IAM & Admin → Service Accounts** → create one (no roles needed at the project level).
3. On the service account → **Keys** → **Add key → JSON** → download.
4. Open the target Sheet → **Share** → add the service account's email (looks like `…@…iam.gserviceaccount.com`) as **Viewer**.

---

## 2. Environment variables

| Variable | Required | Example |
|---|---|---|
| `SPREADSHEET_ID` | yes | `1dANyEqmPQxFjOG46LQWmgeTqwtKSkSMpF3gXmQM0bYE` |
| `SHEET_GID` | yes | `760654342` |
| `GOOGLE_SERVICE_ACCOUNT_BASE64` | yes | `eyJ0eXBlIjogInNlcnZpY2VfYWNjb3VudCIsIC4uLn0=` (long string) |

All three are required server-side only. They are **never** sent to the browser.

---

## 3. Deploying to Vercel

You have two options. The CLI flow is fastest; the dashboard flow is easier if you've never used Vercel before.

### Option A — Vercel CLI (recommended)

```bash
# one-time
npm i -g vercel
vercel login

cd /Users/natawatd/Desktop/TASA/Dashboard

# first deploy — answers create the project
vercel

# add the three env vars (production, preview, development)
vercel env add SPREADSHEET_ID
vercel env add SHEET_GID
vercel env add GOOGLE_SERVICE_ACCOUNT_BASE64

# ship to production
vercel --prod
```

When `vercel env add` prompts for the value, paste the contents (the base64 string for the service account — no newlines).

### Option B — Vercel dashboard

1. Push this folder to a GitHub repo (`git init && git remote add origin … && git push`).
2. https://vercel.com/new → **Import** the repo. Framework auto-detected as Next.js — leave defaults.
3. Before clicking **Deploy**, expand **Environment Variables** and add the three from §2.
4. Click **Deploy**. The first build takes ~1 min. Your URL is `https://<project>.vercel.app/dashboard`.

### Updating env vars later
- CLI: `vercel env rm GOOGLE_SERVICE_ACCOUNT_BASE64 production && vercel env add GOOGLE_SERVICE_ACCOUNT_BASE64 production`, then `vercel --prod` to redeploy.
- Dashboard: **Settings → Environment Variables** → edit → then **Deployments → … → Redeploy**.

### Custom domain (optional)
**Settings → Domains → Add** — point a CNAME at `cname.vercel-dns.com`. Vercel handles HTTPS automatically.

---

## 4. Operating the dashboard during the event

- **URL:** share `https://<project>.vercel.app/dashboard` with staff over the event channel. Do **not** post publicly — there is no auth (per design §5.9).
- **Search:** type ≥ 2 characters of name or email and press Enter.
- **Refresh:** the **Refresh** button (top-right of results) bypasses the 30-second server cache. Use after a sheet edit.
- **WhatsApp copy:** tap **Copy** on the WhatsApp field to copy the number.
- **Offline:** if the sheet is unreachable, an error banner shows. Try again — there's no on-device fallback.

---

## 5. Project layout

```
app/
├── layout.tsx                         Root HTML shell
├── globals.css                        Tailwind 4 entry
├── page.tsx                           Redirects to /dashboard
├── dashboard/page.tsx                 Search UI (client component)
└── api/customers/search/route.ts      GET ?q=… → matched customers
lib/
├── models.ts                          Customer + response types
└── sheets.ts                          Sheets reader + search + 30s cache
```

The API route runs on the Node.js runtime (required by `googleapis`).

---

## 6. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `503 Could not reach Google Sheets` | Sheet not shared with the service account, or `GOOGLE_SERVICE_ACCOUNT_BASE64` is mis-pasted. Re-encode the JSON with `base64 -i … \| tr -d '\n'` (no trailing newline). |
| `Sheet with GID … not found` | `SHEET_GID` does not match a tab in the spreadsheet. Open the sheet tab and read the `gid=` value in the URL. |
| All matches show `Early Bird` even after 17 May | Column A timestamps aren't in `M/D/YYYY HH:MM:SS` format — check the Sheet's locale formatting. |
| `Query must be at least 2 characters` | Type at least 2 chars. The button is disabled below that. |
| Stale data after editing the sheet | Click **Refresh** in the UI, or wait 30 s for the cache to expire. |

---

## 7. Scripts

```bash
npm run dev        # local dev server (http://localhost:3000)
npm run build      # production build
npm run start      # serve the production build locally
npm run typecheck  # tsc --noEmit
npm run lint       # next lint
```
