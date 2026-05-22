import { NextResponse } from "next/server";
import { findCustomerFolder } from "@/lib/drive";
import type { ErrorResponse } from "@/lib/models";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const name = url.searchParams.get("name") ?? "";
  const fresh = url.searchParams.get("fresh") === "1";

  if (name.trim().length < 2) {
    return NextResponse.json({ match: null });
  }

  try {
    const match = await findCustomerFolder(name, fresh);
    return NextResponse.json({ match });
  } catch (err) {
    console.error("[/api/drive/folder]", err);
    return NextResponse.json<ErrorResponse>(
      { detail: "Could not reach Google Drive" },
      { status: 503 },
    );
  }
}
