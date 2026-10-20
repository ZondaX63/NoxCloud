
-- ===== Enums =====
CREATE TYPE public.company_role AS ENUM ('owner','admin','member');
CREATE TYPE public.partner_type AS ENUM ('customer','supplier','both');
CREATE TYPE public.account_type AS ENUM ('cash','bank','credit_card','other');
CREATE TYPE public.account_tx_type AS ENUM ('opening','income','expense','transfer_in','transfer_out','collection','payment','reversal');
CREATE TYPE public.account_tx_status AS ENUM ('active','cancelled');
CREATE TYPE public.document_type AS ENUM ('sale_invoice','purchase_invoice','sale_order','purchase_order','offer','collection','payment','pos_sale','sales_return','purchase_return');
CREATE TYPE public.document_status AS ENUM ('draft','sent','approved','rejected','cancelled','paid','completed','partially_paid');
CREATE TYPE public.stock_movement_type AS ENUM ('manual_in','manual_out','adjustment','purchase_invoice','sales_invoice','pos_sale','return','reversal','inventory_count');

-- ===== Tenants =====
CREATE TABLE public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  tax_number text,
  tax_office text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.companies TO authenticated;
GRANT ALL ON public.companies TO service_role;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.company_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role public.company_role NOT NULL DEFAULT 'member',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, user_id)
);
CREATE INDEX ON public.company_members(user_id);
GRANT SELECT ON public.company_members TO authenticated;
GRANT ALL ON public.company_members TO service_role;
ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_company_member(_company_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = _company_id AND user_id = auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.has_company_role(_company_id uuid, _roles public.company_role[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = _company_id AND user_id = auth.uid() AND role = ANY(_roles))
$$;

CREATE POLICY "members read company" ON public.companies FOR SELECT TO authenticated USING (public.is_company_member(id));
CREATE POLICY "admins update company" ON public.companies FOR UPDATE TO authenticated
  USING (public.has_company_role(id, ARRAY['owner','admin']::public.company_role[]))
  WITH CHECK (public.has_company_role(id, ARRAY['owner','admin']::public.company_role[]));
CREATE POLICY "members read memberships" ON public.company_members FOR SELECT TO authenticated USING (public.is_company_member(company_id));

CREATE OR REPLACE FUNCTION public.create_company(_name text, _tax_number text DEFAULT NULL, _tax_office text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  INSERT INTO public.companies(name, tax_number, tax_office, created_by) VALUES (trim(_name), _tax_number, _tax_office, auth.uid()) RETURNING id INTO _id;
  INSERT INTO public.company_members(company_id, user_id, role) VALUES (_id, auth.uid(), 'owner');
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.create_company(text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_company(text,text,text) TO authenticated;

-- updated_at helper
CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- ===== Products =====
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sku text NOT NULL,
  barcode text,
  name text NOT NULL,
  description text,
  brand text,
  unit text NOT NULL DEFAULT 'Adet',
  vat_rate numeric(5,2) NOT NULL DEFAULT 20 CHECK (vat_rate >= 0 AND vat_rate <= 100),
  purchase_price numeric(18,4) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  sale_price numeric(18,4) NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
  currency text NOT NULL DEFAULT 'TRY',
  quantity numeric(18,4) NOT NULL DEFAULT 0,
  critical_stock_level numeric(18,4) NOT NULL DEFAULT 0 CHECK (critical_stock_level >= 0),
  shelf_location text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, sku)
);
CREATE UNIQUE INDEX products_company_barcode_uq ON public.products(company_id, barcode) WHERE barcode IS NOT NULL AND barcode <> '';
CREATE TRIGGER products_touch BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
GRANT SELECT, DELETE ON public.products TO authenticated;
GRANT INSERT (company_id, sku, barcode, name, description, brand, unit, vat_rate, purchase_price, sale_price, currency, critical_stock_level, shelf_location, is_active) ON public.products TO authenticated;
GRANT UPDATE (sku, barcode, name, description, brand, unit, vat_rate, purchase_price, sale_price, currency, critical_stock_level, shelf_location, is_active) ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant select" ON public.products FOR SELECT TO authenticated USING (public.is_company_member(company_id));
CREATE POLICY "tenant insert" ON public.products FOR INSERT TO authenticated WITH CHECK (public.is_company_member(company_id));
CREATE POLICY "tenant update" ON public.products FOR UPDATE TO authenticated USING (public.is_company_member(company_id)) WITH CHECK (public.is_company_member(company_id));
CREATE POLICY "tenant delete" ON public.products FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','admin']::public.company_role[]));

CREATE TABLE public.product_oem_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (length(trim(code)) > 0),
  normalized_code text GENERATED ALWAYS AS (upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g'))) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, code)
);
CREATE INDEX ON public.product_oem_codes(company_id, normalized_code);
GRANT SELECT, DELETE ON public.product_oem_codes TO authenticated;
GRANT INSERT (company_id, product_id, code) ON public.product_oem_codes TO authenticated;
GRANT ALL ON public.product_oem_codes TO service_role;
ALTER TABLE public.product_oem_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant select" ON public.product_oem_codes FOR SELECT TO authenticated USING (public.is_company_member(company_id));
CREATE POLICY "tenant insert" ON public.product_oem_codes FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id) AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.company_id = product_oem_codes.company_id));
CREATE POLICY "tenant delete" ON public.product_oem_codes FOR DELETE TO authenticated USING (public.is_company_member(company_id));

