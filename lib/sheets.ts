import { google } from "googleapis";
import type { Customer, DaySchedule, QueueItem, SlotBooking, SlotRow } from "./models";

const EARLY_BIRD_CUTOFF_ISO = "2026-05-17T23:59:59+07:00";
const SHEET_RANGE = "A2:K";
const TIMESLOT_RANGE = "A2:H";
const CACHE_TTL_MS = 30_000;

type CacheEntry = { rows: string[][]; fetchedAt: number };
let cache: CacheEntry | null = null;

// Each day's time-slot form has a slightly different column layout, so the
// column indices are configured per sheet (0-based: A=0, B=1, …).
type DaySheetConfig = {
  day: string;
  idEnv: string;
  gidEnv: string;
  emailCol: number;
  nameCol: number;
  paymentCol: number;
  timeslotCol: number;
  notesCol: number;
};

const DAY_SHEETS: DaySheetConfig[] = [
  {
    day: "22 May",
    idEnv: "TIMESLOT_MAY22_SPREADSHEET_ID",
    gidEnv: "TIMESLOT_MAY22_SHEET_GID",
    emailCol: 1, // B
    nameCol: 2, // C
    paymentCol: 4, // E (extra WhatsApp column shifts everything right)
    timeslotCol: 5, // F
    notesCol: 6, // G
  },
];

type TimeslotEntry = {
  email: string;
  name: string;
  day: string;
  timeslot: string;
  notes: string;
  deposited: boolean;
};
const timeslotCache = new Map<string, { entries: TimeslotEntry[]; fetchedAt: number }>();

function buildAuth(readWrite: boolean) {
  const b64 = process.env.GOOGLE_SERVICE_ACCOUNT_BASE64;
  if (!b64) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_BASE64 is not set");
  }
  const json = Buffer.from(b64, "base64").toString("utf8");
  const creds = JSON.parse(json) as { client_email: string; private_key: string };
  return new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: [
      readWrite
        ? "https://www.googleapis.com/auth/spreadsheets"
        : "https://www.googleapis.com/auth/spreadsheets.readonly",
    ],
  });
}

