import { jsonError, requireActor } from "@/lib/api-auth";
import { NextResponse } from "next/server";
import { ensureStoreHydrated, voidWeighbridgeTicketServer } from "@/lib/server-store";
import { flushPgPush } from "@/lib/pg-mirror";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireActor(request);
    await ensureStoreHydrated();
    const { id } = await context.params;
    const body = await request.json();
    const action = body.action === "APPROVE" ? "APPROVE" : "REQUEST";
    const ticket = await voidWeighbridgeTicketServer(id, action, body.reason || "", actor);
    await flushPgPush();
    return NextResponse.json({ ticket });
  } catch (err) {
    return jsonError(err, "Void action failed");
  }
}