-- ===== Business partners =====
CREATE TABLE public.business_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  type public.partner_type NOT NULL DEFAULT 'customer',
  email text,
  phone text,
  address text,
  tax_number text,
  tax_office text,
  balance numeric(18,2) NOT NULL DEFAULT 0,
  credit_limit numeric(18,2) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
  currency text NOT NULL DEFAULT 'TRY',
  discount1 numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount1 BETWEEN 0 AND 100),
  discount2 numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount2 BETWEEN 0 AND 100),
  discount3 numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount3 BETWEEN 0 AND 100),
  discount4 numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount4 BETWEEN 0 AND 100),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.business_partners(company_id, type);
CREATE TRIGGER partners_touch BEFORE UPDATE ON public.business_partners FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
GRANT SELECT, DELETE ON public.business_partners TO authenticated;
GRANT INSERT (company_id, name, type, email, phone, address, tax_number, tax_office, credit_limit, currency, discount1, discount2, discount3, discount4, is_active) ON public.business_partners TO authenticated;
GRANT UPDATE (name, type, email, phone, address, tax_number, tax_office, credit_limit, currency, discount1, discount2, discount3, discount4, is_active) ON public.business_partners TO authenticated;
GRANT ALL ON public.business_partners TO service_role;
ALTER TABLE public.business_partners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant select" ON public.business_partners FOR SELECT TO authenticated USING (public.is_company_member(company_id));
CREATE POLICY "tenant insert" ON public.business_partners FOR INSERT TO authenticated WITH CHECK (public.is_company_member(company_id));
CREATE POLICY "tenant update" ON public.business_partners FOR UPDATE TO authenticated USING (public.is_company_member(company_id)) WITH CHECK (public.is_company_member(company_id));
CREATE POLICY "tenant delete" ON public.business_partners FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','admin']::public.company_role[]));

-- ===== Accounts (kasa / banka / kart) =====
CREATE TABLE public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  type public.account_type NOT NULL DEFAULT 'cash',
  currency text NOT NULL DEFAULT 'TRY',
  balance numeric(18,2) NOT NULL DEFAULT 0,
  allow_negative boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);
