# Staff Customer Lookup Dashboard — Design Document

**Status:** Design phase (no implementation yet)
**Date:** 2026-05-19
**Author:** Engineering

---

## 1. Purpose

A lightweight, internal-only web dashboard for event staff to look up a customer's pre-registration details on the day of the photo booth event. Staff types a name or email, the dashboard returns that customer's order summary, contact info, and early bird status.

This **replaces** the previous scope (full QR-based queue management). The queue system is shelved; only the lookup tool is being built.

---

## 2. Goals & non-goals

### Goals
- Staff can find a customer in under 5 seconds.
- Search works on **Preferred Name** (column C) and **Email Address** (column B) of the Google Sheet.
- Show what the customer ordered: minimal frames, luxury frames, extra prints.
- Clearly flag **Early Bird** customers (timestamp ≤ 17 May 2026).
- Works on phone, tablet, and laptop browsers (responsive).
- No login required — dashboard runs on the event Wi-Fi only.

### Non-goals
- No queue management, no QR codes, no photo uploads, no payment flow.
- No editing of customer records. Read-only against the Google Sheet.
- No customer-facing screens.
- No authentication / user accounts (out of scope; rely on URL secrecy + network).

---

## 3. Functionality

### 3.1 Search
- Single search box at top of page.
- Accepts partial match on Preferred Name **or** Email Address.
- Case-insensitive, trims whitespace.
- Submitting (Enter or Search button) calls the backend; results render below.
- If multiple matches, list them as cards; staff clicks one to expand details.
- If no match, show "No customer found — check spelling or try email."

### 3.2 Customer detail card
For each matched customer, display:

| Field | Source column | Notes |
|-------|---------------|-------|
| Preferred Name | C | Heading |
| Early Bird badge | A (Timestamp) | Green badge if date ≤ 2026-05-17 |
| Email (school) | B | |
| Personal email | E | |
| WhatsApp number | F | Tap to copy |
| Program | D | |
| Preferred date | G | e.g. "22 May — Morning" |
| Minimal frames | H | Qty |
| Luxury frames | I | Qty |
| Extra prints | J | Qty |
| Notes / special requests | K | Shown only if non-empty |
| Registered on | A | Full date+time, small grey text |

### 3.3 Order summary
A prominent "Order" section inside the card showing the three quantities in large numerals so staff can read across the booth at a glance:

```
ORDER
─────────────────────────
Minimal frames    ×  2
Luxury frames     ×  1
Extra prints      ×  4
```

If a quantity is 0 or blank, dim or hide the row.

### 3.4 Early bird logic
- Parse column A as `M/D/YYYY HH:MM:SS` (sheet format).
- `is_early_bird = timestamp.date <= 2026-05-17`.
- Render a pill/badge near the customer name:
  - Early Bird → green pill, label `EARLY BIRD`
  - Otherwise → no badge (keep UI clean)

### 3.5 Refresh
- Manual refresh button to re-fetch the customer (in case the sheet was edited).
- No background polling — sheets data is essentially static during the event.

---

## 4. Requirements

### 4.1 Functional
- FR-1: User can search by partial Preferred Name (case-insensitive).
- FR-2: User can search by partial Email Address (school or personal).
- FR-3: Search returns matched customers within 2 seconds on event Wi-Fi.
- FR-4: Display order quantities (minimal, luxury, extra prints).
- FR-5: Display early bird badge when registration timestamp ≤ 2026-05-17.
- FR-6: Display contact info (WhatsApp, both emails).
- FR-7: Display program and preferred date.
- FR-8: Display notes/special requests when present.
- FR-9: If multiple matches, allow staff to pick one.
- FR-10: Manual refresh re-queries the live Google Sheet.

### 4.2 Non-functional
- NFR-1: Mobile-first responsive layout (works at 360px width up to desktop).
- NFR-2: Initial page load < 1.5s on 4G.
- NFR-3: Search response < 2s p95.
- NFR-4: No customer PII stored client-side beyond the active session.
- NFR-5: Dashboard URL should not be publicly linked; rely on URL secrecy.
- NFR-6: Works offline-tolerantly — show clear error if Sheets API is unreachable.

### 4.3 Data
- Source of truth: existing Google Sheet (`SPREADSHEET_ID=1dANyEqmPQxFjOG46LQWmgeTqwtKSkSMpF3gXmQM0bYE`, GID `760654342`).
- Columns A–K are read. Column L (QR Status) is **not** used.
- Service account with read-only Sheets access.

### 4.4 Environment variables
| Variable | Purpose |
|----------|---------|
| `SPREADSHEET_ID` | Google Sheet ID |
| `SHEET_GID` | Tab GID |
| `GOOGLE_SERVICE_ACCOUNT_BASE64` | Base64-encoded service account JSON (read-only Sheets scope) |

Redis and Vercel Blob are **no longer needed** for this dashboard.

---

## 5. System design

### 5.1 Architecture overview
Single Next.js 16 app deployed to Vercel. One page, one API route, one Sheets helper.

```
┌─────────────────────┐       ┌──────────────────────┐       ┌─────────────────┐
│ Staff browser       │──────▶│ Next.js (Vercel)     │──────▶│ Google Sheets   │
│  /dashboard         │◀──────│  /api/customers      │◀──────│  (pre-reg list) │
└─────────────────────┘       └──────────────────────┘       └─────────────────┘
```

