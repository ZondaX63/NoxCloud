CREATE TABLE public.company_member_permissions (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  permissions text[] NOT NULL DEFAULT '{}',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, user_id)
);
GRANT SELECT ON public.company_member_permissions TO authenticated;
GRANT ALL ON public.company_member_permissions TO service_role;
ALTER TABLE public.company_member_permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_or_manager_read ON public.company_member_permissions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_company_role(company_id, ARRAY['owner','admin']::public.company_role[]));

CREATE OR REPLACE FUNCTION public.permission_catalog() RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['pos.sell','documents.view','documents.create','documents.cancel','payments.manage','cash.manage','cash.cancel','instruments.manage','reports.view','staff.manage','counts.post','products.edit','partners.edit','partners.opening','partners.transfer','members.view','settings.manage']
$$;

CREATE OR REPLACE FUNCTION public.default_role_permissions(_role public.company_role) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _role = 'member' THEN ARRAY['pos.sell','documents.view','documents.create','payments.manage','counts.post','products.edit','partners.edit']
  ELSE public.permission_catalog() END
$$;

CREATE OR REPLACE FUNCTION public.member_permissions(_company_id uuid, _user_id uuid) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN m.role = 'owner' OR m.is_platform_guest THEN public.permission_catalog()
    ELSE coalesce((SELECT p.permissions FROM public.company_member_permissions p WHERE p.company_id = m.company_id AND p.user_id = m.user_id), public.default_role_permissions(m.role)) END
  FROM public.company_members m WHERE m.company_id = _company_id AND m.user_id = _user_id
$$;

