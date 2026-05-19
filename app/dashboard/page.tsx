"use client";

import { useCallback, useMemo, useState } from "react";
import type { Customer, ErrorResponse, SearchResponse } from "@/lib/models";

type Status = "idle" | "loading" | "ok" | "error";

export default function DashboardPage() {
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
        <div className="mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--tasa-red)]">
            Staff Console
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[var(--tasa-navy)] sm:text-3xl">
            Customer Lookup
          </h1>
          <p className="mt-1 text-sm text-[var(--tasa-muted)]">
            Find a pre-registered customer by name or email.
          </p>
        </div>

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

        <footer className="mt-12 text-center text-[11px] uppercase tracking-[0.2em] text-[var(--tasa-muted)]/70">
          Thai-AIT Student Association · Room B101, AITCC
        </footer>
      </main>
    </div>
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
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/80">
          Staff
        </span>
      </div>
    </header>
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
          </div>
          <p className="mt-0.5 truncate text-sm text-[var(--tasa-muted)]">
            {[c.program, c.preferred_date].filter(Boolean).join(" • ")}
          </p>
        </div>
        <span className="mt-1 text-xs text-[var(--tasa-navy)]/40">{expanded ? "▾" : "▸"}</span>
      </button>

      {expanded && (
        <div className="border-t border-[var(--tasa-cream-deep)] bg-[var(--tasa-cream)]/40 px-4 py-4">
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
        </div>
      )}
    </li>
  );
}

function EarlyBirdBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tasa-gold)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--tasa-navy)] shadow-sm ring-1 ring-[var(--tasa-navy)]/10">
      <span aria-hidden>★</span> Early Bird
    </span>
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
