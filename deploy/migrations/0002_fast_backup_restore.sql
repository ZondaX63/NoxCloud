CREATE OR REPLACE FUNCTION public.company_backup_restore(_backup_id uuid,_name text,_operation_key text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.company_backups; cid uuid; previous uuid; t text; cols text; rows jsonb; BEGIN
SELECT * INTO b FROM public.company_backups WHERE id=_backup_id;
IF NOT FOUND OR NOT public.has_company_role(b.company_id,ARRAY['owner']::public.company_role[]) OR length(trim(_name))=0 THEN RAISE EXCEPTION 'Yetki veya şirket adı geçersiz'; END IF;
previous:=public.operation_begin(b.company_id,_operation_key,'restore',jsonb_build_object('backup',_backup_id,'name',_name)); IF previous IS NOT NULL THEN RETURN previous; END IF;
cid:=public.create_company(_name);
CREATE TEMP TABLE IF NOT EXISTS _restore_map(old text PRIMARY KEY, new text NOT NULL) ON COMMIT DROP;
TRUNCATE _restore_map;
INSERT INTO _restore_map VALUES (b.company_id::text, cid::text);
INSERT INTO _restore_map(old,new) SELECT i, gen_random_uuid()::text FROM (SELECT DISTINCT e->>'id' i FROM jsonb_each(b.payload) p(k,v), jsonb_array_elements(CASE WHEN jsonb_typeof(p.v)='array' THEN p.v ELSE '[]'::jsonb END) e WHERE e->>'id' IS NOT NULL AND e->>'id'<>b.company_id::text) q ON CONFLICT DO NOTHING;
PERFORM set_config('noxstock.trusted_restore',cid::text,true);
FOREACH t IN ARRAY ARRAY['product_catalog_options','products','product_oem_codes','product_cross_codes','business_partners','product_suppliers','accounts','documents','document_items','account_transactions','stock_movements','payment_instruments','partner_openings','inventory_counts','inventory_count_items','company_settings','employees','delivery_notes','operation_requests'] LOOP
  CONTINUE WHEN jsonb_typeof(b.payload->t) IS DISTINCT FROM 'array';
  SELECT coalesce(jsonb_agg(r),'[]'::jsonb) INTO rows FROM (
    SELECT (SELECT jsonb_object_agg(x.k, CASE WHEN jsonb_typeof(x.v)='string' AND m.new IS NOT NULL THEN to_jsonb(m.new) ELSE x.v END)
            FROM jsonb_each(e) x(k,v) LEFT JOIN _restore_map m ON m.old = (x.v#>>'{}')) r
    FROM jsonb_array_elements(b.payload->t) e) s;
  SELECT string_agg(quote_ident(attname),',' ORDER BY attnum) INTO cols FROM pg_attribute WHERE attrelid=format('public.%I',t)::regclass AND attnum>0 AND NOT attisdropped AND attgenerated='';
  EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM jsonb_populate_recordset(NULL::public.%I,$1)',t,cols,cols,t) USING rows;
END LOOP;
PERFORM set_config('noxstock.trusted_restore','',true);
UPDATE public.operation_requests SET result_id=cid WHERE company_id=b.company_id AND operation_key=_operation_key;
INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(b.company_id,auth.uid(),'company_backups',b.id,'RESTORE',jsonb_build_object('new_company_id',cid));
RETURN cid; END $$;
