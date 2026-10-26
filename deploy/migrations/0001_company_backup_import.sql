CREATE OR REPLACE FUNCTION public.company_backup_import(_company_id uuid,_name text,_payload jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r uuid; d jsonb; k text; src text; txt text; allowed text[]:=ARRAY['product_catalog_options','products','product_oem_codes','product_cross_codes','business_partners','product_suppliers','accounts','documents','document_items','account_transactions','stock_movements','payment_instruments','partner_openings','inventory_counts','inventory_count_items','company_settings','employees','delivery_notes','operation_requests'];
BEGIN
IF NOT public.has_company_role(_company_id,ARRAY['owner']::public.company_role[]) THEN RAISE EXCEPTION 'Yalnızca şirket sahibi yedek yükleyebilir'; END IF;
IF _payload->>'format' IS DISTINCT FROM 'noxstock-backup' OR jsonb_typeof(_payload->'data') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Geçersiz yedek dosyası'; END IF;
d:='{}'::jsonb;
FOREACH k IN ARRAY allowed LOOP
  IF _payload->'data' ? k THEN
    IF jsonb_typeof(_payload->'data'->k) <> 'array' THEN RAISE EXCEPTION 'Geçersiz yedek bölümü: %',k; END IF;
    d:=d||jsonb_build_object(k,_payload->'data'->k);
  ELSE d:=d||jsonb_build_object(k,'[]'::jsonb); END IF;
END LOOP;
-- rebind the file's original tenant id to this company so restore remaps it
txt:=d::text;
FOR src IN SELECT DISTINCT e.value->>'company_id' FROM jsonb_each(d) t, jsonb_array_elements(t.value) e WHERE e.value->>'company_id' IS NOT NULL LOOP
  IF src !~ '^[0-9a-fA-F-]{36}$' THEN RAISE EXCEPTION 'Geçersiz şirket kimliği'; END IF;
  txt:=replace(txt,src,_company_id::text);
END LOOP;
INSERT INTO public.company_backups(company_id,name,payload) VALUES(_company_id,coalesce(nullif(trim(_name),''),'Yüklenen yedek'),txt::jsonb) RETURNING id INTO r;
INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action) VALUES(_company_id,auth.uid(),'company_backups',r,'BACKUP_IMPORT');
RETURN r; END $$;
REVOKE ALL ON FUNCTION public.company_backup_import(uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.company_backup_import(uuid,text,jsonb) TO authenticated;