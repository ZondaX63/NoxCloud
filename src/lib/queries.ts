import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { companyRows } from "@/lib/operations";

/** Shared read queries for data reused across Nox Cloud apps. Writes stay in RPCs; keys match existing invalidations. */
export const accountsQuery = (companyId: string, activeOnly = false) =>
  queryOptions({
    queryKey: ["accounts", companyId, activeOnly ? "active" : "all"],
    queryFn: async () => {
      let q = supabase.from("accounts").select("*").eq("company_id", companyId).order("name");
      if (activeOnly) q = q.eq("is_active", true);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

/** Receivable/payable totals across all partners (paginated, never truncated). */
export const partnerTotalsQuery = (companyId: string) =>
  queryOptions({
    queryKey: ["partner-totals", companyId],
    queryFn: async () => {
      const rows = await companyRows("business_partners", companyId);
      return summarizeBalances(rows.map((r) => Number(r.balance)));
    },
  });

export function summarizeBalances(balances: number[]) {
  let receivable = 0,
    payable = 0;
  for (const b of balances) {
    if (b > 0) receivable += b;
    else payable += -b;
  }
  return { receivable, payable };
}
