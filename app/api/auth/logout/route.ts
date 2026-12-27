import { NextResponse } from "next/server";
import { logoutCurrentSession } from "@/lib/auth";
import { assertSameOrigin, handleApiError } from "@/lib/http";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await logoutCurrentSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
