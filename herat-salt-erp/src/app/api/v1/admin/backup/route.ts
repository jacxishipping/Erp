import { NextResponse } from "next/server";
import { jsonError, requireActor } from "@/lib/api-auth";
import { restoreErpBackup } from "@/lib/backup-restore";
import { ensureStoreHydrated } from "@/lib/server-store";

export async function POST(request: Request) {
  try {
    const actor = await requireActor(request);
    if (actor.role !== "MINE_OWNER") {
      return NextResponse.json(
        { error: "RBAC: Only the Mine Owner (Admin) can restore backups." },
        { status: 403 }
      );
    }
    await ensureStoreHydrated();
    const body = (await request.json()) as unknown;
    const result = await restoreErpBackup(actor, body);
    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    return jsonError(err, "Backup restore failed");
  }
}
