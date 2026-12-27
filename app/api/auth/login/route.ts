import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginWithPassword, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth";
import { audit, getDb } from "@/lib/db";
import { assertSameOrigin, handleApiError, jsonError, readJson } from "@/lib/http";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200)
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const { email, password } = await readJson(req, loginSchema);
    const result = await loginWithPassword(email, password);
    if (!result.ok) {
      return jsonError(result.retryAfter ? 429 : 401, result.error, result.retryAfter ? { retryAfter: result.retryAfter } : undefined);
    }
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE, result.token, sessionCookieOptions(result.expiresAt));

    const db = getDb();
    const user = db.prepare("SELECT id, workspace_id AS workspaceId FROM users WHERE email = ?").get(email.trim().toLowerCase()) as
      | { id: number; workspaceId: number }
      | undefined;
    if (user) audit(db, user.workspaceId, user.id, "auth.login", "user", String(user.id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
