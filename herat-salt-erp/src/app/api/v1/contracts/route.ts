import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import {
  addContractServer,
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
      contracts: erpStore.contracts,
      invoices: erpStore.invoices,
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
    const contract = addContractServer(body.contract, actor);
    await flushPgPush();
    return NextResponse.json({ contract }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Contract creation failed");
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const message = await runOperation(actor, {
      action: "invoice-payment",
      invoiceId: body.invoiceId,
      operationId: body.operationId,
      paymentAfn: Number(body.paymentAfn),
      method: body.method,
      reference: body.reference || body.hawalaCode || body.bankRef,
    });
    await flushPgPush();
    const invoice = erpStore.invoices.find((item) => item.id === body.invoiceId || item.invoiceNumber === body.invoiceId);
    return NextResponse.json({ invoice, message });
  } catch (err) {
    return jsonError(err, "Invoice payment failed");
  }
}
