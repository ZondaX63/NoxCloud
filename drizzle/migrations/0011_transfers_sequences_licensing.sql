-- Document number prefixes per tenant
ALTER TABLE public.company_settings ADD COLUMN IF NOT EXISTS document_prefixes jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE public.document_sequences (
  company_id uuid NOT NULL REFERENCES public.companies(id),
  doc_type text NOT NULL,
  year int NOT NULL,
  last_value int NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, doc_type, year)
);
GRANT SELECT ON public.document_sequences TO authenticated;
GRANT ALL ON public.document_sequences TO service_role;
ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON public.document_sequences FOR SELECT TO authenticated USING (public.is_company_member(company_id));

CREATE OR REPLACE FUNCTION public.default_doc_prefix(_type text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE _type WHEN 'sale_invoice' THEN 'SF' WHEN 'purchase_invoice' THEN 'AF' WHEN 'sales_return' THEN 'SI'
    WHEN 'purchase_return' THEN 'AI' WHEN 'sale_order' THEN 'SS' WHEN 'purchase_order' THEN 'AS' WHEN 'offer' THEN 'TK'
    WHEN 'pos_sale' THEN 'POS' WHEN 'delivery_note' THEN 'IRS' ELSE 'BLG' END $$;

CREATE OR REPLACE FUNCTION public.next_document_number(_company_id uuid, _type text, _at timestamptz) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p text; y int := extract(year FROM coalesce(_at, now()))::int; n int; num text;
BEGIN
  SELECT nullif(trim(document_prefixes->>_type), '') INTO p FROM public.company_settings WHERE company_id = _company_id;
  p := upper(coalesce(p, public.default_doc_prefix(_type)));
  LOOP
    INSERT INTO public.document_sequences(company_id, doc_type, year, last_value) VALUES (_company_id, _type, y, 1)
      ON CONFLICT (company_id, doc_type, year) DO UPDATE SET last_value = public.document_sequences.last_value + 1
      RETURNING last_value INTO n;
    num := p || '-' || y || '-' || lpad(n::text, 5, '0');
    IF _type = 'delivery_note' THEN
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.delivery_notes WHERE company_id = _company_id AND number = num);
    ELSE
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.documents WHERE company_id = _company_id AND doc_number = num);
    END IF;
  END LOOP;
  RETURN num;
END $$;
REVOKE EXECUTE ON FUNCTION public.next_document_number(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.assign_document_number() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF current_setting('noxstock.trusted_restore', true) = NEW.company_id::text THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'delivery_notes' THEN
    NEW.number := public.next_document_number(NEW.company_id, 'delivery_note', NEW.delivery_date::timestamptz);
  ELSE
    NEW.doc_number := public.next_document_number(NEW.company_id, NEW.type::text, NEW.doc_date);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER documents_assign_number BEFORE INSERT ON public.documents FOR EACH ROW EXECUTE FUNCTION public.assign_document_number();
CREATE TRIGGER delivery_notes_assign_number BEFORE INSERT ON public.delivery_notes FOR EACH ROW EXECUTE FUNCTION public.assign_document_number();

-- Partner-to-partner offset (cari virman)
CREATE TABLE public.partner_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  from_partner_id uuid NOT NULL REFERENCES public.business_partners(id),
  to_partner_id uuid NOT NULL REFERENCES public.business_partners(id),
  amount numeric NOT NULL CHECK (amount > 0),
  transaction_date timestamptz NOT NULL DEFAULT now(),
  description text,
  operation_key text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, operation_key)
);
GRANT SELECT ON public.partner_transfers TO authenticated;
GRANT ALL ON public.partner_transfers TO service_role;
ALTER TABLE public.partner_transfers ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON public.partner_transfers FOR SELECT TO authenticated USING (public.is_company_member(company_id));

