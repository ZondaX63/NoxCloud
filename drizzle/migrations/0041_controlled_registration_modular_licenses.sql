CREATE TABLE public.pre_registrations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), operation_key uuid NOT NULL UNIQUE, provision_user_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 company_id uuid REFERENCES public.companies(id), contact_name text NOT NULL, email text NOT NULL, phone text NOT NULL,
 company_name text NOT NULL, tax_number text NOT NULL, tax_office text NOT NULL, city text NOT NULL, district text NOT NULL, address text NOT NULL,
 interested_apps text[] NOT NULL DEFAULT '{}', note text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
 request_hash text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, reviewed_by uuid, review_note text NOT NULL DEFAULT '', access_mail_sent_at timestamptz
);
GRANT SELECT ON public.pre_registrations TO authenticated;
GRANT ALL ON public.pre_registrations TO service_role;
ALTER TABLE public.pre_registrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_read_registrations ON public.pre_registrations FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'platform_admin'));
CREATE UNIQUE INDEX preregistration_pending_email_idx ON public.pre_registrations(lower(email)) WHERE status='pending';
CREATE INDEX preregistration_status_created_idx ON public.pre_registrations(status,created_at DESC);
CREATE INDEX preregistration_hash_created_idx ON public.pre_registrations(request_hash,created_at DESC);
CREATE OR REPLACE FUNCTION public.pre_registration_submit(_payload jsonb, _operation_key uuid, _request_hash text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('nox-pre-registration'));
 IF EXISTS(SELECT 1 FROM public.pre_registrations WHERE operation_key=_operation_key) THEN RETURN; END IF;
 IF (SELECT count(*) FROM public.pre_registrations WHERE created_at>now()-interval '1 hour' AND request_hash=_request_hash)>=3
 OR (SELECT count(*) FROM public.pre_registrations WHERE created_at>now()-interval '1 hour')>=100 THEN RAISE EXCEPTION 'Çok fazla başvuru. Daha sonra tekrar deneyin.'; END IF;
 IF EXISTS(SELECT 1 FROM public.pre_registrations WHERE lower(email)=lower(trim(_payload->>'email')) AND status IN ('pending','approved')) THEN RETURN; END IF;
 INSERT INTO public.pre_registrations(operation_key,contact_name,email,phone,company_name,tax_number,tax_office,city,district,address,interested_apps,note,request_hash)
 VALUES(_operation_key,trim(_payload->>'contact_name'),lower(trim(_payload->>'email')),trim(_payload->>'phone'),trim(_payload->>'company_name'),trim(_payload->>'tax_number'),trim(_payload->>'tax_office'),trim(_payload->>'city'),trim(_payload->>'district'),trim(_payload->>'address'),ARRAY(SELECT jsonb_array_elements_text(_payload->'interested_apps')),coalesce(_payload->>'note',''),_request_hash);