- Browser hits `/dashboard` (React page).
- On search submit, page calls `/api/customers/search?q=...`.
- API route reads the Sheet via service account, filters in-memory, returns matches.
- Optional: cache the Sheet read for 30s in serverless memory to reduce Sheets API calls.

### 5.2 File layout (proposed)
```
app/
├── dashboard/
│   └── page.tsx              Single-page search UI
├── api/
│   └── customers/
│       └── search/route.ts   GET ?q=... → matched customers
lib/
├── sheets.ts                 Existing — extend with searchCustomers()
└── models.ts                 Add Customer record type for dashboard
```

The existing queue-related routes (`/api/queue/*`, `/api/token/*`, `/api/photo/*`) and pages (`/admin`, `/queue`, `/photo`, `/review`, `/wait`) become **dormant**. Decision pending: delete now, or leave in place for possible later revival. Recommended: **delete after dashboard ships**, to keep the repo small.

### 5.3 API contract

**`GET /api/customers/search?q=<query>`**

Response 200:
```json
{
  "matches": [
    {
      "preferred_name": "Jane Doe",
      "email": "jane@school.edu",
      "personal_email": "jane@gmail.com",
      "whatsapp": "+66812345678",
      "program": "Master's degree",
      "preferred_date": "22 May — Morning",
      "minimal_frames": 2,
      "luxury_frames": 1,
      "extra_prints": 4,
      "notes": "Allergic to glitter",
      "registered_at": "2026-05-10T14:32:11+07:00",
      "is_early_bird": true
    }
  ]
}
```

Response 400 if `q` is missing or < 2 chars: `{ "detail": "Query must be at least 2 characters" }`.
Response 503 if Sheets API fails: `{ "detail": "Could not reach Google Sheets" }`.

### 5.4 Search algorithm
1. Read all rows from sheet (range `A2:K`).
2. Normalize `q` → lowercase, trim.
3. For each row, build a `Customer` object.
4. Match if `q` is a substring of `preferred_name.toLowerCase()` OR of `email.toLowerCase()` OR `personal_email.toLowerCase()`.
5. Sort matches by `preferred_name` ascending.
6. Cap at 20 results; if exceeded, return a hint to refine.

### 5.5 Early bird computation
```ts
const earlyBirdCutoff = new Date('2026-05-17T23:59:59+07:00');
const is_early_bird = registeredAt <= earlyBirdCutoff;
```
Parse the sheet timestamp as Bangkok time (UTC+7) to avoid off-by-one near midnight.

### 5.6 Caching
- In-memory cache in the API route module: `{ rows, fetchedAt }`.
- TTL: 30 seconds. Reduces Sheets API quota usage when multiple staff search at once.
- Manual refresh from UI bypasses cache via a `?fresh=1` query param.

### 5.7 UI layout (wireframe sketch)
```
┌──────────────────────────────────────────────┐
│  Photo Booth — Staff Lookup                  │
│  ┌────────────────────────────┐  ┌────────┐  │
│  │ Search name or email...    │  │ Search │  │
│  └────────────────────────────┘  └────────┘  │
│                                              │
│  ┌────────────────────────────────────────┐  │
│  │ Jane Doe          [EARLY BIRD]         │  │
│  │ Master's degree • 22 May — Morning     │  │
│  │ jane@school.edu  +66812345678          │  │
│  │ ─────────────────────────────────────  │  │
│  │ ORDER                                  │  │
│  │   Minimal frames   × 2                 │  │
│  │   Luxury frames    × 1                 │  │
│  │   Extra prints     × 4                 │  │
│  │ ─────────────────────────────────────  │  │
│  │ Notes: Allergic to glitter             │  │
│  │ Registered: 10 May 2026, 14:32         │  │
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

### 5.8 Error handling
- Sheets unreachable → toast "Could not reach Google Sheets. Try again."
- Empty query → button disabled.
- 0 results → empty state with hint.
- > 20 results → show 20 + message "Refine your search to see more."

### 5.9 Security
- No auth in v1. Mitigations:
  - URL is not linked from public pages.
  - Dashboard does not expose any write actions.
  - Sheet contains only event registration data, not financial/credentials.
- v2 (optional): protect with a static shared password env var or Vercel preview password.

---

## 6. Deployment

- Deploy to Vercel using existing project.
- Set 3 env vars: `SPREADSHEET_ID`, `SHEET_GID`, `GOOGLE_SERVICE_ACCOUNT_BASE64`.
- Service account needs **read-only** access (`https://www.googleapis.com/auth/spreadsheets.readonly`) — narrower than current setup.
- Share the Sheet with the service account email as **Viewer** (not Editor).

---

## 7. Open questions

1. **Delete old queue/photo code now or after dashboard ships?** Recommend after.
2. **Auth in v1?** Currently planned as none. Confirm acceptable for the event.
3. **Should search also match WhatsApp number?** Not in current scope — add if staff requests.
4. **Multi-language?** Sheet contains Thai and English names. Current substring match handles both since it operates on raw strings.
5. **Should dashboard show a count of total Early Bird customers?** Could add a summary header.

---

## 8. Out of scope (explicit)

- Editing customer records
- Adding new customers
- Marking customers as "served" / "checked in"
- Photo capture, review, or printing
- Payment processing
- Real-time notifications
- Analytics / reporting beyond the per-customer card
