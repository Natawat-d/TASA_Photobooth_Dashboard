import { NextResponse } from "next/server";
import { addToQueue, listQueue } from "@/lib/queue";
import { exportQueueRow } from "@/lib/sheets";
import type { ErrorResponse, QueueResponse } from "@/lib/models";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function toUint(v: unknown): number {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export async function GET() {
  try {
    const items = await listQueue();
    return NextResponse.json<QueueResponse>({ items });
  } catch (err) {
    console.error("[/api/queue GET]", err);
    return NextResponse.json<ErrorResponse>({ detail: "Could not load the queue" }, { status: 503 });
  }
}

export async function POST(req: Request) {
  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json<ErrorResponse>({ detail: "Invalid request" }, { status: 400 });
  }

  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  if (!name) {
    return NextResponse.json<ErrorResponse>({ detail: "Customer name is required" }, { status: 400 });
  }

  try {
    const item = await addToQueue({
      name,
      email: typeof payload.email === "string" ? payload.email.trim() : "",
      luxury_frames: toUint(payload.luxury_frames),
      minimal_frames: toUint(payload.minimal_frames),
      all_prints: toUint(payload.all_prints),
      free_prints: toUint(payload.free_prints),
      external_print: toUint(payload.external_print),
      additional_time: toUint(payload.additional_time),
      deposit: toUint(payload.deposit) >= 1 ? 1 : 0,
      note: typeof payload.note === "string" ? payload.note : "",
    });

    // Mirror to the export sheet. Non-fatal: the queue (Redis) is the source of truth.
    try {
      await exportQueueRow(item);
    } catch (e) {
      console.error("[/api/queue POST] sheet export failed (non-fatal):", e);
    }

    return NextResponse.json({ ok: true, item });
  } catch (err) {
    console.error("[/api/queue POST]", err);
    return NextResponse.json<ErrorResponse>({ detail: "Could not add to the queue" }, { status: 503 });
  }
}
