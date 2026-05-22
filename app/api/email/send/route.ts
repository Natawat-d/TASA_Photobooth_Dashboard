import { NextResponse } from "next/server";
import { sendEmail } from "@/lib/email";
import type { ErrorResponse } from "@/lib/models";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  let payload: { to?: unknown; subject?: unknown; body?: unknown };
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json<ErrorResponse>({ detail: "Invalid JSON body" }, { status: 400 });
  }

  const toRaw = Array.isArray(payload.to) ? payload.to : [];
  const to = [...new Set(toRaw.map((e) => String(e).trim()).filter(Boolean))];
  const subject = typeof payload.subject === "string" ? payload.subject.trim() : "";
  const body = typeof payload.body === "string" ? payload.body : "";

  if (to.length === 0 || !to.every((e) => EMAIL_RE.test(e))) {
    return NextResponse.json<ErrorResponse>(
      { detail: "At least one valid recipient email is required" },
      { status: 400 },
    );
  }
  if (!subject) {
    return NextResponse.json<ErrorResponse>({ detail: "Subject is required" }, { status: 400 });
  }
  if (!body.trim()) {
    return NextResponse.json<ErrorResponse>({ detail: "Message body is required" }, { status: 400 });
  }

  try {
    await sendEmail({ to, subject, body });
    return NextResponse.json({ ok: true, to });
  } catch (err) {
    console.error("[/api/email/send] failed:", err);
    return NextResponse.json<ErrorResponse>(
      { detail: "Could not send email — check the mail credentials." },
      { status: 502 },
    );
  }
}
