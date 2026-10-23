import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";

export function useFinanceData() {
  const companyId = useCompanyId();
  return useQuery({
    queryKey: ["finance-data", companyId],
    queryFn: async () => {
      const [accounts, documents, partners] = await Promise.all([
        supabase.from("accounts").select("*").eq("company_id", companyId).eq("currency", "TRY").eq("is_active", true).order("name"),
        supabase.from("documents").select("*, business_partners(name)").eq("company_id", companyId).in("type", ["sale_invoice", "purchase_invoice", "sales_return", "purchase_return", "pos_sale"]).in("status", ["approved", "partially_paid"]).order("doc_date", { ascending: false }),
        supabase.from("business_partners").select("*").eq("company_id", companyId).eq("is_active", true).in("type", ["customer", "both"]).order("name"),
      ]);
      if (accounts.error) throw accounts.error;
      if (documents.error) throw documents.error;
      if (partners.error) throw partners.error;
      return { accounts: accounts.data, documents: documents.data, partners: partners.data };
    },
  });
}

export function financeHead(title: string, description: string) {
  return { meta: [{ title: `${title} | Nox Cloud` }, { name: "description", content: description }, { property: "og:title", content: `${title} | Nox Cloud` }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] };
}