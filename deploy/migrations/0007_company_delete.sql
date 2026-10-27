CREATE OR REPLACE FUNCTION public.platform_company_delete(_company_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET statement_timeout = '300s' AS $$
DECLARE t text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.companies WHERE id = _company_id) THEN RAISE EXCEPTION 'Şirket bulunamadı'; END IF;
  PERFORM 1 FROM public.companies WHERE id = _company_id FOR UPDATE;
  FOREACH t IN ARRAY ARRAY['inventory_count_items','inventory_counts','warehouse_transfers','warehouse_stock','warehouses','delivery_notes','payment_instruments','stock_movements','account_transactions','document_items','documents','partner_notes','partner_openings','partner_transfers','product_suppliers','product_images','product_cross_codes','product_oem_codes','products','product_catalog_options','business_partners','accounts','company_settings','employees','document_sequences','operation_requests','company_backups','license_payments','tenant_licenses','company_member_permissions','company_members','audit_events'] LOOP
    EXECUTE format('DELETE FROM public.%I WHERE company_id = $1', t) USING _company_id;
  END LOOP;
  DELETE FROM public.companies WHERE id = _company_id;
END $$;
REVOKE ALL ON FUNCTION public.platform_company_delete(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_company_delete(uuid) TO authenticated;
