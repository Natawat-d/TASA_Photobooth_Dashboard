"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  Customer,
  DaySchedule,
  ErrorResponse,
  QueueItem,
  QueueResponse,
  ScheduleResponse,
  SearchResponse,
  SlotBooking,
  SlotRow,
} from "@/lib/models";

type Status = "idle" | "loading" | "ok" | "error";
type View = "search" | "schedule" | "queue";

export default function DashboardPage() {
  const [view, setView] = useState<View>("search");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [matches, setMatches] = useState<Customer[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const canSearch = query.trim().length >= 2;

  const runSearch = useCallback(
    async (fresh = false) => {
      if (!canSearch) return;
      setStatus("loading");
      setError(null);
      try {
        const url = `/api/customers/search?q=${encodeURIComponent(query.trim())}${
          fresh ? "&fresh=1" : ""
        }`;
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as Partial<ErrorResponse>;
          throw new Error(body.detail ?? `Request failed (${res.status})`);
        }
        const body = (await res.json()) as SearchResponse;
        setMatches(body.matches);
        setTruncated(Boolean(body.truncated));
        setExpanded(body.matches.length === 1 ? 0 : null);
        setStatus("ok");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unknown error");
        setMatches([]);
        setTruncated(false);
        setStatus("error");
      }
    },
    [canSearch, query],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(false);
  };

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1200);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen">
      <BrandHeader />

      <main className="mx-auto max-w-2xl px-4 pb-12 pt-6 sm:pt-10">
        <div className="mb-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--tasa-red)]">
            Staff Console
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[var(--tasa-navy)] sm:text-3xl">
            {view === "search"
              ? "Customer Lookup"
              : view === "schedule"
                ? "Slot Schedule"
                : "Booth Queue"}
          </h1>
          <p className="mt-1 text-sm text-[var(--tasa-muted)]">
            {view === "search"
              ? "Find a pre-registered customer by name or email."
              : view === "schedule"
                ? "Live 10-minute slot status for 22 May."
                : "Customers waiting at the booth."}
          </p>
        </div>

        <div className="mb-6 inline-flex rounded-xl border-2 border-[var(--tasa-cream-deep)] bg-white p-1">
          {(["search", "schedule", "queue"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold uppercase tracking-wider transition sm:px-4 ${
                view === v
                  ? "bg-[var(--tasa-navy)] text-white shadow-sm"
                  : "text-[var(--tasa-navy)] hover:bg-[var(--tasa-cream)]"
              }`}
            >
              {v === "search" ? "Lookup" : v === "schedule" ? "Schedule" : "Queue"}
            </button>
          ))}
        </div>

        {view === "schedule" ? (
          <ScheduleView />
        ) : view === "queue" ? (
          <QueueView />
        ) : (
        <>
        <form onSubmit={handleSubmit} className="mb-6 flex gap-2">
          <input
            type="search"
            inputMode="search"
            autoFocus
            autoComplete="off"
            placeholder="Search name or email…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 rounded-xl border-2 border-[var(--tasa-cream-deep)] bg-white px-4 py-3 text-base text-[var(--tasa-ink)] shadow-sm outline-none transition placeholder:text-[var(--tasa-muted)]/70 focus:border-[var(--tasa-navy)] focus:ring-4 focus:ring-[var(--tasa-navy)]/10"
          />
          <button
            type="submit"
            disabled={!canSearch || status === "loading"}
            className="rounded-xl bg-[var(--tasa-red)] px-5 py-3 text-sm font-semibold uppercase tracking-wider text-white shadow-sm transition enabled:hover:bg-[var(--tasa-red-soft)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status === "loading" ? "…" : "Search"}
          </button>
        </form>

        {status === "ok" && matches.length > 0 && (
          <div className="mb-3 flex items-center justify-between text-xs text-[var(--tasa-muted)]">
            <span>
              {matches.length} {matches.length === 1 ? "result" : "results"}
              {truncated ? " — refine your search to see more" : ""}
            </span>
            <button
              type="button"
              onClick={() => void runSearch(true)}
              className="rounded-md border border-[var(--tasa-cream-deep)] bg-white px-2 py-1 text-xs font-medium text-[var(--tasa-navy)] transition hover:border-[var(--tasa-navy)] hover:text-[var(--tasa-navy)]"
            >
              ↻ Refresh
            </button>
          </div>
        )}

        {status === "error" && (
          <div className="rounded-xl border-2 border-[var(--tasa-red)]/30 bg-white px-4 py-3 text-sm text-[var(--tasa-red)]">
            {error ?? "Something went wrong."}
          </div>
        )}

        {status === "ok" && matches.length === 0 && (
          <div className="rounded-xl border-2 border-dashed border-[var(--tasa-cream-deep)] bg-white px-4 py-8 text-center text-sm text-[var(--tasa-muted)]">
            No customer found — check spelling or try email.
          </div>
        )}

        <ul className="space-y-3">
          {matches.map((c, i) => (
            <CustomerCard
              key={`${c.email || c.preferred_name}-${i}`}
              customer={c}
              expanded={expanded === i || matches.length === 1}
              onToggle={() => setExpanded((cur) => (cur === i ? null : i))}
              onCopy={copyToClipboard}
              copiedKey={copiedKey}
              cardKey={`${i}`}
            />
          ))}
        </ul>
        </>
        )}

        <footer className="mt-12 text-center text-[11px] uppercase tracking-[0.2em] text-[var(--tasa-muted)]/70">
          Thai-AIT Student Association · Room B101, AITCC
        </footer>
      </main>
    </div>
  );
}

function ScheduleView() {
  const [status, setStatus] = useState<Status>("idle");
  const [schedules, setSchedules] = useState<DaySchedule[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState<string | null>(null);

  const load = useCallback(async (fresh = false) => {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch(`/api/slots${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as Partial<ErrorResponse>;
        throw new Error(body.detail ?? `Request failed (${res.status})`);
      }
      const body = (await res.json()) as ScheduleResponse;
      setSchedules(body.schedules);
      setActiveDay((cur) => cur ?? body.schedules[0]?.day ?? null);
      setStatus("ok");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  if (status === "loading" && schedules.length === 0) {
    return <p className="py-8 text-center text-sm text-[var(--tasa-muted)]">Loading schedule…</p>;
  }
  if (status === "error") {
    return (
      <div className="rounded-xl border-2 border-[var(--tasa-red)]/30 bg-white px-4 py-3 text-sm text-[var(--tasa-red)]">
        {error ?? "Something went wrong."}
      </div>
    );
  }

  const active = schedules.find((s) => s.day === activeDay) ?? schedules[0];

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border-2 border-[var(--tasa-cream-deep)] bg-white p-1">
          {schedules.map((s) => (
            <button
              key={s.day}
              type="button"
              onClick={() => setActiveDay(s.day)}
              className={`rounded-md px-3 py-1 text-sm font-semibold transition ${
                active?.day === s.day
                  ? "bg-[var(--tasa-navy)] text-white"
                  : "text-[var(--tasa-navy)] hover:bg-[var(--tasa-cream)]"
              }`}
            >
              {s.day}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          className="rounded-md border border-[var(--tasa-cream-deep)] bg-white px-2 py-1 text-xs font-medium text-[var(--tasa-navy)] transition hover:border-[var(--tasa-navy)]"
        >
          ↻ Refresh
        </button>
      </div>

      {active && (
        <>
          <div className="mb-3 flex gap-2 text-xs font-semibold">
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">
              {active.booked} booked
            </span>
            <span className="rounded-full bg-[var(--tasa-cream-deep)] px-2.5 py-1 text-[var(--tasa-muted)]">
              {active.free} free
            </span>
          </div>
          <ul className="overflow-hidden rounded-xl border-2 border-[var(--tasa-cream-deep)] bg-white">
            {active.slots.map((slot, i) => (
              <SlotItem key={`${slot.time}-${i}`} slot={slot} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function QueueView() {
  const [status, setStatus] = useState<Status>("idle");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/queue", { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as Partial<ErrorResponse>;
        throw new Error(body.detail ?? `Request failed (${res.status})`);
      }
      const body = (await res.json()) as QueueResponse;
      setItems(body.items);
      setStatus("ok");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markServed = async (id: string) => {
    setRemoving(id);
    try {
      const res = await fetch(`/api/queue/${id}`, { method: "DELETE" });
      if (res.ok) setItems((cur) => cur.filter((x) => x.id !== id));
    } finally {
      setRemoving(null);
    }
  };

  const patchItem = async (id: string, patch: Partial<QueueItem>): Promise<boolean> => {
    const res = await fetch(`/api/queue/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { item: QueueItem };
    setItems((cur) => cur.map((x) => (x.id === id ? data.item : x)));
    return true;
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-[var(--tasa-muted)]">
        <span>
          {status === "ok" ? `${items.length} in queue` : status === "loading" ? "Loading…" : ""}
        </span>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-md border border-[var(--tasa-cream-deep)] bg-white px-2 py-1 text-xs font-medium text-[var(--tasa-navy)] transition hover:border-[var(--tasa-navy)]"
        >
          ↻ Refresh
        </button>
      </div>

      {status === "error" && (
        <div className="rounded-xl border-2 border-[var(--tasa-red)]/30 bg-white px-4 py-3 text-sm text-[var(--tasa-red)]">
          {error ?? "Something went wrong."}
        </div>
      )}

      {status === "ok" && items.length === 0 && (
        <div className="rounded-xl border-2 border-dashed border-[var(--tasa-cream-deep)] bg-white px-4 py-8 text-center text-sm text-[var(--tasa-muted)]">
          Queue is empty.
        </div>
      )}

      <ol className="space-y-3">
        {items.map((item, i) => (
          <QueueCard
            key={item.id}
            item={item}
            position={i + 1}
            busy={removing === item.id}
            onServed={() => void markServed(item.id)}
            onPatch={(patch) => patchItem(item.id, patch)}
          />
        ))}
      </ol>
    </div>
  );
}

function QueueCard({
  item,
  position,
  busy,
  onServed,
  onPatch,
}: {
  item: QueueItem;
  position: number;
  busy: boolean;
  onServed: () => void;
  onPatch: (patch: Partial<QueueItem>) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => toDraft(item));
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    setDraft(toDraft(item));
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    const ok = await onPatch({
      name: draft.name.trim(),
      email: draft.email.trim(),
      luxury_frames: u(draft.luxury_frames),
      minimal_frames: u(draft.minimal_frames),
      all_prints: u(draft.all_prints),
      free_prints: u(draft.free_prints),
      external_print: u(draft.external_print),
      additional_time: u(draft.additional_time),
      deposit: draft.deposit >= 1 ? 1 : 0,
      note: draft.note,
    });
    setSaving(false);
    if (ok) setEditing(false);
  };

  const counts: Array<{ label: string; qty: number }> = [
    { label: "Luxury", qty: item.luxury_frames },
    { label: "Minimal", qty: item.minimal_frames },
    { label: "All prints", qty: item.all_prints },
    { label: "Free prints", qty: item.free_prints },
    { label: "External print", qty: item.external_print },
    { label: "+Time", qty: item.additional_time },
  ].filter((x) => x.qty > 0);

  const added = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Bangkok",
      }).format(new Date(item.added_at));
    } catch {
      return "";
    }
  }, [item.added_at]);

  return (
    <li className="overflow-hidden rounded-2xl border-2 border-[var(--tasa-cream-deep)] bg-white shadow-sm">
      <div className="flex items-start gap-3 px-4 py-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--tasa-navy)] text-sm font-bold text-white tabular-nums">
          {position}
        </span>

        {editing ? (
          <div className="min-w-0 flex-1">
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
                  Name
                </label>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2 text-sm outline-none focus:border-[var(--tasa-navy)]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
                  Email
                </label>
                <input
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2 text-sm outline-none focus:border-[var(--tasa-navy)]"
                />
              </div>
              <UintField label="Luxury frames" value={draft.luxury_frames} onChange={(v) => setDraft({ ...draft, luxury_frames: v })} />
              <UintField label="Minimal frames" value={draft.minimal_frames} onChange={(v) => setDraft({ ...draft, minimal_frames: v })} />
              <UintField label="All prints" value={draft.all_prints} onChange={(v) => setDraft({ ...draft, all_prints: v })} />
              <UintField label="Free prints" value={draft.free_prints} onChange={(v) => setDraft({ ...draft, free_prints: v })} />
              <UintField label="External print" value={draft.external_print} onChange={(v) => setDraft({ ...draft, external_print: v })} />
              <UintField label="Additional time" value={draft.additional_time} onChange={(v) => setDraft({ ...draft, additional_time: v })} />
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
                  Deposit
                </label>
                <select
                  value={String(draft.deposit)}
                  onChange={(e) => setDraft({ ...draft, deposit: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-[var(--tasa-cream-deep)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--tasa-navy)]"
                >
                  <option value="0">0 — No deposit</option>
                  <option value="1">1 — Deposited</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
                  Note
                </label>
                <textarea
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                  rows={2}
                  className="mt-1 w-full resize-y rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2 text-sm outline-none focus:border-[var(--tasa-navy)]"
                />
              </div>
            </div>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving}
                className="flex-1 rounded-lg bg-[var(--tasa-red)] px-4 py-2 text-sm font-semibold uppercase tracking-wider text-white transition enabled:hover:bg-[var(--tasa-red-soft)] disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save changes"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                disabled={saving}
                className="rounded-lg border border-[var(--tasa-cream-deep)] px-4 py-2 text-sm font-medium text-[var(--tasa-navy)]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-lg font-bold text-[var(--tasa-navy)]">{item.name}</h2>
                {item.deposit >= 1 ? (
                  <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    ✓ Deposit
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-[var(--tasa-red)]/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    No deposit
                  </span>
                )}
              </div>
              {added && <span className="shrink-0 text-[11px] text-[var(--tasa-muted)]">{added}</span>}
            </div>
            {item.email && <p className="truncate text-xs text-[var(--tasa-muted)]">{item.email}</p>}

            {counts.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {counts.map((c) => (
                  <span
                    key={c.label}
                    className="rounded-full bg-[var(--tasa-cream)] px-2 py-0.5 text-xs font-semibold text-[var(--tasa-navy)]"
                  >
                    {c.label} ×{c.qty}
                  </span>
                ))}
              </div>
            )}

            {item.note && (
              <p className="mt-2 whitespace-pre-wrap rounded-lg border-l-4 border-[var(--tasa-red)] bg-[var(--tasa-gold-soft)]/50 px-3 py-2 text-sm text-[var(--tasa-ink)]">
                {item.note}
              </p>
            )}

            <button
              type="button"
              onClick={startEdit}
              className="mt-3 rounded-md border border-[var(--tasa-navy)] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--tasa-navy)] transition hover:bg-[var(--tasa-navy)] hover:text-white"
            >
              ✎ Edit
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onServed}
        disabled={busy || editing}
        className="w-full border-t border-[var(--tasa-cream-deep)] bg-emerald-50 py-2.5 text-sm font-semibold uppercase tracking-wider text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
      >
        {busy ? "Removing…" : "✓ Mark served"}
      </button>
    </li>
  );
}

type QueueDraft = {
  name: string;
  email: string;
  luxury_frames: string;
  minimal_frames: string;
  all_prints: string;
  free_prints: string;
  external_print: string;
  additional_time: string;
  deposit: number;
  note: string;
};

function toDraft(item: QueueItem): QueueDraft {
  return {
    name: item.name,
    email: item.email,
    luxury_frames: String(item.luxury_frames),
    minimal_frames: String(item.minimal_frames),
    all_prints: String(item.all_prints),
    free_prints: String(item.free_prints),
    external_print: String(item.external_print),
    additional_time: String(item.additional_time),
    deposit: item.deposit,
    note: item.note,
  };
}

function u(v: string): number {
  const n = Math.max(0, Math.trunc(Number(v)));
  return Number.isFinite(n) ? n : 0;
}

function SlotItem({ slot }: { slot: SlotRow }) {
  const booked = slot.status === "BOOKED";
  return (
    <li
      className={`flex items-center justify-between gap-3 border-b border-[var(--tasa-cream-deep)] px-4 py-2.5 last:border-b-0 ${
        booked ? "bg-white" : "bg-[var(--tasa-cream)]/40"
      }`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`w-20 shrink-0 text-sm font-bold tabular-nums ${
            booked ? "text-[var(--tasa-navy)]" : "text-[var(--tasa-muted)]"
          }`}
        >
          {slot.time}
        </span>
        {booked ? (
          <span className="truncate text-sm text-[var(--tasa-ink)]">{slot.booked_by || "Booked"}</span>
        ) : (
          <span className="text-sm font-medium text-emerald-700">Available</span>
        )}
      </div>
      {booked && slot.paid && (
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
            slot.paid.toUpperCase() === "YES"
              ? "bg-emerald-600 text-white"
              : "bg-[var(--tasa-gold)] text-[var(--tasa-navy)]"
          }`}
        >
          {slot.paid.toUpperCase() === "YES" ? "✓ Paid" : slot.paid}
        </span>
      )}
    </li>
  );
}

function BrandHeader() {
  return (
    <header className="border-b-4 border-[var(--tasa-gold)] bg-[var(--tasa-navy)] text-white shadow-md">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-baseline gap-2 leading-none">
          <span className="text-xl font-extrabold tracking-tight sm:text-2xl">TASA</span>
          <span
            className="text-3xl text-[var(--tasa-red-soft)] sm:text-4xl"
            style={{ fontFamily: "var(--font-script)" }}
          >
            Snap
          </span>
          <span className="hidden text-[10px] font-semibold uppercase tracking-[0.3em] text-white/70 sm:inline">
            Studio
          </span>
        </div>
        <LogoutButton />
      </div>
    </header>
  );
}

function LogoutButton() {
  const router = useRouter();
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };
  return (
    <button
      type="button"
      onClick={() => void logout()}
      className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/80 transition hover:bg-white/20"
    >
      Sign out
    </button>
  );
}

function CustomerCard({
  customer: c,
  expanded,
  onToggle,
  onCopy,
  copiedKey,
  cardKey,
}: {
  customer: Customer;
  expanded: boolean;
  onToggle: () => void;
  onCopy: (text: string, key: string) => void;
  copiedKey: string | null;
  cardKey: string;
}) {
  const registeredHuman = useMemo(() => formatRegistered(c.registered_at), [c.registered_at]);

  return (
    <li className="overflow-hidden rounded-2xl border-2 border-[var(--tasa-cream-deep)] bg-white shadow-sm transition hover:border-[var(--tasa-navy)]/30">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--tasa-cream)]/60"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-bold text-[var(--tasa-navy)]">
              {c.preferred_name || "(no name)"}
            </h2>
            {c.is_early_bird && <EarlyBirdBadge />}
            {c.bookings.some((b) => b.deposited) && <DepositedBadge />}
            {c.bookings.map((b) => (
              <TimeslotBadge key={b.day} day={b.day} slot={b.timeslot} />
            ))}
          </div>
          <p className="mt-0.5 truncate text-sm text-[var(--tasa-muted)]">
            {[c.program, c.preferred_date].filter(Boolean).join(" • ")}
          </p>
        </div>
        <span className="mt-1 text-xs text-[var(--tasa-navy)]/40">{expanded ? "▾" : "▸"}</span>
      </button>

      {expanded && (
        <div className="border-t border-[var(--tasa-cream-deep)] bg-[var(--tasa-cream)]/40 px-4 py-4">
          {c.bookings.length > 0 && (
            <div className="mb-4 space-y-2">
              {c.bookings.map((b) => (
                <BookingPanel key={b.day} booking={b} />
              ))}
            </div>
          )}

          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <Field label="Email (school)" value={c.email} />
            <Field label="Personal email" value={c.personal_email} />
            <Field
              label="WhatsApp"
              value={c.whatsapp}
              copyable
              copyKey={`${cardKey}-wa`}
              onCopy={onCopy}
              copiedKey={copiedKey}
            />
            <Field label="Preferred date" value={c.preferred_date} />
          </dl>

          <OrderSummary
            minimal={c.minimal_frames}
            luxury={c.luxury_frames}
            extra={c.extra_prints}
          />

          {c.notes && (
            <div className="mt-4 rounded-lg border-l-4 border-[var(--tasa-red)] bg-[var(--tasa-gold-soft)]/60 px-3 py-2 text-sm text-[var(--tasa-ink)]">
              <span className="font-bold uppercase tracking-wider text-[var(--tasa-red)] text-[10px]">
                Note ·
              </span>{" "}
              {c.notes}
            </div>
          )}

          {registeredHuman && (
            <p className="mt-4 text-[11px] uppercase tracking-wider text-[var(--tasa-muted)]/70">
              Registered: {registeredHuman}
            </p>
          )}

          <QueueComposer customer={c} />
          <EmailComposer customer={c} />
        </div>
      )}
    </li>
  );
}

function QueueComposer({ customer: c }: { customer: Customer }) {
  const [open, setOpen] = useState(false);
  const [luxury, setLuxury] = useState(String(c.luxury_frames || 0));
  const [minimal, setMinimal] = useState(String(c.minimal_frames || 0));
  const [allPrints, setAllPrints] = useState("0");
  const [freePrints, setFreePrints] = useState("0");
  const [externalPrint, setExternalPrint] = useState("0");
  const [additionalTime, setAdditionalTime] = useState("0");
  const [deposit, setDeposit] = useState("0");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const submit = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: c.preferred_name,
          email: c.email || c.personal_email,
          luxury_frames: Number(luxury) || 0,
          minimal_frames: Number(minimal) || 0,
          all_prints: Number(allPrints) || 0,
          free_prints: Number(freePrints) || 0,
          external_print: Number(externalPrint) || 0,
          additional_time: Number(additionalTime) || 0,
          deposit: Number(deposit) >= 1 ? 1 : 0,
          note,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) throw new Error(data.detail ?? `Failed (${res.status})`);
      setResult({ ok: true, msg: "Added to queue." });
    } catch (e) {
      setResult({ ok: false, msg: e instanceof Error ? e.message : "Failed" });
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 w-full rounded-lg bg-[var(--tasa-navy)] px-4 py-2.5 text-sm font-semibold uppercase tracking-wider text-white transition hover:bg-[var(--tasa-navy-soft)]"
      >
        ＋ Add to queue
      </button>
    );
  }

  return (
    <div className="mt-4 rounded-xl border-2 border-[var(--tasa-navy)]/20 bg-white p-3">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--tasa-navy)]">
          Add to queue
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-[var(--tasa-muted)] hover:text-[var(--tasa-navy)]"
        >
          ✕ Close
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <UintField label="Luxury frames" value={luxury} onChange={setLuxury} />
        <UintField label="Minimal frames" value={minimal} onChange={setMinimal} />
        <UintField label="All prints" value={allPrints} onChange={setAllPrints} />
        <UintField label="Free prints" value={freePrints} onChange={setFreePrints} />
        <UintField label="External print" value={externalPrint} onChange={setExternalPrint} />
        <UintField label="Additional time" value={additionalTime} onChange={setAdditionalTime} />
        <div className="col-span-2">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
            Deposit
          </label>
          <select
            value={deposit}
            onChange={(e) => setDeposit(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--tasa-cream-deep)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--tasa-navy)]"
          >
            <option value="0">0 — No deposit</option>
            <option value="1">1 — Deposited</option>
          </select>
        </div>
      </div>

      <label className="mt-3 block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
        Additional note
      </label>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={3}
        placeholder="Anything the booth staff should know…"
        className="mt-1 w-full resize-y rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2 text-sm outline-none focus:border-[var(--tasa-navy)]"
      />

      {result && (
        <p
          className={`mt-2 text-sm font-medium ${
            result.ok ? "text-emerald-700" : "text-[var(--tasa-red)]"
          }`}
        >
          {result.ok ? "✓ " : "✕ "}
          {result.msg}
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy || result?.ok}
          className="flex-1 rounded-lg bg-[var(--tasa-red)] px-4 py-2.5 text-sm font-semibold uppercase tracking-wider text-white transition enabled:hover:bg-[var(--tasa-red-soft)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Adding…" : result?.ok ? "Added ✓" : "Add to queue"}
        </button>
        {result?.ok && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setResult(null);
            }}
            className="rounded-lg border border-[var(--tasa-cream-deep)] px-4 py-2.5 text-sm font-medium text-[var(--tasa-navy)]"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
}

