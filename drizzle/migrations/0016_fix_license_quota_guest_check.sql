CREATE OR REPLACE FUNCTION public.enforce_license_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l public.tenant_licenses; c int;
BEGIN
  IF current_setting('noxstock.trusted_restore', true) = NEW.company_id::text THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'company_members' THEN
    IF (to_jsonb(NEW)->>'is_platform_guest')::boolean THEN RETURN NEW; END IF;
  END IF;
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