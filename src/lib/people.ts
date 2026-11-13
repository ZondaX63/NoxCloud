import { supabase } from "@/integrations/supabase/client";

export const PAY_KINDS = { salary: "Maaş", advance: "Avans", bonus: "Prim" } as const;
export type PayKind = keyof typeof PAY_KINDS;

/** Personel ödemeleri — RLS: maaş yetkisi olan herkesi, çalışan yalnızca kendini görür. */
export async function employeePayments(companyId: string, employeeId: string) {
  const { data, error } = await supabase.from("employee_payments").select("*")
    .eq("company_id", companyId).eq("employee_id", employeeId).order("payment_date", { ascending: false }).limit(500);
  if (error) throw error; return data ?? [];
}
