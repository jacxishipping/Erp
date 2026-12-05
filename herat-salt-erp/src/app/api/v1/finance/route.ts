import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import {
  ensureStoreHydrated,
  erpStore,
} from "@/lib/server-store";
import { flushPgPush } from "@/lib/pg-mirror";
import { runOperation } from "@/lib/operations-store";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    assertPermission(actor.role, "canViewFinancials");
    await ensureStoreHydrated();
    return NextResponse.json({
      customers: erpStore.customers,
      financialLedger: erpStore.financialLedger,
      mompRoyalties: erpStore.mompRoyalties,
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
    const message = await runOperation(actor, { action: "financial-entry", operationId: body.entry?.clientSyncId, entry: body.entry });
    await flushPgPush();
    return NextResponse.json({ ok: true, message }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Finance entry failed");
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const message = await runOperation(actor, { action: "royalty-status", operationId: body.operationId, royaltyId: body.royaltyId, status: body.status });
    await flushPgPush();
    return NextResponse.json({ ok: true, message });
  } catch (err) {
    return jsonError(err, "Royalty update failed");
  }
}
