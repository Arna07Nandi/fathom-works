import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { randomToken, sha256Hex, verifyPassword } from "@/lib/crypto";

export const SESSION_COOKIE = "fathom_session";
const SESSION_DAYS = 7;
const MAX_FAILURES = 5;
const LOCK_MINUTES = 10;

export type SessionUser = {
  id: number;
  workspaceId: number;
  workspaceName: string;
  email: string;
  name: string;
  role: string;
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.workspace_id AS workspaceId, w.name AS workspaceName, u.email, u.name, u.role, s.expires_at AS expiresAt
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN workspaces w ON w.id = u.workspace_id
       WHERE s.token_hash = ?`
    )
    .get(sha256Hex(token)) as (SessionUser & { expiresAt: string }) | undefined;
  if (!row) return null;
  if (new Date(row.expiresAt).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256Hex(token));
    return null;
  }
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    workspaceName: row.workspaceName,
    email: row.email,
    name: row.name,
    role: row.role
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function loginWithPassword(
  emailInput: string,
  password: string
): Promise<{ ok: true; token: string; expiresAt: Date } | { ok: false; error: string; retryAfter?: number }> {
  const db = getDb();
  const email = emailInput.trim().toLowerCase();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${ip}:${sha256Hex(email).slice(0, 16)}`;
  const now = Date.now();
  const attempt = db.prepare("SELECT count, first_at AS firstAt, locked_until AS lockedUntil FROM login_attempts WHERE key = ?").get(key) as
    | { count: number; firstAt: number; lockedUntil: number | null }
    | undefined;
  if (attempt?.lockedUntil && attempt.lockedUntil > now) {
    return { ok: false, error: "Too many attempts. Try again shortly.", retryAfter: Math.ceil((attempt.lockedUntil - now) / 1000) };
  }

  const user = db.prepare("SELECT id, password_hash AS passwordHash FROM users WHERE email = ?").get(email) as
    | { id: number; passwordHash: string }
    | undefined;
  const valid = user ? verifyPassword(password, user.passwordHash) : false;

  if (!valid) {
    const inWindow = attempt && now - attempt.firstAt < LOCK_MINUTES * 60_000;
    const count = inWindow ? attempt.count + 1 : 1;
    const firstAt = inWindow ? attempt.firstAt : now;
    const lockedUntil = count >= MAX_FAILURES ? now + LOCK_MINUTES * 60_000 : null;
    db.prepare(
      `INSERT INTO login_attempts (key, count, first_at, locked_until) VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET count = excluded.count, first_at = excluded.first_at, locked_until = excluded.locked_until`
    ).run(key, count, firstAt, lockedUntil);
    return { ok: false, error: "Email or password is not correct." };
  }

  db.prepare("DELETE FROM login_attempts WHERE key = ?").run(key);
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60_000);
  db.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)").run(
    randomToken(16),
    user!.id,
    sha256Hex(token),
    expiresAt.toISOString()
  );
  return { ok: true, token, expiresAt };
}

export async function logoutCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256Hex(token));
  cookieStore.delete(SESSION_COOKIE);
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.ALLOW_INSECURE_COOKIES !== "1",
    path: "/",
    expires: expiresAt
  };
}

export function demoCredentials(): { email: string; password: string } | null {
  if (process.env.DEMO_MODE !== "1") return null;
  const email = process.env.DEMO_EMAIL;
  const password = process.env.DEMO_PASSWORD;
  if (!email || !password) return null;
  return { email, password };
}
