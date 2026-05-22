"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const from = params.get("from") || "/dashboard";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) throw new Error(data.detail ?? "Login failed");
      router.replace(from.startsWith("/") ? from : "/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="flex items-baseline justify-center gap-2 leading-none">
            <span className="text-2xl font-extrabold tracking-tight text-[var(--tasa-navy)]">
              TASA
            </span>
            <span
              className="text-4xl text-[var(--tasa-red)]"
              style={{ fontFamily: "var(--font-script)" }}
            >
              Snap
            </span>
          </div>
          <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.25em] text-[var(--tasa-muted)]">
            Staff Lookup · Sign in
          </p>
        </div>

        <form
          onSubmit={submit}
          className="rounded-2xl border-2 border-[var(--tasa-cream-deep)] bg-white p-5 shadow-sm"
        >
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
            Username
          </label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
            autoComplete="username"
            className="mt-1 mb-3 w-full rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2.5 text-sm outline-none focus:border-[var(--tasa-navy)]"
          />

          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--tasa-muted)]">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="mt-1 w-full rounded-lg border border-[var(--tasa-cream-deep)] px-3 py-2.5 text-sm outline-none focus:border-[var(--tasa-navy)]"
          />

          {error && <p className="mt-3 text-sm font-medium text-[var(--tasa-red)]">{error}</p>}

          <button
            type="submit"
            disabled={busy || !username || !password}
            className="mt-4 w-full rounded-lg bg-[var(--tasa-red)] px-4 py-2.5 text-sm font-semibold uppercase tracking-wider text-white transition enabled:hover:bg-[var(--tasa-red-soft)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
