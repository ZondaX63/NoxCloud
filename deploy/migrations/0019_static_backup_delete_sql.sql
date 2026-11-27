-- Replace runtime-built SQL in backup/delete functions with static statements.
CREATE OR REPLACE FUNCTION public.company_backup_create(_company_id uuid, _name text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE payload jsonb; r uuid; BEGIN
IF NOT public.has_company_role(_company_id,ARRAY['owner']::public.company_role[]) THEN RAISE EXCEPTION 'Yalnızca şirket sahibi yedek alabilir'; END IF;
PERFORM 1 FROM public.companies WHERE id=_company_id FOR UPDATE;
payload := jsonb_build_object(
  'product_catalog_options', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.product_catalog_options x WHERE company_id=_company_id),
  'products', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.products x WHERE company_id=_company_id),
  'product_oem_codes', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.product_oem_codes x WHERE company_id=_company_id),
  'product_cross_codes', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.product_cross_codes x WHERE company_id=_company_id),
  'business_partners', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.business_partners x WHERE company_id=_company_id),
  'product_suppliers', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.product_suppliers x WHERE company_id=_company_id),
  'accounts', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.accounts x WHERE company_id=_company_id),
  'documents', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.documents x WHERE company_id=_company_id),
  'document_items', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.document_items x WHERE company_id=_company_id),
  'account_transactions', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.account_transactions x WHERE company_id=_company_id),
  'stock_movements', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.stock_movements x WHERE company_id=_company_id),
  'payment_instruments', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.payment_instruments x WHERE company_id=_company_id),
  'partner_openings', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.partner_openings x WHERE company_id=_company_id),
  'inventory_counts', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.inventory_counts x WHERE company_id=_company_id),
  'inventory_count_items', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.inventory_count_items x WHERE company_id=_company_id),
  'company_settings', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.company_settings x WHERE company_id=_company_id),
  'employees', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.employees x WHERE company_id=_company_id),
  'delivery_notes', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.delivery_notes x WHERE company_id=_company_id),
  'operation_requests', (SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM public.operation_requests x WHERE company_id=_company_id));
INSERT INTO public.company_backups(company_id,name,payload) VALUES(_company_id,coalesce(nullif(trim(_name),''),'Yedek'),payload) RETURNING id INTO r;
INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action) VALUES(_company_id,auth.uid(),'company_backups',r,'BACKUP'); RETURN r; END $function$;