CREATE OR REPLACE FUNCTION public.has_company_permission(_company_id uuid, _permission text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(_permission = ANY(public.member_permissions(_company_id, auth.uid())), false)
$$;

CREATE OR REPLACE FUNCTION public.my_company_permissions(_company_id uuid) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(public.member_permissions(_company_id, auth.uid()), '{}'::text[])
$$;

CREATE OR REPLACE FUNCTION public.company_member_permissions_list(_company_id uuid) RETURNS TABLE(user_id uuid, permissions text[], customized boolean) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_company_permission(_company_id, 'members.view') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  RETURN QUERY SELECT m.user_id, public.member_permissions(_company_id, m.user_id),
    EXISTS (SELECT 1 FROM public.company_member_permissions p WHERE p.company_id = _company_id AND p.user_id = m.user_id)
  FROM public.company_members m WHERE m.company_id = _company_id AND NOT m.is_platform_guest;
END $$;

-- _permissions NULL = role defaults
CREATE OR REPLACE FUNCTION public.company_member_permissions_set(_company_id uuid, _user_id uuid, _permissions text[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target public.company_role; me public.company_role;
BEGIN
  SELECT role INTO me FROM public.company_members WHERE company_id = _company_id AND user_id = auth.uid();
  SELECT role INTO target FROM public.company_members WHERE company_id = _company_id AND user_id = _user_id AND NOT is_platform_guest;
  IF target IS NULL THEN RAISE EXCEPTION 'Kullanıcı bulunamadı'; END IF;
  IF target = 'owner' THEN RAISE EXCEPTION 'Şirket sahibinin yetkileri değiştirilemez'; END IF;
  IF me IS DISTINCT FROM 'owner' AND NOT (me = 'admin' AND target = 'member') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  IF _permissions IS NOT NULL AND NOT (_permissions <@ public.permission_catalog()) THEN RAISE EXCEPTION 'Geçersiz yetki'; END IF;
  IF _permissions IS NULL THEN
    DELETE FROM public.company_member_permissions WHERE company_id = _company_id AND user_id = _user_id;
  ELSE
    INSERT INTO public.company_member_permissions(company_id, user_id, permissions, updated_by) VALUES (_company_id, _user_id, (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(_permissions) x), auth.uid())
    ON CONFLICT (company_id, user_id) DO UPDATE SET permissions = EXCLUDED.permissions, updated_by = auth.uid(), updated_at = now();
  END IF;
  INSERT INTO public.audit_events(company_id, actor_id, entity, entity_id, action, details)
    VALUES (_company_id, auth.uid(), 'permissions', _user_id, 'yetki_guncelle', jsonb_build_object('permissions', _permissions));
END $$;

-- Swap role checks inside sensitive RPCs for permission checks
DO $$
DECLARE r record; def text; perm text;
BEGIN
  FOR r IN SELECT p.oid, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN ('account_cancel_transaction','document_cancel','instrument_action','inventory_count_post','partner_opening_post','partner_transfer','profit_report')
  LOOP
    perm := CASE r.proname WHEN 'account_cancel_transaction' THEN 'cash.cancel' WHEN 'document_cancel' THEN 'documents.cancel' WHEN 'instrument_action' THEN 'instruments.manage'
      WHEN 'inventory_count_post' THEN 'counts.post' WHEN 'partner_opening_post' THEN 'partners.opening' WHEN 'partner_transfer' THEN 'partners.transfer' ELSE 'reports.view' END;
    def := pg_get_functiondef(r.oid);
    def := regexp_replace(def, 'public\.has_company_role\(\s*([^,()]+?)\s*,\s*ARRAY\[[^\]]*\]::public\.company_role\[\]\s*\)', 'public.has_company_permission(\1,''' || perm || ''')', 'g');
    EXECUTE def;
  END LOOP;
END $$;

-- Employees: permission-based
DROP POLICY IF EXISTS manager_read ON public.employees;
DROP POLICY IF EXISTS manager_insert ON public.employees;
DROP POLICY IF EXISTS manager_update ON public.employees;
CREATE POLICY staff_read ON public.employees FOR SELECT TO authenticated USING (public.has_company_permission(company_id, 'staff.manage'));
CREATE POLICY staff_insert ON public.employees FOR INSERT TO authenticated WITH CHECK (public.has_company_permission(company_id, 'staff.manage'));
CREATE POLICY staff_update ON public.employees FOR UPDATE TO authenticated USING (public.has_company_permission(company_id, 'staff.manage')) WITH CHECK (public.has_company_permission(company_id, 'staff.manage'));

-- Action guards
CREATE OR REPLACE FUNCTION public.enforce_action_permission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE perm text;
BEGIN
  IF auth.uid() IS NULL OR current_setting('noxstock.trusted_restore', true) = NEW.company_id::text THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'documents' THEN
    perm := CASE WHEN NEW.type = 'pos_sale' THEN 'pos.sell' WHEN NEW.type IN ('collection','payment') THEN 'payments.manage' ELSE 'documents.create' END;
  ELSIF TG_TABLE_NAME = 'account_transactions' THEN
    IF NEW.document_id IS NOT NULL OR NEW.type NOT IN ('income','expense','transfer_in','transfer_out','opening') THEN RETURN NEW; END IF;
    perm := 'cash.manage';
  ELSIF TG_TABLE_NAME = 'payment_instruments' THEN perm := 'instruments.manage';
  ELSIF TG_TABLE_NAME = 'products' THEN
    IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - 'quantity' - 'updated_at') = (to_jsonb(OLD) - 'quantity' - 'updated_at') THEN RETURN NEW; END IF;
    perm := 'products.edit';
  ELSIF TG_TABLE_NAME = 'business_partners' THEN
    IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - 'balance' - 'updated_at') = (to_jsonb(OLD) - 'balance' - 'updated_at') THEN RETURN NEW; END IF;
    perm := 'partners.edit';
  ELSE RETURN NEW; END IF;
  IF NOT public.has_company_permission(NEW.company_id, perm) THEN RAISE EXCEPTION 'Bu işlem için yetkiniz yok (%)', perm; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER documents_permission BEFORE INSERT ON public.documents FOR EACH ROW EXECUTE FUNCTION public.enforce_action_permission();
CREATE TRIGGER account_tx_permission BEFORE INSERT ON public.account_transactions FOR EACH ROW EXECUTE FUNCTION public.enforce_action_permission();
CREATE TRIGGER instruments_permission BEFORE INSERT ON public.payment_instruments FOR EACH ROW EXECUTE FUNCTION public.enforce_action_permission();
CREATE TRIGGER products_permission BEFORE INSERT OR UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.enforce_action_permission();
CREATE TRIGGER partners_permission BEFORE INSERT OR UPDATE ON public.business_partners FOR EACH ROW EXECUTE FUNCTION public.enforce_action_permission();

DROP FUNCTION IF EXISTS public.company_member_list(uuid);
CREATE FUNCTION public.company_member_list(_company_id uuid) RETURNS TABLE(id uuid,user_id uuid,email text,role public.company_role) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.has_company_permission(_company_id,'members.view') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 RETURN QUERY SELECT m.id,m.user_id,u.email::text,m.role FROM public.company_members m JOIN auth.users u ON u.id=m.user_id WHERE m.company_id=_company_id AND NOT m.is_platform_guest ORDER BY m.created_at;
END $$;
GRANT EXECUTE ON FUNCTION public.company_member_list(uuid) TO authenticated;