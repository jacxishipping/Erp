import { NextResponse } from "next/server";
import { signJwt } from "@/lib/auth";
import {
  claimFirstRunMineOwnerPg,
  FirstRunSetupRoleError,
  isPostgresConfigured,
  needsFirstRunOwnerSetupPg,
} from "@/lib/db";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  if (!isPostgresConfigured()) {
    return NextResponse.json({
      postgresConfigured: false,
      needsSetup: false,
    });
  }
  try {
    const needsSetup = await needsFirstRunOwnerSetupPg();
    return NextResponse.json({
      postgresConfigured: true,
      needsSetup,
    });
  } catch {
    return NextResponse.json({
      postgresConfigured: true,
      needsSetup: false,
    });
  }
}

export async function POST(request: Request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured" },
      { status: 503 }
    );
  }

  let body: { email?: unknown; password?: unknown; fullName?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const fullName =
    typeof body.fullName === "string" ? body.fullName.trim().slice(0, 120) : undefined;

  if (!email || email.length > 160 || !EMAIL_RE.test(email)) {
    return NextResponse.json(
      { error: "Please enter a valid administrator email address." },
      { status: 400 }
    );
  }
  if (password.length < 12 || password.length > 128) {
    return NextResponse.json(
      { error: "Password must be between 12 and 128 characters." },
      { status: 400 }
    );
  }

  try {
    const user = await claimFirstRunMineOwnerPg({ email, password, fullName });
    if (!user) {
      return NextResponse.json(
        { error: "Initial administrator setup is already complete. Please sign in." },
        { status: 409 }
      );
    }

    const token = signJwt({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    return NextResponse.json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        role: user.role,
        preferredLang: user.preferredLang,
      },
      permissions: ROLE_PERMISSIONS[user.role],
    });
  } catch (err) {
    if (err instanceof FirstRunSetupRoleError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Unable to complete initial setup right now." },
      { status: 503 }
    );
  }
}
