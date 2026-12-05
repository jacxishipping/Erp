import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { addProcessingBatchServer, ensureStoreHydrated, erpStore } from "@/lib/server-store";
import { flushPgPush } from "@/lib/pg-mirror";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const perms = ROLE_PERMISSIONS[actor.role];
    if (!perms.canManageInventory && !perms.canViewFinancials && !perms.canCreateExtractionLog) {
      assertPermission(actor.role, "canManageInventory");
    }
    await ensureStoreHydrated();
    return NextResponse.json({
      warehouses: erpStore.warehouses,
      warehouseStock: erpStore.warehouseStock,
      processingBatches: erpStore.processingBatches,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const batch = addProcessingBatchServer(body.batch, actor);
    await flushPgPush();
    return NextResponse.json({ batch }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Processing batch failed");
  }
}
