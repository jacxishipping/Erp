import { NextResponse } from "next/server";
import { StoreActor } from "@/lib/actor";
import { verifyJwt } from "@/lib/auth";
import { getPgPool } from "@/lib/db";
import { ROLE_PERMISSIONS, RolePermissions } from "@/lib/rbac";
import { UserRole } from "@/types/erp";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The signed token selects the identity; PostgreSQL remains authoritative for access. */
export async function requireActor(request: Request): Promise<StoreActor> {
  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    throw new HttpError(401, "UNAUTHORIZED: Valid Bearer JWT required.");
  }
  let payload;
  try {
    payload = verifyJwt(authHeader.slice(7).trim());
  } catch {
    throw new HttpError(401, "UNAUTHORIZED: Valid Bearer JWT required.");
  }
  const pool = getPgPool();
  if (!pool) throw new HttpError(503, "Authentication service unavailable.");
  let result;
  try {
    result = await pool.query(
      `SELECT id::text, email, full_name, role
       FROM users
       WHERE id = $1::uuid AND lower(email) = lower($2) AND is_active = TRUE
       LIMIT 1`,
      [payload.sub, payload.email]
    );
  } catch {
    throw new HttpError(503, "Authentication service unavailable.");
  }
  const user = result.rows[0];
  if (!user || !ROLE_PERMISSIONS[user.role as UserRole]) {
    throw new HttpError(401, "UNAUTHORIZED: Valid Bearer JWT required.");
  }
  return {
    id: String(user.id),
    email: String(user.email),
    name: String(user.full_name),
    role: user.role as UserRole,
  };
}

export function assertPermission(role: UserRole, key: keyof RolePermissions) {
  if (!ROLE_PERMISSIONS[role][key]) {
    throw new HttpError(403, "RBAC: This role cannot perform that action.");
  }
}

export function jsonError(err: unknown, fallback = "Request failed") {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : fallback;
  const status = message.startsWith("UNAUTHORIZED")
    ? 401
    : message.startsWith("RBAC") || message.startsWith("SECURITY")
      ? 403
      : 400;
  return NextResponse.json({ error: message }, { status });
}