CREATE OR REPLACE FUNCTION public.platform_company_delete(_company_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' SET statement_timeout TO '300s' AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'Yetkisiz'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.companies WHERE id = _company_id) THEN RAISE EXCEPTION 'Şirket bulunamadı'; END IF;
  PERFORM 1 FROM public.companies WHERE id = _company_id FOR UPDATE;
  DELETE FROM public.inventory_count_items WHERE company_id = _company_id;
  DELETE FROM public.inventory_counts WHERE company_id = _company_id;
  DELETE FROM public.warehouse_transfers WHERE company_id = _company_id;
  DELETE FROM public.warehouse_stock WHERE company_id = _company_id;
  DELETE FROM public.warehouses WHERE company_id = _company_id;
  DELETE FROM public.delivery_notes WHERE company_id = _company_id;
  DELETE FROM public.payment_instruments WHERE company_id = _company_id;
  DELETE FROM public.stock_movements WHERE company_id = _company_id;
  DELETE FROM public.account_transactions WHERE company_id = _company_id;
  DELETE FROM public.document_items WHERE company_id = _company_id;
  DELETE FROM public.documents WHERE company_id = _company_id;
  DELETE FROM public.partner_notes WHERE company_id = _company_id;
  DELETE FROM public.partner_openings WHERE company_id = _company_id;
  DELETE FROM public.partner_transfers WHERE company_id = _company_id;
  DELETE FROM public.product_suppliers WHERE company_id = _company_id;
  DELETE FROM public.product_images WHERE company_id = _company_id;
  DELETE FROM public.product_cross_codes WHERE company_id = _company_id;
  DELETE FROM public.product_oem_codes WHERE company_id = _company_id;
  DELETE FROM public.products WHERE company_id = _company_id;
  DELETE FROM public.product_catalog_options WHERE company_id = _company_id;
  DELETE FROM public.business_partners WHERE company_id = _company_id;
  DELETE FROM public.accounts WHERE company_id = _company_id;
  DELETE FROM public.company_settings WHERE company_id = _company_id;
  DELETE FROM public.employees WHERE company_id = _company_id;
  DELETE FROM public.document_sequences WHERE company_id = _company_id;
  DELETE FROM public.operation_requests WHERE company_id = _company_id;
  DELETE FROM public.company_backups WHERE company_id = _company_id;
  DELETE FROM public.license_payments WHERE company_id = _company_id;
  DELETE FROM public.tenant_licenses WHERE company_id = _company_id;
  DELETE FROM public.company_member_permissions WHERE company_id = _company_id;
  DELETE FROM public.company_members WHERE company_id = _company_id;
  DELETE FROM public.audit_events WHERE company_id = _company_id;
  DELETE FROM public.companies WHERE id = _company_id;
END $function$;

CREATE OR REPLACE FUNCTION public.company_backup_restore(_backup_id uuid, _name text, _operation_key text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE b public.company_backups; cid uuid; previous uuid; m jsonb; BEGIN
SELECT * INTO b FROM public.company_backups WHERE id=_backup_id;
IF NOT FOUND OR NOT public.has_company_role(b.company_id,ARRAY['owner']::public.company_role[]) OR length(trim(_name))=0 THEN RAISE EXCEPTION 'Yetki veya şirket adı geçersiz'; END IF;
previous:=public.operation_begin(b.company_id,_operation_key,'restore',jsonb_build_object('backup',_backup_id,'name',_name)); IF previous IS NOT NULL THEN RETURN previous; END IF;
cid:=public.create_company(_name);
CREATE TEMP TABLE IF NOT EXISTS _restore_map(old text PRIMARY KEY, new text NOT NULL) ON COMMIT DROP;
TRUNCATE _restore_map;
INSERT INTO _restore_map VALUES (b.company_id::text, cid::text);
INSERT INTO _restore_map(old,new) SELECT i, gen_random_uuid()::text FROM (SELECT DISTINCT e->>'id' i FROM jsonb_each(b.payload) p(k,v), jsonb_array_elements(CASE WHEN jsonb_typeof(p.v)='array' THEN p.v ELSE '[]'::jsonb END) e WHERE e->>'id' IS NOT NULL AND e->>'id'<>b.company_id::text) q ON CONFLICT DO NOTHING;
SELECT coalesce(jsonb_object_agg(p.k, (SELECT coalesce(jsonb_agg((SELECT jsonb_object_agg(x.k, CASE WHEN jsonb_typeof(x.v)='string' AND mm.new IS NOT NULL THEN to_jsonb(mm.new) ELSE x.v END) FROM jsonb_each(e) x(k,v) LEFT JOIN _restore_map mm ON mm.old=(x.v#>>'{}'))),'[]'::jsonb) FROM jsonb_array_elements(p.v) e)),'{}'::jsonb)
  INTO m FROM jsonb_each(b.payload) p(k,v) WHERE jsonb_typeof(p.v)='array';
PERFORM set_config('noxstock.trusted_restore',cid::text,true);
IF m ? 'product_catalog_options' THEN INSERT INTO public.product_catalog_options SELECT * FROM jsonb_populate_recordset(NULL::public.product_catalog_options, m->'product_catalog_options'); END IF;
IF m ? 'products' THEN INSERT INTO public.products SELECT * FROM jsonb_populate_recordset(NULL::public.products, m->'products'); END IF;
IF m ? 'product_oem_codes' THEN INSERT INTO public.product_oem_codes SELECT * FROM jsonb_populate_recordset(NULL::public.product_oem_codes, m->'product_oem_codes'); END IF;
IF m ? 'product_cross_codes' THEN INSERT INTO public.product_cross_codes SELECT * FROM jsonb_populate_recordset(NULL::public.product_cross_codes, m->'product_cross_codes'); END IF;
IF m ? 'business_partners' THEN INSERT INTO public.business_partners SELECT * FROM jsonb_populate_recordset(NULL::public.business_partners, m->'business_partners'); END IF;
IF m ? 'product_suppliers' THEN INSERT INTO public.product_suppliers SELECT * FROM jsonb_populate_recordset(NULL::public.product_suppliers, m->'product_suppliers'); END IF;
IF m ? 'accounts' THEN INSERT INTO public.accounts SELECT * FROM jsonb_populate_recordset(NULL::public.accounts, m->'accounts'); END IF;
IF m ? 'documents' THEN INSERT INTO public.documents SELECT * FROM jsonb_populate_recordset(NULL::public.documents, m->'documents'); END IF;
IF m ? 'document_items' THEN INSERT INTO public.document_items SELECT * FROM jsonb_populate_recordset(NULL::public.document_items, m->'document_items'); END IF;
IF m ? 'account_transactions' THEN INSERT INTO public.account_transactions SELECT * FROM jsonb_populate_recordset(NULL::public.account_transactions, m->'account_transactions'); END IF;
IF m ? 'stock_movements' THEN INSERT INTO public.stock_movements SELECT * FROM jsonb_populate_recordset(NULL::public.stock_movements, m->'stock_movements'); END IF;
IF m ? 'payment_instruments' THEN INSERT INTO public.payment_instruments SELECT * FROM jsonb_populate_recordset(NULL::public.payment_instruments, m->'payment_instruments'); END IF;
IF m ? 'partner_openings' THEN INSERT INTO public.partner_openings SELECT * FROM jsonb_populate_recordset(NULL::public.partner_openings, m->'partner_openings'); END IF;
IF m ? 'inventory_counts' THEN INSERT INTO public.inventory_counts SELECT * FROM jsonb_populate_recordset(NULL::public.inventory_counts, m->'inventory_counts'); END IF;
IF m ? 'inventory_count_items' THEN INSERT INTO public.inventory_count_items SELECT * FROM jsonb_populate_recordset(NULL::public.inventory_count_items, m->'inventory_count_items'); END IF;
IF m ? 'company_settings' THEN INSERT INTO public.company_settings SELECT * FROM jsonb_populate_recordset(NULL::public.company_settings, m->'company_settings'); END IF;
IF m ? 'employees' THEN INSERT INTO public.employees SELECT * FROM jsonb_populate_recordset(NULL::public.employees, m->'employees'); END IF;
IF m ? 'delivery_notes' THEN INSERT INTO public.delivery_notes SELECT * FROM jsonb_populate_recordset(NULL::public.delivery_notes, m->'delivery_notes'); END IF;
IF m ? 'operation_requests' THEN INSERT INTO public.operation_requests SELECT * FROM jsonb_populate_recordset(NULL::public.operation_requests, m->'operation_requests'); END IF;
PERFORM set_config('noxstock.trusted_restore','',true);
UPDATE public.operation_requests SET result_id=cid WHERE company_id=b.company_id AND operation_key=_operation_key;
INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(b.company_id,auth.uid(),'company_backups',b.id,'RESTORE',jsonb_build_object('new_company_id',cid));
RETURN cid; END $function$;

REVOKE EXECUTE ON FUNCTION public.company_backup_create(uuid,text), public.company_backup_restore(uuid,text,text), public.platform_company_delete(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.company_backup_create(uuid,text), public.company_backup_restore(uuid,text,text), public.platform_company_delete(uuid) TO authenticated;
