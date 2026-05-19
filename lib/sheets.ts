import { google } from "googleapis";
import type { Customer } from "./models";

const EARLY_BIRD_CUTOFF_ISO = "2026-05-17T23:59:59+07:00";
const SHEET_RANGE = "A2:K";
const CACHE_TTL_MS = 30_000;

type CacheEntry = { rows: string[][]; fetchedAt: number };
let cache: CacheEntry | null = null;

function getAuth() {
  const b64 = process.env.GOOGLE_SERVICE_ACCOUNT_BASE64;
  if (!b64) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_BASE64 is not set");
  }
  const json = Buffer.from(b64, "base64").toString("utf8");
  const creds = JSON.parse(json) as { client_email: string; private_key: string };
  return new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
}

async function resolveSheetName(spreadsheetId: string, gid: number, auth: ReturnType<typeof getAuth>) {
  const sheets = google.sheets({ version: "v4", auth });
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets(properties(sheetId,title))",
  });
  const match = meta.data.sheets?.find((s) => s.properties?.sheetId === gid);
  if (!match?.properties?.title) {
    throw new Error(`Sheet with GID ${gid} not found in spreadsheet`);
  }
  return match.properties.title;
}

async function fetchRows(fresh: boolean): Promise<string[][]> {
  const now = Date.now();
  if (!fresh && cache && now - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.rows;
  }
  const spreadsheetId = process.env.SPREADSHEET_ID;
  const gidStr = process.env.SHEET_GID;
  if (!spreadsheetId || !gidStr) {
    throw new Error("SPREADSHEET_ID and SHEET_GID must be set");
  }
  const auth = getAuth();
  const sheetName = await resolveSheetName(spreadsheetId, Number(gidStr), auth);
  const sheets = google.sheets({ version: "v4", auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetName}!${SHEET_RANGE}`,
    valueRenderOption: "FORMATTED_VALUE",
    dateTimeRenderOption: "FORMATTED_STRING",
  });
  const rows = (res.data.values ?? []) as string[][];
  cache = { rows, fetchedAt: now };
  return rows;
}

/**
 * Parse the sheet timestamp string ("M/D/YYYY HH:MM:SS") as Bangkok time (UTC+7)
 * and return an ISO 8601 string with the +07:00 offset.
 */
function parseSheetTimestamp(raw: string): { iso: string; date: Date } | null {
  if (!raw) return null;
  const match = raw
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, m, d, y, hh, mm, ss] = match;
  const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}T${hh.padStart(
    2,
    "0",
  )}:${mm}:${ss}+07:00`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return { iso, date };
}

function parseQty(raw: string | undefined): number {
  if (!raw) return 0;
  const n = parseInt(raw.toString().trim(), 10);
  return Number.isFinite(n) ? n : 0;
}

function rowToCustomer(row: string[]): Customer | null {
  // A=0 timestamp, B=1 email, C=2 preferred name, D=3 program, E=4 personal email,
  // F=5 whatsapp, G=6 preferred date, H=7 minimal, I=8 luxury, J=9 extra prints, K=10 notes
  const preferred_name = (row[2] ?? "").trim();
  const email = (row[1] ?? "").trim();
  if (!preferred_name && !email) return null;

  const ts = parseSheetTimestamp(row[0] ?? "");
  const cutoff = new Date(EARLY_BIRD_CUTOFF_ISO);
  const is_early_bird = ts ? ts.date.getTime() <= cutoff.getTime() : false;

  return {
    preferred_name,
    email,
    personal_email: (row[4] ?? "").trim(),
    whatsapp: (row[5] ?? "").trim(),
    program: (row[3] ?? "").trim(),
    preferred_date: (row[6] ?? "").trim(),
    minimal_frames: parseQty(row[7]),
    luxury_frames: parseQty(row[8]),
    extra_prints: parseQty(row[9]),
    notes: (row[10] ?? "").trim(),
    registered_at: ts ? ts.iso : "",
    is_early_bird,
  };
}

const MAX_RESULTS = 20;

export type SearchResult = { matches: Customer[]; truncated: boolean };

export async function searchCustomers(query: string, fresh = false): Promise<SearchResult> {
  const q = query.trim().toLowerCase();
  const rows = await fetchRows(fresh);
  const all = rows
    .map(rowToCustomer)
    .filter((c): c is Customer => c !== null);

  const hits = all.filter((c) => {
    return (
      c.preferred_name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.personal_email.toLowerCase().includes(q)
    );
  });

  hits.sort((a, b) => a.preferred_name.localeCompare(b.preferred_name));
  const truncated = hits.length > MAX_RESULTS;
  return { matches: hits.slice(0, MAX_RESULTS), truncated };
}
