import type { WeighbridgeTicket } from "@/types/erp";

export type WaybillVerificationStatus =
  | "NOT_FOUND"
  | "TAMPERED"
  | "VERIFIED"
  | "PENDING"
  | "LOOKUP"
  | "VOID_PENDING"
  | "VOIDED";

export function assessWaybillVerification(
  input: string,
  tickets: WeighbridgeTicket[]
): { status: WaybillVerificationStatus; ticket: WeighbridgeTicket | null; sealVerified: boolean } {
  const raw = input.trim();
  let parsedTicketNo = raw;
  let scannedHash: string | null = null;
  let scannedNetKg: number | null = null;
  let scannedPlate: string | null = null;

  if (raw.startsWith("{")) {
    try {
      const object = JSON.parse(raw) as { tkt?: string; plate?: string; hash?: string; netKg?: number };
      if (object.tkt) parsedTicketNo = String(object.tkt).trim();
      if (object.hash) scannedHash = String(object.hash).trim();
      if (object.plate) scannedPlate = String(object.plate).trim();
      if (typeof object.netKg === "number") scannedNetKg = object.netKg;
    } catch {
      parsedTicketNo = raw;
    }
  }

  const ticket = raw
    ? tickets.find(
        (candidate) =>
          candidate.ticketNumber.toLowerCase() === parsedTicketNo.toLowerCase() ||
          candidate.qrPayloadHash.toLowerCase() === raw.toLowerCase()
      ) || null
    : null;
  if (!ticket) return { status: "NOT_FOUND", ticket: null, sealVerified: false };

  const tampered =
    (scannedHash !== null && scannedHash.toLowerCase() !== ticket.qrPayloadHash.toLowerCase()) ||
    (scannedNetKg !== null && Math.round(scannedNetKg) !== Math.round(ticket.netWeightKg)) ||
    (scannedPlate !== null && scannedPlate.toLowerCase() !== ticket.truckPlate.toLowerCase());
  if (tampered) return { status: "TAMPERED", ticket, sealVerified: false };

  const sealVerified =
    scannedHash !== null &&
    scannedNetKg !== null &&
    scannedPlate !== null &&
    /^[0-9a-f]{64}$/i.test(scannedHash);
  if (ticket.status === "VOIDED") return { status: "VOIDED", ticket, sealVerified };
  if (ticket.status === "VOID_PENDING") return { status: "VOID_PENDING", ticket, sealVerified };
  if (sealVerified) return { status: "VERIFIED", ticket, sealVerified };
  if (scannedHash?.startsWith("OFFLINE-")) return { status: "PENDING", ticket, sealVerified: false };
  return { status: "LOOKUP", ticket, sealVerified: false };
}