CREATE OR REPLACE FUNCTION public.partner_transfer(_from_partner_id uuid, _to_partner_id uuid, _amount numeric, _date timestamptz, _description text, _operation_key text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.business_partners; b public.business_partners; r uuid;
BEGIN
  SELECT * INTO a FROM public.business_partners WHERE id = _from_partner_id;
  IF NOT FOUND OR NOT public.has_company_role(a.company_id, ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  IF _from_partner_id = _to_partner_id THEN RAISE EXCEPTION 'Kaynak ve hedef cari farklı olmalı'; END IF;
  IF coalesce(_amount, 0) <= 0 THEN RAISE EXCEPTION 'Tutar sıfırdan büyük olmalı'; END IF;
  r := public.operation_begin(a.company_id, _operation_key, 'partner_transfer', jsonb_build_object('from', _from_partner_id, 'to', _to_partner_id, 'amount', round(_amount, 2), 'description', _description));
  IF r IS NOT NULL THEN RETURN r; END IF;
  -- lock both rows in id order to avoid deadlocks
  PERFORM 1 FROM public.business_partners WHERE id IN (_from_partner_id, _to_partner_id) ORDER BY id FOR UPDATE;
  SELECT * INTO b FROM public.business_partners WHERE id = _to_partner_id AND company_id = a.company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Hedef cari bulunamadı'; END IF;
  UPDATE public.business_partners SET balance = balance - round(_amount, 2) WHERE id = _from_partner_id;
  UPDATE public.business_partners SET balance = balance + round(_amount, 2) WHERE id = _to_partner_id;
  INSERT INTO public.partner_transfers(company_id, from_partner_id, to_partner_id, amount, transaction_date, description, operation_key, created_by)
    VALUES (a.company_id, _from_partner_id, _to_partner_id, round(_amount, 2), coalesce(_date, now()), _description, _operation_key, auth.uid()) RETURNING id INTO r;
  UPDATE public.operation_requests SET result_id = r WHERE company_id = a.company_id AND operation_key = _operation_key;
  INSERT INTO public.audit_events(company_id, actor_id, entity, entity_id, action, details)
    VALUES (a.company_id, auth.uid(), 'partner_transfers', r, 'virman', jsonb_build_object('from', a.name, 'to', b.name, 'amount', round(_amount, 2)));
  RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.partner_transfer(uuid, uuid, numeric, timestamptz, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_transfer(uuid, uuid, numeric, timestamptz, text, text) TO authenticated;

-- Platform roles (host panel)
CREATE TYPE public.app_role AS ENUM ('platform_admin');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_read ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

-- Tenant licenses
CREATE TABLE public.tenant_licenses (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id),
  plan text NOT NULL DEFAULT 'Başlangıç',
  max_products int NOT NULL DEFAULT 500,
  max_users int NOT NULL DEFAULT 3,
  modules text[] NOT NULL DEFAULT ARRAY['pos','documents','instruments','reports','staff','counts'],
  expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.tenant_licenses TO authenticated;
GRANT ALL ON public.tenant_licenses TO service_role;
ALTER TABLE public.tenant_licenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON public.tenant_licenses FOR SELECT TO authenticated USING (public.is_company_member(company_id) OR public.has_role(auth.uid(), 'platform_admin'));

INSERT INTO public.tenant_licenses(company_id) SELECT id FROM public.companies ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.company_default_license() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN INSERT INTO public.tenant_licenses(company_id) VALUES (NEW.id) ON CONFLICT DO NOTHING; RETURN NEW; END $$;
CREATE TRIGGER companies_default_license AFTER INSERT ON public.companies FOR EACH ROW EXECUTE FUNCTION public.company_default_license();

CREATE OR REPLACE FUNCTION public.enforce_license_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l public.tenant_licenses; c int;
BEGIN
  IF current_setting('noxstock.trusted_restore', true) = NEW.company_id::text THEN RETURN NEW; END IF;
  SELECT * INTO l FROM public.tenant_licenses WHERE company_id = NEW.company_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF l.expires_at IS NOT NULL AND l.expires_at < now() THEN RAISE EXCEPTION 'Lisans süresi doldu (%). Yenilemek için yöneticinizle iletişime geçin', to_char(l.expires_at, 'DD.MM.YYYY'); END IF;
  IF TG_TABLE_NAME = 'products' THEN
    SELECT count(*) INTO c FROM public.products WHERE company_id = NEW.company_id;
    IF c >= l.max_products THEN RAISE EXCEPTION 'Lisans ürün limiti doldu (% ürün)', l.max_products; END IF;
  ELSIF TG_TABLE_NAME = 'company_members' THEN
    SELECT count(*) INTO c FROM public.company_members WHERE company_id = NEW.company_id;
    IF c >= l.max_users THEN RAISE EXCEPTION 'Lisans kullanıcı limiti doldu (% kullanıcı)', l.max_users; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER products_license_quota BEFORE INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION public.enforce_license_quota();
CREATE TRIGGER members_license_quota BEFORE INSERT ON public.company_members FOR EACH ROW EXECUTE FUNCTION public.enforce_license_quota();

CREATE OR REPLACE FUNCTION public.platform_license_list() RETURNS TABLE(company_id uuid, company_name text, plan text, max_products int, max_users int, modules text[], expires_at timestamptz, product_count bigint, user_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  RETURN QUERY SELECT c.id, c.name, l.plan, l.max_products, l.max_users, l.modules, l.expires_at,
    (SELECT count(*) FROM public.products p WHERE p.company_id = c.id), (SELECT count(*) FROM public.company_members m WHERE m.company_id = c.id)
  FROM public.companies c JOIN public.tenant_licenses l ON l.company_id = c.id ORDER BY c.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.platform_license_update(_company_id uuid, _plan text, _max_products int, _max_users int, _modules text[], _expires_at timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  IF _max_products < 1 OR _max_users < 1 THEN RAISE EXCEPTION 'Limitler en az 1 olmalı'; END IF;
  UPDATE public.tenant_licenses SET plan = _plan, max_products = _max_products, max_users = _max_users, modules = coalesce(_modules, '{}'), expires_at = _expires_at, updated_at = now() WHERE company_id = _company_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Şirket bulunamadı'; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.platform_license_list() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.platform_license_update(uuid, text, int, int, text[], timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_license_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.platform_license_update(uuid, text, int, int, text[], timestamptz) TO authenticated;