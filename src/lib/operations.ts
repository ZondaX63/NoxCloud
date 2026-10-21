import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";

type TenantTable = "products" | "documents" | "document_items" | "business_partners" | "accounts" | "account_transactions" | "stock_movements" | "partner_openings" | "inventory_counts" | "inventory_count_items" | "company_settings" | "employees" | "delivery_notes" | "audit_events" | "partner_transfers";
export async function companyRows<T extends TenantTable>(table: T, companyId: string): Promise<Tables<T>[]> {
  const rows: Tables<T>[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from(table as TenantTable).select("*").eq("company_id", companyId).order("id").range(offset, offset + 999);
    if (error) throw error;
    const page = data as unknown as Tables<T>[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

export function downloadJson(value: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}

export type ProductInsert = TablesInsert<"products">;