import { NextResponse } from "next/server";
import { searchCustomers } from "@/lib/sheets";
import type { ErrorResponse, SearchResponse } from "@/lib/models";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const fresh = url.searchParams.get("fresh") === "1";

  if (q.trim().length < 2) {
    return NextResponse.json<ErrorResponse>(
      { detail: "Query must be at least 2 characters" },
      { status: 400 },
    );
  }

  try {
    const { matches, truncated } = await searchCustomers(q, fresh);
    return NextResponse.json<SearchResponse>({ matches, truncated });
  } catch (err) {
    console.error("[/api/customers/search] sheets error:", err);
    return NextResponse.json<ErrorResponse>(
      { detail: "Could not reach Google Sheets" },
      { status: 503 },
    );
  }
}