END $$;
REVOKE ALL ON FUNCTION public.pre_registration_submit(jsonb,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pre_registration_submit(jsonb,uuid,text) TO service_role;
ALTER TABLE public.tenant_licenses ADD COLUMN IF NOT EXISTS catalog_version integer NOT NULL DEFAULT 1;
UPDATE public.tenant_licenses SET apps=ARRAY(SELECT DISTINCT unnest(apps||ARRAY['people'])),
 modules=ARRAY(SELECT DISTINCT unnest(modules||ARRAY['multi_warehouse','labels','purchase_suggestions','returns','partners','cash_bank','payments','vade_tracking','self_service']||CASE WHEN 'staff'=ANY(modules) THEN ARRAY['salaries'] ELSE '{}'::text[] END)),catalog_version=2;
ALTER TABLE public.tenant_licenses ALTER COLUMN apps SET DEFAULT ARRAY['stock','sales','finance','people'];
ALTER TABLE public.tenant_licenses ALTER COLUMN modules SET DEFAULT ARRAY['counts','multi_warehouse','labels','purchase_suggestions','pos','documents','returns','partners','cash_bank','payments','instruments','vade_tracking','reports','staff','salaries','self_service'];
ALTER TABLE public.tenant_licenses ALTER COLUMN catalog_version SET DEFAULT 2;
CREATE OR REPLACE FUNCTION public.platform_license_validate(_apps text[],_modules text[],_max_products int,_max_users int)
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF _apps IS NULL OR _modules IS NULL OR _max_products IS NULL OR _max_users IS NULL OR _max_products<1 OR _max_users<1 THEN RAISE EXCEPTION 'Geçersiz lisans'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(_apps) a WHERE a NOT IN ('stock','sales','finance','people')) THEN RAISE EXCEPTION 'Geçersiz uygulama'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(_modules) m WHERE m NOT IN ('counts','multi_warehouse','labels','purchase_suggestions','pos','documents','returns','partners','cash_bank','payments','instruments','vade_tracking','reports','staff','salaries','self_service')) THEN RAISE EXCEPTION 'Geçersiz modül'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(_modules) m WHERE NOT (CASE WHEN m IN ('counts','multi_warehouse','labels','purchase_suggestions') THEN 'stock' WHEN m IN ('pos','documents','returns') THEN 'sales' WHEN m IN ('partners','cash_bank','payments','instruments','vade_tracking','reports') THEN 'finance' ELSE 'people' END)=ANY(_apps)) THEN RAISE EXCEPTION 'Modül için ilgili uygulama seçilmelidir'; END IF;
 IF 'returns'=ANY(_modules) AND NOT 'documents'=ANY(_modules) THEN RAISE EXCEPTION 'İade için belgeler modülü gerekli'; END IF;
 IF 'salaries'=ANY(_modules) AND NOT 'staff'=ANY(_modules) THEN RAISE EXCEPTION 'Personel ödemeleri için personel kartları gerekli'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.platform_license_validate(text[],text[],int,int) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_license_validate(text[],text[],int,int) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.platform_license_set(_company_id uuid,_plan text,_max_products int,_max_users int,_apps text[],_modules text[],_expires_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(),'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 PERFORM public.platform_license_validate(_apps,_modules,_max_products,_max_users);
 IF length(trim(coalesce(_plan,'')))=0 THEN RAISE EXCEPTION 'Paket adı zorunlu'; END IF;
 UPDATE public.tenant_licenses SET plan=trim(_plan),max_products=_max_products,max_users=_max_users,apps=_apps,modules=_modules,expires_at=_expires_at,catalog_version=2,updated_at=now() WHERE company_id=_company_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Şirket bulunamadı'; END IF;
 INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(_company_id,auth.uid(),'tenant_licenses',_company_id,'lisans_guncelleme',jsonb_build_object('plan',_plan,'apps',_apps,'modules',_modules,'max_products',_max_products,'max_users',_max_users,'expires_at',_expires_at));
END $$;
CREATE OR REPLACE FUNCTION public.pre_registration_approve(_id uuid,_actor uuid,_plan text,_apps text[],_modules text[],_max_products int,_max_users int,_expires_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.pre_registrations; cid uuid;
BEGIN
 IF NOT public.has_role(_actor,'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 SELECT * INTO r FROM public.pre_registrations WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Başvuru bulunamadı'; END IF;
 IF r.status='approved' THEN RETURN r.company_id; END IF;
 IF r.status<>'pending' THEN RAISE EXCEPTION 'Başvuru beklemede değil'; END IF;
 PERFORM public.platform_license_validate(_apps,_modules,_max_products,_max_users);
 IF length(trim(coalesce(_plan,'')))=0 THEN RAISE EXCEPTION 'Paket adı zorunlu'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=r.provision_user_id AND lower(email)=r.email) THEN RAISE EXCEPTION 'Başvuruya ait hesap hazırlanmadı'; END IF;
 INSERT INTO public.companies(name,tax_number,tax_office,created_by) VALUES(r.company_name,r.tax_number,r.tax_office,r.provision_user_id) RETURNING id INTO cid;
 UPDATE public.tenant_licenses SET plan=_plan,apps=_apps,modules=_modules,max_products=_max_products,max_users=_max_users,expires_at=_expires_at,catalog_version=2 WHERE company_id=cid;
 INSERT INTO public.company_members(company_id,user_id,role) VALUES(cid,r.provision_user_id,'owner');
 INSERT INTO public.company_settings(company_id,address,phone,email) VALUES(cid,r.address||', '||r.district||' / '||r.city,r.phone,r.email) ON CONFLICT(company_id) DO UPDATE SET address=EXCLUDED.address,phone=EXCLUDED.phone,email=EXCLUDED.email;
 UPDATE public.pre_registrations SET company_id=cid,status='approved',reviewed_by=_actor,reviewed_at=now() WHERE id=_id;
 INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(cid,_actor,'pre_registrations',_id,'basvuru_onay',jsonb_build_object('plan',_plan,'apps',_apps,'modules',_modules));
 RETURN cid;
END $$;
REVOKE ALL ON FUNCTION public.pre_registration_approve(uuid,uuid,text,text[],text[],int,int,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pre_registration_approve(uuid,uuid,text,text[],text[],int,int,timestamptz) TO service_role;
CREATE OR REPLACE FUNCTION public.pre_registration_reject(_id uuid,_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(),'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 IF length(trim(coalesce(_reason,'')))=0 THEN RAISE EXCEPTION 'Ret nedeni gerekli'; END IF;
 UPDATE public.pre_registrations SET status='rejected',review_note=trim(_reason),reviewed_at=now(),reviewed_by=auth.uid() WHERE id=_id AND status='pending';
 IF NOT FOUND THEN RAISE EXCEPTION 'Bekleyen başvuru bulunamadı'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.pre_registration_reject(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pre_registration_reject(uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.create_company(_name text,_tax_number text DEFAULT NULL,_tax_office text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN RAISE EXCEPTION 'Şirketler yalnızca ön kayıt başvurusu onaylanarak açılır'; END $$;
REVOKE ALL ON FUNCTION public.create_company(text,text,text) FROM PUBLIC,anon,authenticated;