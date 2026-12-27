import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { getCurrentUser, type SessionUser } from "@/lib/auth";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function jsonError(status: number, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  if (!origin) return;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, "Invalid origin.");
  }
  // Browsers set Sec-Fetch-Site and scripts cannot forge it. A same-origin fetch is safe even
  // when a reverse proxy rewrites the Host header. Cross-site requests still hit the host check.
  if (req.headers.get("sec-fetch-site") === "same-origin") return;
  const candidates: string[] = [];
  const host = req.headers.get("host");
  if (host) candidates.push(host);
  for (const key of ["x-forwarded-host", "x-original-host"]) {
    const value = req.headers.get(key)?.split(",")[0]?.trim();
    if (value) candidates.push(value);
  }
  try {
    candidates.push(new URL(req.url).host);
  } catch {
    // Ignore an unparseable request URL; the header checks still apply.
  }
  if (!candidates.includes(originHost)) throw new ApiError(403, "Cross-site request blocked.");
}

export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) throw new ApiError(415, "Expected application/json.");
  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > 1_000_000) throw new ApiError(413, "Request body is too large.");
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "Request body is not valid JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(422, parsed.error.issues[0]?.message ?? "Invalid request.");
  }
  return parsed.data;
}

export async function requireApiUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Sign in to continue.");
  return user;
}

export function handleApiError(error: unknown) {
  if (error instanceof ApiError) return jsonError(error.status, error.message);
  console.error("Unhandled API error", error);
  return jsonError(500, "Something went wrong. No changes were saved.");
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function signingSecret(): string {
  const secret = process.env.AUTH_SECRET ?? process.env.EVIDENCE_SIGNING_KEY;
  if (!secret || secret.length < 32) {
    throw new ApiError(500, "Signing key is not configured. Set AUTH_SECRET to at least 32 random characters.");
  }
  return secret;
}
