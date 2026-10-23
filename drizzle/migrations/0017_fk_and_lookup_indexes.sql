CREATE INDEX IF NOT EXISTS document_items_product_id_idx ON public.document_items (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movements_document_id_idx ON public.stock_movements (document_id) WHERE document_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_instruments_document_id_idx ON public.payment_instruments (document_id);
CREATE INDEX IF NOT EXISTS product_suppliers_partner_id_idx ON public.product_suppliers (business_partner_id);
CREATE INDEX IF NOT EXISTS account_transactions_document_id_idx ON public.account_transactions (document_id) WHERE document_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS account_transactions_partner_id_idx ON public.account_transactions (business_partner_id, transaction_date DESC) WHERE business_partner_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS documents_company_date_idx ON public.documents (company_id, doc_date DESC);
CREATE INDEX IF NOT EXISTS documents_partner_date_idx ON public.documents (business_partner_id, doc_date DESC) WHERE business_partner_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS inventory_count_items_product_id_idx ON public.inventory_count_items (product_id);