function UintField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
        {label}
      </label>
      <input
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const n = Math.max(0, Math.trunc(Number(e.target.value)));
          onChange(Number.isFinite(n) ? String(n) : "0");
        }}
        className="mt-1 w-full rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--tasa-navy)]"
      />
    </div>
  );
}

function buildDefaultEmail(name: string): { subject: string; body: string } {
  const who = name || "Customer";
  return {
    subject: `TASA-Snap-Studio - ${who}`,
    body: `Dear ${who},

     Congratulations! We are very excited to be part of celebrating this special moment with you.
Please find the google drive link attached below.

[GG drive link]

Best regards,
TASA Snap Studio Team`,
  };
}

function EmailComposer({ customer: c }: { customer: Customer }) {
  const defaultRecipients = useMemo(
    () => [...new Set([c.personal_email, c.email].map((e) => e.trim()).filter(Boolean))].join(", "),
    [c.personal_email, c.email],
  );
  const initial = useMemo(() => buildDefaultEmail(c.preferred_name), [c.preferred_name]);

  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(defaultRecipients);
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [detect, setDetect] = useState<{
    state: "idle" | "loading" | "found" | "none" | "error";
    folderName?: string;
    link?: string;
  }>({ state: "idle" });

  const detectFolder = useCallback(async () => {
    setDetect({ state: "loading" });
    try {
      const res = await fetch(`/api/drive/folder?name=${encodeURIComponent(c.preferred_name)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as {
        match: { folderName: string; link: string } | null;
      };
      if (data.match) {
        setDetect({ state: "found", folderName: data.match.folderName, link: data.match.link });
        const link = data.match.link;
        setBody((prev) =>
          prev.includes("[GG drive link]") ? prev.replace("[GG drive link]", link) : prev,
        );
      } else {
        setDetect({ state: "none" });
      }
    } catch {
      setDetect({ state: "error" });
    }
  }, [c.preferred_name]);

  useEffect(() => {
    if (open && detect.state === "idle") void detectFolder();
  }, [open, detect.state, detectFolder]);

  const send = async () => {
    setSending(true);
    setResult(null);
    try {
      const recipients = to
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: recipients, subject, body }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) throw new Error(data.detail ?? `Failed (${res.status})`);
      setResult({ ok: true, msg: "Email sent." });
    } catch (e) {
      setResult({ ok: false, msg: e instanceof Error ? e.message : "Send failed" });
    } finally {
      setSending(false);
    }
  };

  const linkMissing = body.includes("[GG drive link]");

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 w-full rounded-lg border-2 border-[var(--tasa-navy)] bg-white px-4 py-2.5 text-sm font-semibold uppercase tracking-wider text-[var(--tasa-navy)] transition hover:bg-[var(--tasa-navy)] hover:text-white"
      >
        ✉ Send photo link email
      </button>
    );
  }

  return (
    <div className="mt-4 rounded-xl border-2 border-[var(--tasa-navy)]/20 bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--tasa-navy)]">
          Compose email
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-[var(--tasa-muted)] hover:text-[var(--tasa-navy)]"
        >
          ✕ Close
        </button>
      </div>

      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
        To (comma-separated)
      </label>
      <input
        value={to}
        onChange={(e) => setTo(e.target.value)}
        className="mt-1 mb-2 w-full rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2 text-sm outline-none focus:border-[var(--tasa-navy)]"
      />

      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
        Subject
      </label>
      <input
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        className="mt-1 mb-2 w-full rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2 text-sm outline-none focus:border-[var(--tasa-navy)]"
      />

      <div className="mb-1 flex items-center justify-between gap-2">
        <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
          Message
        </label>
        <div className="flex items-center gap-2 text-[11px]">
          {detect.state === "loading" && (
            <span className="text-[var(--tasa-muted)]">🔍 Finding Drive folder…</span>
          )}
          {detect.state === "found" && (
            <span className="text-emerald-700">✓ Linked folder: {detect.folderName}</span>
          )}
          {detect.state === "none" && (
            <span className="text-[var(--tasa-red)]">No matching folder — paste link</span>
          )}
          {detect.state === "error" && (
            <span className="text-[var(--tasa-red)]">Drive lookup failed</span>
          )}
          {detect.state !== "loading" && (
            <button
              type="button"
              onClick={() => void detectFolder()}
              className="rounded border border-[var(--tasa-cream-deep)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-navy)] transition hover:border-[var(--tasa-navy)]"
            >
              ↻ Re-detect
            </button>
          )}
        </div>
      </div>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={11}
        className="mt-1 w-full resize-y rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2 font-mono text-xs leading-relaxed outline-none focus:border-[var(--tasa-navy)]"
      />

      {linkMissing && (
        <p className="mt-1 text-[11px] text-[var(--tasa-red)]">
          ⚠ The placeholder [GG drive link] is still in the message.
        </p>
      )}

      {result && (
        <p
          className={`mt-2 text-sm font-medium ${
            result.ok ? "text-emerald-700" : "text-[var(--tasa-red)]"
          }`}
        >
          {result.ok ? "✓ " : "✕ "}
          {result.msg}
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => void send()}
          disabled={sending || result?.ok}
          className="flex-1 rounded-lg bg-[var(--tasa-red)] px-4 py-2.5 text-sm font-semibold uppercase tracking-wider text-white transition enabled:hover:bg-[var(--tasa-red-soft)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? "Sending…" : result?.ok ? "Sent ✓" : "Send email"}
        </button>
        {result?.ok && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setResult(null);
            }}
            className="rounded-lg border border-[var(--tasa-cream-deep)] px-4 py-2.5 text-sm font-medium text-[var(--tasa-navy)]"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
}

function EarlyBirdBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tasa-gold)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--tasa-navy)] shadow-sm ring-1 ring-[var(--tasa-navy)]/10">
      <span aria-hidden>★</span> Early Bird
    </span>
  );
}

function TimeslotBadge({ day, slot }: { day: string; slot: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tasa-navy)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] text-white shadow-sm">
      <span aria-hidden>◷</span> {day} · {slot}
    </span>
  );
}

function DepositedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] text-white shadow-sm">
      <span aria-hidden>✓</span> Deposited
    </span>
  );
}

function isJunkNote(note: string | null): boolean {
  if (!note) return true;
  return ["na", "n/a", "no", "none", "nothing", "nil", "-"].includes(note.trim().toLowerCase());
}

function BookingPanel({ booking: b }: { booking: SlotBooking }) {
  return (
    <div className="overflow-hidden rounded-xl bg-[var(--tasa-navy)] text-white shadow-sm">
      <div className="flex items-center justify-between px-4 py-3">
        <div>
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.28em] text-[var(--tasa-gold)]">
            {b.day} time slot
            {b.deposited ? (
              <span className="rounded-full bg-emerald-500/90 px-1.5 py-0.5 text-[9px] tracking-[0.1em] text-white">
                ✓ Deposited
              </span>
            ) : (
              <span className="rounded-full bg-[var(--tasa-red)]/90 px-1.5 py-0.5 text-[9px] tracking-[0.1em] text-white">
                No deposit
              </span>
            )}
          </p>
          <p className="mt-0.5 text-2xl font-bold tabular-nums">{b.timeslot}</p>
        </div>
        <span className="text-3xl text-[var(--tasa-gold)]/80" aria-hidden>◷</span>
      </div>
      {!isJunkNote(b.notes) && (
        <div className="border-t border-white/15 bg-white/5 px-4 py-2 text-sm text-white/90">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--tasa-gold)]">
            Note ·
          </span>{" "}
          {b.notes}
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  copyable,
  copyKey,
  onCopy,
  copiedKey,
}: {
  label: string;
  value: string;
  copyable?: boolean;
  copyKey?: string;
  onCopy?: (text: string, key: string) => void;
  copiedKey?: string | null;
}) {
  if (!value) return null;
  const isCopied = copyable && copyKey && copiedKey === copyKey;
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--tasa-muted)]">
        {label}
      </dt>
      <dd className="mt-0.5 flex items-center gap-2 text-[var(--tasa-ink)]">
        <span className="truncate">{value}</span>
        {copyable && onCopy && copyKey && (
          <button
            type="button"
            onClick={() => onCopy(value, copyKey)}
            className="rounded border border-[var(--tasa-navy)]/20 bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-navy)] transition hover:border-[var(--tasa-navy)] hover:bg-[var(--tasa-navy)] hover:text-white"
          >
            {isCopied ? "Copied" : "Copy"}
          </button>
        )}
      </dd>
    </div>
  );
}

function OrderSummary({
  minimal,
  luxury,
  extra,
}: {
  minimal: number;
  luxury: number;
  extra: number;
}) {
  const rows: Array<{ label: string; qty: number }> = [
    { label: "Minimal frames", qty: minimal },
    { label: "Luxury frames", qty: luxury },
    { label: "Extra prints", qty: extra },
  ];
  const visible = rows.filter((r) => r.qty > 0);
  if (visible.length === 0) {
    return (
      <div className="mt-4 rounded-xl border-2 border-dashed border-[var(--tasa-cream-deep)] bg-white px-4 py-3 text-center text-sm text-[var(--tasa-muted)]">
        No add-on items ordered.
      </div>
    );
  }
  return (
    <div className="mt-4 overflow-hidden rounded-xl border-2 border-[var(--tasa-navy)]/15 bg-white">
      <div className="bg-[var(--tasa-navy)] px-4 py-1.5">
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[var(--tasa-gold)]">
          Order
        </p>
      </div>
      <ul className="divide-y divide-[var(--tasa-cream-deep)] px-4">
        {visible.map((r) => (
          <li key={r.label} className="flex items-center justify-between py-2.5">
            <span className="text-sm font-medium text-[var(--tasa-ink)]">{r.label}</span>
            <span className="flex items-baseline gap-0.5 font-bold tabular-nums text-[var(--tasa-red)]">
              <span className="text-sm text-[var(--tasa-muted)]">×</span>
              <span className="text-2xl">{r.qty}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function formatRegistered(iso: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Bangkok",
    }).format(d);
  } catch {
    return iso;
  }
}
