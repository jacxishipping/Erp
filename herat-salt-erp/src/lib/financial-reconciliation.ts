import { getPgPool } from "@/lib/db";

export async function reconcileFinance(): Promise<{
  ok: boolean;
  journal: { debits: number; credits: number; unbalancedEntries: number };
  invoices: { statusMismatches: number; duplicateTicketBilling: number };
  payments: { unlinkedReceivables: number };
  customers: { mismatchedBalances: number };
  ledger: { fxMismatches: number };
}> {
  const pool = getPgPool();
  if (!pool) throw new Error("PostgreSQL is not configured.");

  const [journal, invoices, duplicateTickets, payments, customers, fx] = await Promise.all([
    pool.query(
      `SELECT COALESCE(SUM(debit_afn),0)::float8 AS debits, COALESCE(SUM(credit_afn),0)::float8 AS credits
       FROM journal_lines`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count FROM invoices
       WHERE (status='PAID' AND paid_afn<>subtotal_amount)
          OR (status='PARTIAL' AND (paid_afn<=0 OR paid_afn>=subtotal_amount))
          OR (status='ISSUED' AND paid_afn<>0)
          OR (status='CREDITED' AND (paid_afn<0 OR paid_afn>subtotal_amount))
          OR paid_afn<0 OR paid_afn>subtotal_amount`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count FROM (
         SELECT ticket_id FROM invoices WHERE ticket_id IS NOT NULL
         GROUP BY ticket_id HAVING COUNT(*) > 1
       ) duplicates`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count FROM financial_ledger fl
       WHERE fl.entry_type='RECEIVABLE_PAYMENT'
         AND fl.invoice_id IS NULL
         AND NOT EXISTS (SELECT 1 FROM invoice_payments ip WHERE ip.financial_ledger_id=fl.id)`
    ),
    pool.query(
      `SELECT COUNT(*) FILTER (WHERE ABS(c.outstanding_afn - COALESCE(expected.remaining,0)) > 0.01)::int AS count
       FROM customers c
       LEFT JOIN LATERAL (
         SELECT SUM(GREATEST(i.subtotal_amount-i.paid_afn,0)) - COALESCE((
           SELECT SUM(fl.amount_afn_equiv)
           FROM financial_ledger fl
           JOIN invoices credited ON credited.id=fl.invoice_id
           WHERE fl.entry_type='CREDIT_NOTE'
             AND credited.customer_id=c.id
             AND credited.paid_afn < credited.subtotal_amount
         ),0) AS remaining
         FROM invoices i WHERE i.customer_id=c.id
       ) expected ON TRUE`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count FROM financial_ledger
       WHERE (currency='AFN' AND ABS(amount-amount_afn_equiv)>0.01)
          OR (currency='USD' AND ABS(amount*locked_usd_to_afn-amount_afn_equiv)>0.02)`
    ),
  ]);

  const unbalanced = await pool.query(
    `SELECT COUNT(*)::int AS count FROM (
       SELECT e.id
       FROM journal_entries e LEFT JOIN journal_lines l ON l.journal_id=e.id
       GROUP BY e.id
       HAVING ABS(COALESCE(SUM(l.debit_afn),0)-COALESCE(SUM(l.credit_afn),0))>0.01
     ) unbalanced`
  );

  const result = {
    journal: {
      debits: Number(journal.rows[0]?.debits || 0),
      credits: Number(journal.rows[0]?.credits || 0),
      unbalancedEntries: Number(unbalanced.rows[0]?.count || 0),
    },
    invoices: {
      statusMismatches: Number(invoices.rows[0]?.count || 0),
      duplicateTicketBilling: Number(duplicateTickets.rows[0]?.count || 0),
    },
    payments: { unlinkedReceivables: Number(payments.rows[0]?.count || 0) },
    customers: { mismatchedBalances: Number(customers.rows[0]?.count || 0) },
    ledger: { fxMismatches: Number(fx.rows[0]?.count || 0) },
  };
  return {
    ...result,
    ok:
      result.journal.debits === result.journal.credits &&
      result.journal.unbalancedEntries === 0 &&
      result.invoices.statusMismatches === 0 &&
      result.invoices.duplicateTicketBilling === 0 &&
      result.payments.unlinkedReceivables === 0 &&
      result.customers.mismatchedBalances === 0 &&
      result.ledger.fxMismatches === 0,
  };
}
