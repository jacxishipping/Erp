import { NextResponse } from "next/server";
import { jsonError, requireActor } from "@/lib/api-auth";
import { ensureStoreHydrated, erpStore, logFleetMaintenanceServer } from "@/lib/server-store";
import { flushPgPush } from "@/lib/pg-mirror";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    if (actor.role === "WEIGHBRIDGE_CLERK") {
      return NextResponse.json({ fleetAssets: [] });
    }
    await ensureStoreHydrated();
    return NextResponse.json({ fleetAssets: erpStore.fleetAssets });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const asset = logFleetMaintenanceServer(
      body.assetId,
      body.action || "UPDATE",
      Number(body.downtimeDeltaHrs || 0),
      body.note || "",
      actor,
      {
        status: typeof body.status === "string" ? body.status : undefined,
        addedHours: Number(body.addedHours || 0),
      }
    );
    await flushPgPush();
    return NextResponse.json({ asset });
  } catch (err) {
    return jsonError(err, "Fleet update failed");
  }
}
