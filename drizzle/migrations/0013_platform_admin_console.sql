ALTER TABLE public.company_members ADD COLUMN IF NOT EXISTS is_platform_guest boolean NOT NULL DEFAULT false;
ALTER TABLE public.audit_events ADD COLUMN IF NOT EXISTS by_platform_admin boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.audit_mark_platform_admin() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN NEW.by_platform_admin := coalesce(public.has_role(auth.uid(), 'platform_admin'), false); RETURN NEW; END $$;
CREATE TRIGGER audit_events_mark_admin BEFORE INSERT ON public.audit_events FOR EACH ROW EXECUTE FUNCTION public.audit_mark_platform_admin();

-- guests do not consume user quota
CREATE OR REPLACE FUNCTION public.enforce_license_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l public.tenant_licenses; c int;
BEGIN
  IF current_setting('noxstock.trusted_restore', true) = NEW.company_id::text THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'company_members' AND NEW.is_platform_guest THEN RETURN NEW; END IF;
  SELECT * INTO l FROM public.tenant_licenses WHERE company_id = NEW.company_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF l.expires_at IS NOT NULL AND l.expires_at < now() THEN RAISE EXCEPTION 'Lisans süresi doldu (%). Yenilemek için yöneticinizle iletişime geçin', to_char(l.expires_at, 'DD.MM.YYYY'); END IF;
  IF TG_TABLE_NAME = 'products' THEN
    SELECT count(*) INTO c FROM public.products WHERE company_id = NEW.company_id;
    IF c >= l.max_products THEN RAISE EXCEPTION 'Lisans ürün limiti doldu (% ürün)', l.max_products; END IF;
  ELSIF TG_TABLE_NAME = 'company_members' THEN
    SELECT count(*) INTO c FROM public.company_members WHERE company_id = NEW.company_id AND NOT is_platform_guest;
    IF c >= l.max_users THEN RAISE EXCEPTION 'Lisans kullanıcı limiti doldu (% kullanıcı)', l.max_users; END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.company_member_list(_company_id uuid) RETURNS TABLE(id uuid,user_id uuid,email text,role public.company_role) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.has_company_role(_company_id,ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 RETURN QUERY SELECT m.id,m.user_id,u.email::text,m.role FROM public.company_members m JOIN auth.users u ON u.id=m.user_id WHERE m.company_id=_company_id AND NOT m.is_platform_guest ORDER BY m.created_at;
END $$;

CREATE TABLE public.license_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount >= 0),
  paid_at date NOT NULL DEFAULT CURRENT_DATE,
  extended_days int NOT NULL DEFAULT 0,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.license_payments TO authenticated;
GRANT ALL ON public.license_payments TO service_role;
ALTER TABLE public.license_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_or_admin_read ON public.license_payments FOR SELECT TO authenticated USING (public.is_company_member(company_id) OR public.has_role(auth.uid(), 'platform_admin'));

CREATE OR REPLACE FUNCTION public.platform_license_extend(_company_id uuid, _days int) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r timestamptz;
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  IF _days < 1 OR _days > 3650 THEN RAISE EXCEPTION 'Gün 1 ile 3650 arasında olmalı'; END IF;
  UPDATE public.tenant_licenses SET expires_at = greatest(coalesce(expires_at, now()), now()) + make_interval(days => _days), updated_at = now()
    WHERE company_id = _company_id RETURNING expires_at INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Şirket bulunamadı'; END IF;
  INSERT INTO public.audit_events(company_id, actor_id, entity, entity_id, action, details) VALUES (_company_id, auth.uid(), 'tenant_licenses', _company_id, 'lisans_uzatma', jsonb_build_object('days', _days, 'expires_at', r));
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.platform_payment_record(_company_id uuid, _amount numeric, _paid_at date, _extend_days int, _note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  INSERT INTO public.license_payments(company_id, amount, paid_at, extended_days, note, created_by)
    VALUES (_company_id, _amount, coalesce(_paid_at, CURRENT_DATE), coalesce(_extend_days, 0), _note, auth.uid()) RETURNING id INTO r;
  IF coalesce(_extend_days, 0) > 0 THEN PERFORM public.platform_license_extend(_company_id, _extend_days); END IF;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.platform_enter_company(_company_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.companies WHERE id = _company_id) THEN RAISE EXCEPTION 'Şirket bulunamadı'; END IF;
  INSERT INTO public.company_members(company_id, user_id, role, is_platform_guest) VALUES (_company_id, auth.uid(), 'owner', true)
    ON CONFLICT (company_id, user_id) DO NOTHING;
  INSERT INTO public.audit_events(company_id, actor_id, entity, entity_id, action, details) VALUES (_company_id, auth.uid(), 'platform', _company_id, 'admin_misafir_giris', '{}'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.platform_exit_company(_company_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.company_members WHERE company_id = _company_id AND user_id = auth.uid() AND is_platform_guest;
  IF FOUND THEN INSERT INTO public.audit_events(company_id, actor_id, entity, entity_id, action, details) VALUES (_company_id, auth.uid(), 'platform', _company_id, 'admin_misafir_cikis', '{}'::jsonb); END IF;
END $$;

DROP FUNCTION IF EXISTS public.platform_license_list();
CREATE FUNCTION public.platform_license_list() RETURNS TABLE(company_id uuid, company_name text, owner_email text, created_at timestamptz, plan text, max_products int, max_users int, modules text[], expires_at timestamptz, product_count bigint, user_count bigint, last_payment_at date, total_paid numeric, is_guest boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  RETURN QUERY SELECT c.id, c.name,
    (SELECT u.email::text FROM public.company_members m JOIN auth.users u ON u.id = m.user_id WHERE m.company_id = c.id AND m.role = 'owner' AND NOT m.is_platform_guest ORDER BY m.created_at LIMIT 1),
    c.created_at, l.plan, l.max_products, l.max_users, l.modules, l.expires_at,
    (SELECT count(*) FROM public.products p WHERE p.company_id = c.id),
    (SELECT count(*) FROM public.company_members m WHERE m.company_id = c.id AND NOT m.is_platform_guest),
    (SELECT max(lp.paid_at) FROM public.license_payments lp WHERE lp.company_id = c.id),
    (SELECT coalesce(sum(lp.amount), 0) FROM public.license_payments lp WHERE lp.company_id = c.id),
    EXISTS (SELECT 1 FROM public.company_members m WHERE m.company_id = c.id AND m.user_id = auth.uid() AND m.is_platform_guest)
  FROM public.companies c JOIN public.tenant_licenses l ON l.company_id = c.id ORDER BY c.created_at DESC;
END $$;

DO $$ DECLARE f record; BEGIN FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('platform_license_extend','platform_payment_record','platform_enter_company','platform_exit_company','platform_license_list') LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon',f.sig); EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.sig); END LOOP; END $$;