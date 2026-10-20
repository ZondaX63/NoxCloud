
-- Default privileges had granted table-wide rights; reset so column grants take effect.
REVOKE ALL ON public.companies, public.company_members, public.products, public.product_oem_codes,
  public.business_partners, public.accounts, public.account_transactions, public.stock_movements,
  public.documents, public.document_items FROM anon, authenticated;

GRANT SELECT ON public.companies TO authenticated;
GRANT UPDATE (name, tax_number, tax_office) ON public.companies TO authenticated;
GRANT SELECT ON public.company_members TO authenticated;

GRANT SELECT, DELETE ON public.products TO authenticated;
GRANT INSERT (company_id, sku, barcode, name, description, brand, unit, vat_rate, purchase_price, sale_price, currency, critical_stock_level, shelf_location, is_active) ON public.products TO authenticated;
GRANT UPDATE (sku, barcode, name, description, brand, unit, vat_rate, purchase_price, sale_price, currency, critical_stock_level, shelf_location, is_active) ON public.products TO authenticated;

GRANT SELECT, DELETE ON public.product_oem_codes TO authenticated;
GRANT INSERT (company_id, product_id, code) ON public.product_oem_codes TO authenticated;

GRANT SELECT, DELETE ON public.business_partners TO authenticated;
GRANT INSERT (company_id, name, type, email, phone, address, tax_number, tax_office, credit_limit, currency, discount1, discount2, discount3, discount4, is_active) ON public.business_partners TO authenticated;
GRANT UPDATE (name, type, email, phone, address, tax_number, tax_office, credit_limit, currency, discount1, discount2, discount3, discount4, is_active) ON public.business_partners TO authenticated;

GRANT SELECT ON public.accounts TO authenticated;
GRANT INSERT (company_id, name, type, currency, allow_negative, is_active) ON public.accounts TO authenticated;
GRANT UPDATE (name, allow_negative, is_active) ON public.accounts TO authenticated;

GRANT SELECT ON public.account_transactions TO authenticated;
GRANT SELECT ON public.stock_movements TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_items TO authenticated;
