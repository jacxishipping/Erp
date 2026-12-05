import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { addInventoryTransferServer, ensureStoreHydrated, erpStore } from "@/lib/server-store";
import { flushPgPush } from "@/lib/pg-mirror";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const perms = ROLE_PERMISSIONS[actor.role];
    if (!perms.canManageInventory && !perms.canViewFinancials && !perms.canCreateExtractionLog) {
      assertPermission(actor.role, "canManageInventory");
    }
    await ensureStoreHydrated();
    return NextResponse.json({ inventoryTransfers: erpStore.inventoryTransfers });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const transfer = addInventoryTransferServer(body.transfer, actor);
    await flushPgPush();
    return NextResponse.json({ transfer }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Transfer failed");
  }
}