CREATE TRIGGER accounts_touch BEFORE UPDATE ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
GRANT SELECT ON public.accounts TO authenticated;
GRANT INSERT (company_id, name, type, currency, allow_negative, is_active) ON public.accounts TO authenticated;
GRANT UPDATE (name, allow_negative, is_active) ON public.accounts TO authenticated;
GRANT ALL ON public.accounts TO service_role;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant select" ON public.accounts FOR SELECT TO authenticated USING (public.is_company_member(company_id));
CREATE POLICY "tenant insert" ON public.accounts FOR INSERT TO authenticated WITH CHECK (public.has_company_role(company_id, ARRAY['owner','admin']::public.company_role[]));
CREATE POLICY "tenant update" ON public.accounts FOR UPDATE TO authenticated
  USING (public.has_company_role(company_id, ARRAY['owner','admin']::public.company_role[]))
  WITH CHECK (public.has_company_role(company_id, ARRAY['owner','admin']::public.company_role[]));

-- ===== Documents =====
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  business_partner_id uuid REFERENCES public.business_partners(id) ON DELETE RESTRICT,
  source_document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  doc_number text NOT NULL,
  type public.document_type NOT NULL,
  status public.document_status NOT NULL DEFAULT 'draft',
  subtotal numeric(18,2) NOT NULL DEFAULT 0,
  vat_total numeric(18,2) NOT NULL DEFAULT 0,
  discount_total numeric(18,2) NOT NULL DEFAULT 0,
  grand_total numeric(18,2) NOT NULL DEFAULT 0,
  paid_amount numeric(18,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'TRY',
  exchange_rate numeric(18,6) NOT NULL DEFAULT 1,
  doc_date timestamptz NOT NULL DEFAULT now(),
  due_date timestamptz,
  description text,
  operation_key text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, doc_number)
);
CREATE UNIQUE INDEX documents_opkey_uq ON public.documents(company_id, operation_key) WHERE operation_key IS NOT NULL;
CREATE TRIGGER documents_touch BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT ALL ON public.documents TO service_role;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant select" ON public.documents FOR SELECT TO authenticated USING (public.is_company_member(company_id));
CREATE POLICY "tenant insert" ON public.documents FOR INSERT TO authenticated WITH CHECK (public.is_company_member(company_id) AND status = 'draft');
CREATE POLICY "tenant update drafts" ON public.documents FOR UPDATE TO authenticated USING (public.is_company_member(company_id) AND status = 'draft') WITH CHECK (public.is_company_member(company_id) AND status = 'draft');
CREATE POLICY "tenant delete drafts" ON public.documents FOR DELETE TO authenticated USING (public.is_company_member(company_id) AND status = 'draft');

CREATE TABLE public.document_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity numeric(18,4) NOT NULL CHECK (quantity > 0),
  unit_price numeric(18,4) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  vat_rate numeric(5,2) NOT NULL DEFAULT 20,
  discount_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_rate BETWEEN 0 AND 100),
  total numeric(18,2) NOT NULL DEFAULT 0,
  product_name_snapshot text,
  product_sku_snapshot text,
  product_unit_snapshot text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.document_items(document_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_items TO authenticated;
GRANT ALL ON public.document_items TO service_role;
ALTER TABLE public.document_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant select" ON public.document_items FOR SELECT TO authenticated USING (public.is_company_member(company_id));
CREATE POLICY "tenant write drafts" ON public.document_items FOR ALL TO authenticated
  USING (public.is_company_member(company_id) AND EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_id AND d.company_id = document_items.company_id AND d.status = 'draft'))
  WITH CHECK (public.is_company_member(company_id) AND EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_id AND d.company_id = document_items.company_id AND d.status = 'draft'));

-- ===== Account transactions (write only via functions) =====
CREATE TABLE public.account_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  business_partner_id uuid REFERENCES public.business_partners(id) ON DELETE SET NULL,
  type public.account_tx_type NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'TRY',
  transaction_date timestamptz NOT NULL DEFAULT now(),
  description text,
  operation_key text,
  status public.account_tx_status NOT NULL DEFAULT 'active',
  related_account_id uuid REFERENCES public.accounts(id),
  transfer_group_id uuid,
  reversal_of_transaction_id uuid REFERENCES public.account_transactions(id),
  balance_after numeric(18,2),
  cancelled_at timestamptz,
  cancelled_by uuid,
  cancellation_reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.account_transactions(company_id, transaction_date DESC);
