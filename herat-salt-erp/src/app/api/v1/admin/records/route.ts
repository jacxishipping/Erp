import { NextResponse } from "next/server";
import { jsonError, requireActor } from "@/lib/api-auth";
import { deleteAdminRecord, updateAdminRecord } from "@/lib/admin-records";
import { ensureStoreHydrated } from "@/lib/server-store";

export async function POST(request: Request) {
  try {
    const actor = await requireActor(request);
    if (actor.role !== "MINE_OWNER") {
      return NextResponse.json(
        { error: "RBAC: Only the Mine Owner (Admin) can edit or delete records." },
        { status: 403 }
      );
    }
    await ensureStoreHydrated();
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const entity = String(body.entity || "");
    const key = String(body.key || "");

    if (action === "update") {
      const data = body.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : {};
      const result = await updateAdminRecord(actor, entity, key, data);
      return NextResponse.json(result);
    }
    if (action === "delete") {
      const result = await deleteAdminRecord(actor, entity, key);
      return NextResponse.json(result);
    }
    return NextResponse.json({ error: "Unsupported admin action. Use 'update' or 'delete'." }, { status: 400 });
  } catch (err) {
    return jsonError(err, "Admin record operation failed");
  }
}
