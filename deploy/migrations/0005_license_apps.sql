ALTER TABLE public.tenant_licenses ADD COLUMN IF NOT EXISTS apps text[] NOT NULL DEFAULT ARRAY['stock','sales','finance'];

CREATE OR REPLACE FUNCTION public.platform_license_set(_company_id uuid, _plan text, _max_products int, _max_users int, _apps text[], _modules text[], _expires_at timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  IF _max_products < 1 OR _max_users < 1 THEN RAISE EXCEPTION 'Limitler en az 1 olmalı'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(coalesce(_apps,'{}')) a WHERE a NOT IN ('stock','sales','finance')) THEN RAISE EXCEPTION 'Geçersiz uygulama'; END IF;
  UPDATE public.tenant_licenses SET plan = _plan, max_products = _max_products, max_users = _max_users,
    apps = coalesce(_apps,'{}'), modules = coalesce(_modules,'{}'), expires_at = _expires_at, updated_at = now()
  WHERE company_id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Şirket bulunamadı'; END IF;
  INSERT INTO public.audit_events(company_id, actor_id, entity, entity_id, action, details)
  VALUES (_company_id, auth.uid(), 'tenant_licenses', _company_id, 'lisans_guncelleme', jsonb_build_object('plan', _plan, 'apps', _apps, 'modules', _modules, 'max_products', _max_products, 'max_users', _max_users, 'expires_at', _expires_at));
END $$;
REVOKE EXECUTE ON FUNCTION public.platform_license_set(uuid, text, int, int, text[], text[], timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_license_set(uuid, text, int, int, text[], text[], timestamptz) TO authenticated;