CREATE INDEX ON public.account_transactions(account_id, transaction_date DESC);
CREATE UNIQUE INDEX account_tx_opkey_uq ON public.account_transactions(company_id, operation_key, account_id) WHERE operation_key IS NOT NULL;
GRANT SELECT ON public.account_transactions TO authenticated;
GRANT ALL ON public.account_transactions TO service_role;
ALTER TABLE public.account_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant select" ON public.account_transactions FOR SELECT TO authenticated USING (public.is_company_member(company_id));

-- ===== Stock movements (write only via functions) =====
CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  type public.stock_movement_type NOT NULL,
  quantity numeric(18,4) NOT NULL CHECK (quantity <> 0),
  balance_after numeric(18,4) NOT NULL,
  movement_date timestamptz NOT NULL DEFAULT now(),
  description text,
  operation_key text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.stock_movements(company_id, movement_date DESC);
CREATE INDEX ON public.stock_movements(product_id, movement_date DESC);
CREATE UNIQUE INDEX stock_mv_opkey_uq ON public.stock_movements(company_id, operation_key) WHERE operation_key IS NOT NULL;
GRANT SELECT ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant select" ON public.stock_movements FOR SELECT TO authenticated USING (public.is_company_member(company_id));

-- ===== Safe money operations =====
CREATE OR REPLACE FUNCTION public.account_post(
  _account_id uuid, _type public.account_tx_type, _amount numeric, _description text, _operation_key text,
  _transaction_date timestamptz DEFAULT now(), _business_partner_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _acc public.accounts; _existing uuid; _sign int; _new numeric; _id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'Tutar sıfırdan büyük olmalı'; END IF;
  IF _type NOT IN ('opening','income','expense','collection','payment') THEN RAISE EXCEPTION 'Geçersiz işlem türü'; END IF;
  IF _operation_key IS NULL OR length(_operation_key) < 8 THEN RAISE EXCEPTION 'İşlem anahtarı gerekli'; END IF;

  SELECT * INTO _acc FROM public.accounts WHERE id = _account_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_company_member(_acc.company_id) THEN RAISE EXCEPTION 'Hesap bulunamadı'; END IF;
  IF NOT _acc.is_active THEN RAISE EXCEPTION 'Hesap pasif'; END IF;

  SELECT id INTO _existing FROM public.account_transactions WHERE company_id = _acc.company_id AND operation_key = _operation_key AND account_id = _account_id;
  IF _existing IS NOT NULL THEN RETURN _existing; END IF; -- mükerrer kayıt: aynı sonucu döndür

  IF _type = 'opening' AND EXISTS (SELECT 1 FROM public.account_transactions WHERE account_id = _account_id AND type = 'opening' AND status = 'active') THEN
    RAISE EXCEPTION 'Bu hesabın açılış bakiyesi zaten var';
  END IF;
  IF _business_partner_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.business_partners WHERE id = _business_partner_id AND company_id = _acc.company_id) THEN
    RAISE EXCEPTION 'Cari bulunamadı';
  END IF;

  _sign := CASE WHEN _type IN ('opening','income','collection') THEN 1 ELSE -1 END;
  _new := _acc.balance + _sign * _amount;
  IF _new < 0 AND NOT _acc.allow_negative THEN RAISE EXCEPTION 'Yetersiz bakiye (mevcut: %)', _acc.balance; END IF;

  UPDATE public.accounts SET balance = _new WHERE id = _account_id;
  INSERT INTO public.account_transactions(company_id, account_id, business_partner_id, type, amount, currency, transaction_date, description, operation_key, balance_after, created_by)
  VALUES (_acc.company_id, _account_id, _business_partner_id, _type, _amount, _acc.currency, coalesce(_transaction_date, now()), _description, _operation_key, _new, auth.uid())
  RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.account_transfer(
  _from_account_id uuid, _to_account_id uuid, _amount numeric, _description text, _operation_key text, _transaction_date timestamptz DEFAULT now()
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _from public.accounts; _to public.accounts; _group uuid; _existing uuid; _out_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'Tutar sıfırdan büyük olmalı'; END IF;
  IF _from_account_id = _to_account_id THEN RAISE EXCEPTION 'Aynı hesaba virman yapılamaz'; END IF;
  IF _operation_key IS NULL OR length(_operation_key) < 8 THEN RAISE EXCEPTION 'İşlem anahtarı gerekli'; END IF;

  -- deterministik kilit sırası (deadlock önleme)
  PERFORM 1 FROM public.accounts WHERE id IN (_from_account_id, _to_account_id) ORDER BY id FOR UPDATE;
  SELECT * INTO _from FROM public.accounts WHERE id = _from_account_id;
  SELECT * INTO _to FROM public.accounts WHERE id = _to_account_id;
  IF _from.id IS NULL OR _to.id IS NULL OR _from.company_id <> _to.company_id OR NOT public.is_company_member(_from.company_id) THEN
    RAISE EXCEPTION 'Hesap bulunamadı';
  END IF;
  IF NOT _from.is_active OR NOT _to.is_active THEN RAISE EXCEPTION 'Hesap pasif'; END IF;
  IF _from.currency <> _to.currency THEN RAISE EXCEPTION 'Farklı para birimli hesaplar arasında virman desteklenmiyor'; END IF;

  SELECT id INTO _existing FROM public.account_transactions WHERE company_id = _from.company_id AND operation_key = _operation_key AND account_id = _from_account_id;
  IF _existing IS NOT NULL THEN RETURN _existing; END IF;

  IF _from.balance - _amount < 0 AND NOT _from.allow_negative THEN RAISE EXCEPTION 'Yetersiz bakiye (mevcut: %)', _from.balance; END IF;

  _group := gen_random_uuid();
  UPDATE public.accounts SET balance = balance - _amount WHERE id = _from.id;
  UPDATE public.accounts SET balance = balance + _amount WHERE id = _to.id;
  INSERT INTO public.account_transactions(company_id, account_id, type, amount, currency, transaction_date, description, operation_key, related_account_id, transfer_group_id, balance_after, created_by)
  VALUES (_from.company_id, _from.id, 'transfer_out', _amount, _from.currency, coalesce(_transaction_date, now()), _description, _operation_key, _to.id, _group, _from.balance - _amount, auth.uid())
  RETURNING id INTO _out_id;
  INSERT INTO public.account_transactions(company_id, account_id, type, amount, currency, transaction_date, description, operation_key, related_account_id, transfer_group_id, balance_after, created_by)
  VALUES (_from.company_id, _to.id, 'transfer_in', _amount, _to.currency, coalesce(_transaction_date, now()), _description, _operation_key, _from.id, _group, _to.balance + _amount, auth.uid());
  RETURN _out_id;
END $$;

CREATE OR REPLACE FUNCTION public.account_cancel_transaction(_transaction_id uuid, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _tx public.account_transactions; _r record; _sign int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  SELECT * INTO _tx FROM public.account_transactions WHERE id = _transaction_id;
  IF NOT FOUND OR NOT public.has_company_role(_tx.company_id, ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'İşlem bulunamadı veya yetkiniz yok'; END IF;
  IF _tx.status = 'cancelled' THEN RETURN; END IF;

  PERFORM 1 FROM public.accounts WHERE id IN (SELECT account_id FROM public.account_transactions WHERE id = _tx.id OR (_tx.transfer_group_id IS NOT NULL AND transfer_group_id = _tx.transfer_group_id)) ORDER BY id FOR UPDATE;

  FOR _r IN SELECT * FROM public.account_transactions WHERE (id = _tx.id OR (_tx.transfer_group_id IS NOT NULL AND transfer_group_id = _tx.transfer_group_id)) AND status = 'active' LOOP
    _sign := CASE WHEN _r.type IN ('opening','income','collection','transfer_in') THEN 1 ELSE -1 END;
    UPDATE public.accounts SET balance = balance - _sign * _r.amount WHERE id = _r.account_id;
    UPDATE public.account_transactions SET status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancellation_reason = _reason WHERE id = _r.id;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.stock_adjust(
  _product_id uuid, _type public.stock_movement_type, _quantity numeric, _description text, _operation_key text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _p public.products; _delta numeric; _existing uuid; _id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  IF _type NOT IN ('manual_in','manual_out','adjustment','inventory_count') THEN RAISE EXCEPTION 'Geçersiz hareket türü'; END IF;
  IF _operation_key IS NULL OR length(_operation_key) < 8 THEN RAISE EXCEPTION 'İşlem anahtarı gerekli'; END IF;
  SELECT * INTO _p FROM public.products WHERE id = _product_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_company_member(_p.company_id) THEN RAISE EXCEPTION 'Ürün bulunamadı'; END IF;
  SELECT id INTO _existing FROM public.stock_movements WHERE company_id = _p.company_id AND operation_key = _operation_key;
  IF _existing IS NOT NULL THEN RETURN _existing; END IF;

  _delta := CASE
    WHEN _type = 'manual_in' THEN abs(_quantity)
    WHEN _type = 'manual_out' THEN -abs(_quantity)
    WHEN _type = 'inventory_count' THEN _quantity - _p.quantity
    ELSE _quantity END;
  IF _delta = 0 THEN RAISE EXCEPTION 'Miktar değişmiyor'; END IF;
  IF _p.quantity + _delta < 0 THEN RAISE EXCEPTION 'Stok eksiye düşemez (mevcut: %)', _p.quantity; END IF;

  UPDATE public.products SET quantity = quantity + _delta WHERE id = _p.id;
  INSERT INTO public.stock_movements(company_id, product_id, type, quantity, balance_after, description, operation_key, created_by)
  VALUES (_p.company_id, _p.id, _type, _delta, _p.quantity + _delta, _description, _operation_key, auth.uid())
  RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.search_products(_company_id uuid, _q text)
RETURNS SETOF public.products LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT p.* FROM public.products p
  WHERE p.company_id = _company_id
    AND (coalesce(trim(_q), '') = ''
      OR p.name ILIKE '%' || _q || '%' OR p.sku ILIKE '%' || _q || '%' OR p.barcode = trim(_q)
      OR EXISTS (SELECT 1 FROM public.product_oem_codes o WHERE o.product_id = p.id
                 AND o.normalized_code LIKE '%' || upper(regexp_replace(_q, '[^A-Za-z0-9]', '', 'g')) || '%'
                 AND length(regexp_replace(_q, '[^A-Za-z0-9]', '', 'g')) > 0))
  ORDER BY p.name LIMIT 200
$$;

REVOKE ALL ON FUNCTION public.account_post(uuid, public.account_tx_type, numeric, text, text, timestamptz, uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.account_transfer(uuid, uuid, numeric, text, text, timestamptz) FROM public, anon;
REVOKE ALL ON FUNCTION public.account_cancel_transaction(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.stock_adjust(uuid, public.stock_movement_type, numeric, text, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.search_products(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.account_post(uuid, public.account_tx_type, numeric, text, text, timestamptz, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.account_transfer(uuid, uuid, numeric, text, text, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.account_cancel_transaction(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.stock_adjust(uuid, public.stock_movement_type, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_products(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.is_company_member(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.has_company_role(uuid, public.company_role[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_company_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_company_role(uuid, public.company_role[]) TO authenticated;
