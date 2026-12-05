import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import { reconcileFinance } from "@/lib/financial-reconciliation";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    assertPermission(actor.role, "canManageFinance");
    return NextResponse.json(await reconcileFinance());
  } catch (error) {
    return jsonError(error, "Financial reconciliation failed");
  }
}
