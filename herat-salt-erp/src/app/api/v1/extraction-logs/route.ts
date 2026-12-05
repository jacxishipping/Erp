import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import { addExtractionLogServer, ensureStoreHydrated, erpStore } from "@/lib/server-store";
import { flushPgPush } from "@/lib/pg-mirror";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    if (actor.role === "WEIGHBRIDGE_CLERK") {
      assertPermission(actor.role, "canCreateExtractionLog");
    }
    await ensureStoreHydrated();
    return NextResponse.json({
      extractionLogs: actor.role === "WEIGHBRIDGE_CLERK" ? [] : erpStore.extractionLogs,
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
    const log = await addExtractionLogServer(body.log, actor);
    await flushPgPush();
    return NextResponse.json({ log }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Invalid extraction log");
  }
}
