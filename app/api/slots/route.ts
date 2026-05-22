import { NextResponse } from "next/server";
import { getSchedules } from "@/lib/sheets";
import type { ErrorResponse, ScheduleResponse } from "@/lib/models";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const fresh = url.searchParams.get("fresh") === "1";

  try {
    const schedules = await getSchedules(fresh);
    return NextResponse.json<ScheduleResponse>({ schedules });
  } catch (err) {
    console.error("[/api/slots] sheets error:", err);
    return NextResponse.json<ErrorResponse>(
      { detail: "Could not reach Google Sheets" },
      { status: 503 },
    );
  }
}