function getAuth() {
  return buildAuth(false);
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

async function fetchDaySheet(cfg: DaySheetConfig, fresh: boolean): Promise<TimeslotEntry[]> {
  const spreadsheetId = process.env[cfg.idEnv];
  const gidStr = process.env[cfg.gidEnv];
  if (!spreadsheetId || !gidStr) return [];

  const now = Date.now();
  const cached = timeslotCache.get(cfg.day);
  if (!fresh && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.entries;
  }

  try {
    const auth = getAuth();
    const sheetName = await resolveSheetName(spreadsheetId, Number(gidStr), auth);
    const sheets = google.sheets({ version: "v4", auth });
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!${TIMESLOT_RANGE}`,
      valueRenderOption: "FORMATTED_VALUE",
      dateTimeRenderOption: "FORMATTED_STRING",
    });
    const rows = (res.data.values ?? []) as string[][];
    const entries: TimeslotEntry[] = rows
      .map((r) => ({
        email: (r[cfg.emailCol] ?? "").trim().toLowerCase(),
        name: (r[cfg.nameCol] ?? "").trim().toLowerCase(),
        day: cfg.day,
        timeslot: (r[cfg.timeslotCol] ?? "").trim(),
        notes: (r[cfg.notesCol] ?? "").trim(),
        deposited: (r[cfg.paymentCol] ?? "").trim().length > 0,
      }))
      .filter((e) => e.timeslot);
    timeslotCache.set(cfg.day, { entries, fetchedAt: now });
    return entries;
  } catch (err) {
    console.error(`[fetchDaySheet ${cfg.day}] failed (non-fatal):`, err);
    return [];
  }
}

async function fetchAllTimeslots(fresh: boolean): Promise<TimeslotEntry[]> {
  const perDay = await Promise.all(DAY_SHEETS.map((cfg) => fetchDaySheet(cfg, fresh)));
  return perDay.flat();
}

function findBookings(c: Customer, entries: TimeslotEntry[]): SlotBooking[] {
  if (entries.length === 0) return [];
  const schoolEmail = c.email.toLowerCase();
  const personalEmail = c.personal_email.toLowerCase();
  const name = c.preferred_name.toLowerCase();

  const bookings: SlotBooking[] = [];
  const matchedDays = new Set<string>();
  const take = (e: TimeslotEntry) => {
    bookings.push({
      day: e.day,
      timeslot: e.timeslot,
      notes: e.notes || null,
      deposited: e.deposited,
    });
    matchedDays.add(e.day);
  };

  // Email match first (most reliable), at most one booking per day.
  for (const e of entries) {
    if (matchedDays.has(e.day) || !e.email) continue;
    if (e.email === schoolEmail || e.email === personalEmail) take(e);
  }
  // Name fallback for any day not yet matched.
  if (name) {
    for (const e of entries) {
      if (matchedDays.has(e.day) || !e.name) continue;
      if (e.name === name) take(e);
    }
  }

  bookings.sort((a, b) => a.day.localeCompare(b.day));
  return bookings;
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
    bookings: [],
  };
}

// Each day's "Slot Status" tab lives in the same spreadsheet as its booking form.
const SLOT_STATUS_RANGE = "'Slot Status'!A2:E";
const SLOT_SHEETS: { day: string; idEnv: string }[] = [
  { day: "22 May", idEnv: "TIMESLOT_MAY22_SPREADSHEET_ID" },
];
const scheduleCache = new Map<string, { schedule: DaySchedule; fetchedAt: number }>();

async function fetchDaySchedule(
  cfg: { day: string; idEnv: string },
  fresh: boolean,
): Promise<DaySchedule | null> {
  const spreadsheetId = process.env[cfg.idEnv];
  if (!spreadsheetId) return null;

  const now = Date.now();
  const cached = scheduleCache.get(cfg.day);
  if (!fresh && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.schedule;
  }

  try {
    const auth = getAuth();
    const sheets = google.sheets({ version: "v4", auth });
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: SLOT_STATUS_RANGE,
      valueRenderOption: "FORMATTED_VALUE",
      dateTimeRenderOption: "FORMATTED_STRING",
    });
    const rows = (res.data.values ?? []) as string[][];
    const slots: SlotRow[] = [];
    for (const r of rows) {
      const status = (r[1] ?? "").trim().toUpperCase();
      if (status !== "FREE" && status !== "BOOKED") continue; // skip summary/blank rows
      slots.push({
        time: (r[0] ?? "").trim(),
        status: status as SlotRow["status"],
        booked_by: (r[2] ?? "").trim(),
        email: (r[3] ?? "").trim(),
        paid: (r[4] ?? "").trim(),
      });
    }
    const booked = slots.filter((s) => s.status === "BOOKED").length;
    const free = slots.filter((s) => s.status === "FREE").length;
    const schedule: DaySchedule = { day: cfg.day, slots, booked, free };
    scheduleCache.set(cfg.day, { schedule, fetchedAt: now });
    return schedule;
  } catch (err) {
    console.error(`[fetchDaySchedule ${cfg.day}] failed:`, err);
    return null;
  }
}

export async function getSchedules(fresh = false): Promise<DaySchedule[]> {
  const results = await Promise.all(SLOT_SHEETS.map((c) => fetchDaySchedule(c, fresh)));
  return results.filter((s): s is DaySchedule => s !== null);
}

const MAX_RESULTS = 20;

export type SearchResult = { matches: Customer[]; truncated: boolean };

export async function searchCustomers(query: string, fresh = false): Promise<SearchResult> {
  const q = query.trim().toLowerCase();
  const [rows, timeslots] = await Promise.all([
    fetchRows(fresh),
    fetchAllTimeslots(fresh),
  ]);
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

  for (const c of hits) {
    c.bookings = findBookings(c, timeslots);
  }

  hits.sort((a, b) => a.preferred_name.localeCompare(b.preferred_name));
  const truncated = hits.length > MAX_RESULTS;
  return { matches: hits.slice(0, MAX_RESULTS), truncated };
}

function formatExportDate(iso: string): string {
  const d = iso ? new Date(iso) : new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

/**
 * Append a queue entry as a new row to the export sheet. Writes columns A–I and
 * K (Remark) but never column J (Total) — that holds the user's custom formula.
 * Best-effort: throws on failure so the caller can log; queue creation itself
 * does not depend on this succeeding.
 */
export async function exportQueueRow(item: QueueItem): Promise<void> {
  const spreadsheetId = process.env.QUEUE_EXPORT_SPREADSHEET_ID;
  if (!spreadsheetId) return;
  const gid = Number(process.env.QUEUE_EXPORT_SHEET_GID ?? "0");

  const auth = buildAuth(true);
  const sheetName = await resolveSheetName(spreadsheetId, gid, auth);
  const sheets = google.sheets({ version: "v4", auth });

  // A=Date B=Name C=All_Print D=Free print E=Deposit F=luxury
  // G=Minimal H=additional-time I=External-print  (J=Total skipped)
  const rowAtoI = [
    formatExportDate(item.added_at),
    item.name,
    item.all_prints,
    item.free_prints,
    item.deposit,
    item.luxury_frames,
    item.minimal_frames,
    item.additional_time,
    item.external_print,
  ];

  const appendRes = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${sheetName}'!A:I`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [rowAtoI] },
  });

  // Write K (Remark) on the same row, leaving J (Total formula) untouched.
  const updatedRange = appendRes.data.updates?.updatedRange ?? "";
  const rowNum = Number(updatedRange.split("!")[1]?.match(/\d+/)?.[0]);
  if (rowNum && item.note) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${sheetName}'!K${rowNum}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[item.note]] },
    });
  }
}
