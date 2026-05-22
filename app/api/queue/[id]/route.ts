import { NextResponse } from "next/server";
import { removeFromQueue, updateQueueItem, type QueuePatch } from "@/lib/queue";
import type { ErrorResponse } from "@/lib/models";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function toUint(v: unknown): number {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!id) {
    return NextResponse.json<ErrorResponse>({ detail: "Missing id" }, { status: 400 });
  }
  try {
    await removeFromQueue(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[/api/queue/:id DELETE]", err);
    return NextResponse.json<ErrorResponse>({ detail: "Could not update the queue" }, { status: 503 });
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!id) {
    return NextResponse.json<ErrorResponse>({ detail: "Missing id" }, { status: 400 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json<ErrorResponse>({ detail: "Invalid request" }, { status: 400 });
  }

  const patch: QueuePatch = {};
  if (typeof payload.name === "string") patch.name = payload.name.trim();
  if (typeof payload.email === "string") patch.email = payload.email.trim();
  if (typeof payload.note === "string") patch.note = payload.note;
  if ("luxury_frames" in payload) patch.luxury_frames = toUint(payload.luxury_frames);
  if ("minimal_frames" in payload) patch.minimal_frames = toUint(payload.minimal_frames);
  if ("all_prints" in payload) patch.all_prints = toUint(payload.all_prints);
  if ("free_prints" in payload) patch.free_prints = toUint(payload.free_prints);
  if ("external_print" in payload) patch.external_print = toUint(payload.external_print);
  if ("additional_time" in payload) patch.additional_time = toUint(payload.additional_time);
  if ("deposit" in payload) patch.deposit = toUint(payload.deposit) >= 1 ? 1 : 0;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json<ErrorResponse>({ detail: "No fields to update" }, { status: 400 });
  }

  try {
    const updated = await updateQueueItem(id, patch);
    if (!updated) {
      return NextResponse.json<ErrorResponse>({ detail: "Item not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    console.error("[/api/queue/:id PATCH]", err);
    return NextResponse.json<ErrorResponse>({ detail: "Could not update the queue" }, { status: 503 });
  }
}
