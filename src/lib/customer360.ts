import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Customer 360: read-only views over business_partners and its relations. Balances come from the ledger-maintained columns; nothing is recomputed. */
export const PAGE_SIZE = 10;
const RECEIVABLE = ["sale_invoice", "pos_sale", "purchase_return"];
const PAYABLE = ["purchase_invoice", "sales_return"];
const OPEN = ["approved", "partially_paid"];

type OpenDoc = {
  type: string;
  status: string;
  grand_total: number | string;
  paid_amount: number | string;
  due_date: string | null;
};

/** Open invoice totals split by direction; overdue = past due date and unpaid. */
export function summarizeOpenDocs(docs: OpenDoc[], now: Date) {
  let openReceivable = 0,
    openPayable = 0,
    overdue = 0,
    openCount = 0;
  for (const d of docs) {
    if (!OPEN.includes(d.status)) continue;
    const rest = Number(d.grand_total) - Number(d.paid_amount);
    if (rest <= 0) continue;
    const inflow = RECEIVABLE.includes(d.type);
    if (!inflow && !PAYABLE.includes(d.type)) continue;
    openCount++;
    if (inflow) openReceivable += rest;
    else openPayable += rest;
    if (d.due_date && new Date(d.due_date) < now) overdue += rest;
  }
  return { openReceivable, openPayable, overdue, openCount };
}

/** Pages fetch PAGE_SIZE + 1 rows; the extra row only signals that another page exists. */
export function splitPage<T>(rows: T[]) {
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}
const range = (page: number) => [page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE] as const;

/** Default document type when starting a new document from a partner: suppliers get a purchase invoice. */
export function newDocTypeFor(partnerType: string) {
  return partnerType === "supplier" ? "purchase_invoice" : "sale_invoice";
}

export const partner360Query = (companyId: string, partnerId: string) =>
  queryOptions({
    queryKey: ["partner360", companyId, partnerId],
    queryFn: async () => {
      const [p, open] = await Promise.all([
        supabase
          .from("business_partners")
          .select("*")
          .eq("company_id", companyId)
          .eq("id", partnerId)
          .single(),
        supabase
          .from("documents")
          .select("type,status,grand_total,paid_amount,due_date")
          .eq("company_id", companyId)
          .eq("business_partner_id", partnerId)
          .in("status", OPEN as never)
          .limit(1000),
      ]);
      if (p.error) throw p.error;
      if (open.error) throw open.error;
      return { partner: p.data, open: summarizeOpenDocs(open.data, new Date()) };
    },
  });

export const partnerDocumentsQuery = (companyId: string, partnerId: string, page: number) =>
  queryOptions({
    queryKey: ["partner360", companyId, partnerId, "documents", page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("id,doc_number,type,status,doc_date,due_date,grand_total,paid_amount,currency")
        .eq("company_id", companyId)
        .eq("business_partner_id", partnerId)
        .order("doc_date", { ascending: false })
        .order("id")
        .range(...range(page));
      if (error) throw error;
      return splitPage(data);
    },
  });

export const partnerTransactionsQuery = (companyId: string, partnerId: string, page: number) =>
  queryOptions({
    queryKey: ["partner360", companyId, partnerId, "transactions", page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("account_transactions")
        .select(
          "id,type,amount,currency,status,transaction_date,description,document_id,accounts!account_transactions_account_id_fkey(name)",
        )
        .eq("company_id", companyId)
        .eq("business_partner_id", partnerId)
        .order("transaction_date", { ascending: false })
        .order("id")
        .range(...range(page));
      if (error) throw error;
      return splitPage(data);
    },
  });

/** Line items and stock moves for one page of documents: two batched queries by document id, no per-row requests. */
export const partnerLinesQuery = (companyId: string, partnerId: string, page: number) =>
  queryOptions({
    queryKey: ["partner360", companyId, partnerId, "lines", page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const docs = await supabase
        .from("documents")
        .select("id,doc_number,type,doc_date")
        .eq("company_id", companyId)
        .eq("business_partner_id", partnerId)
        .not("status", "in", "(draft,cancelled,rejected)")
        .order("doc_date", { ascending: false })
        .order("id")
        .range(...range(page));
      if (docs.error) throw docs.error;
      const { rows, hasMore } = splitPage(docs.data);
      const ids = rows.map((d) => d.id);
      if (!ids.length) return { docs: rows, items: [], moves: [], hasMore };
      const [items, moves] = await Promise.all([
        supabase
          .from("document_items")
          .select(
            "id,document_id,product_id,product_name_snapshot,product_sku_snapshot,quantity,unit_price,total",
          )
          .eq("company_id", companyId)
          .in("document_id", ids),
        supabase
          .from("stock_movements")
          .select("id,document_id,type,quantity,movement_date,products(name,sku)")
          .eq("company_id", companyId)
          .in("document_id", ids)
          .order("movement_date", { ascending: false }),
      ]);
      if (items.error) throw items.error;
      if (moves.error) throw moves.error;
      return { docs: rows, items: items.data, moves: moves.data, hasMore };
    },
  });
