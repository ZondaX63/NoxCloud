CREATE UNIQUE INDEX IF NOT EXISTS documents_company_opkey_uniq ON public.documents(company_id, operation_key) WHERE operation_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS documents_company_number_uniq ON public.documents(company_id, doc_number);

-- Belge kaydet (+ isteğe bağlı onayla): toplamlar sunucuda hesaplanır, stok ve cari bakiyesi atomik güncellenir.
CREATE OR REPLACE FUNCTION public.document_create(
  _company_id uuid, _type public.document_type, _business_partner_id uuid,
  _doc_date timestamptz, _due_date timestamptz, _description text,
  _items jsonb, _operation_key text, _approve boolean DEFAULT true)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _existing uuid; _doc_id uuid; _num text; _prefix text; _seq int;
  _it jsonb; _p public.products; _q numeric; _price numeric; _disc numeric; _vat numeric;
  _gross numeric; _net numeric; _linevat numeric;
  _subtotal numeric := 0; _disc_total numeric := 0; _vat_total numeric := 0;
  _stock_sign int; _bal_sign int; _mv public.stock_movement_type; _partner public.business_partners;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  IF NOT public.is_company_member(_company_id) THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
  IF _operation_key IS NULL OR length(_operation_key) < 8 THEN RAISE EXCEPTION 'İşlem anahtarı gerekli'; END IF;
  IF _type NOT IN ('sale_invoice','purchase_invoice','sales_return','purchase_return','sale_order','purchase_order','offer') THEN RAISE EXCEPTION 'Desteklenmeyen belge türü'; END IF;
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN RAISE EXCEPTION 'En az bir kalem gerekli'; END IF;

  PERFORM 1 FROM public.companies WHERE id = _company_id FOR UPDATE; -- numara ve mükerrer kontrolü için kilit
  SELECT id INTO _existing FROM public.documents WHERE company_id = _company_id AND operation_key = _operation_key;
  IF _existing IS NOT NULL THEN RETURN _existing; END IF;

  IF _business_partner_id IS NULL THEN RAISE EXCEPTION 'Cari seçilmeli'; END IF;
  SELECT * INTO _partner FROM public.business_partners WHERE id = _business_partner_id AND company_id = _company_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cari bulunamadı'; END IF;

  _prefix := CASE _type WHEN 'sale_invoice' THEN 'SF' WHEN 'purchase_invoice' THEN 'AF' WHEN 'sales_return' THEN 'SI'
    WHEN 'purchase_return' THEN 'AI' WHEN 'sale_order' THEN 'SS' WHEN 'purchase_order' THEN 'AS' ELSE 'TK' END;
  SELECT count(*) + 1 INTO _seq FROM public.documents WHERE company_id = _company_id AND type = _type;
  _num := _prefix || to_char(coalesce(_doc_date, now()), 'YYYY') || lpad(_seq::text, 6, '0');
  WHILE EXISTS (SELECT 1 FROM public.documents WHERE company_id = _company_id AND doc_number = _num) LOOP
    _seq := _seq + 1; _num := _prefix || to_char(coalesce(_doc_date, now()), 'YYYY') || lpad(_seq::text, 6, '0');
  END LOOP;

  INSERT INTO public.documents(company_id, business_partner_id, doc_number, type, status, currency, doc_date, due_date, description, operation_key, created_by)
  VALUES (_company_id, _business_partner_id, _num, _type, 'draft', 'TRY', coalesce(_doc_date, now()), _due_date, _description, _operation_key, auth.uid())
  RETURNING id INTO _doc_id;

  _stock_sign := CASE WHEN NOT _approve THEN 0 WHEN _type IN ('purchase_invoice','sales_return') THEN 1 WHEN _type IN ('sale_invoice','purchase_return') THEN -1 ELSE 0 END;
  _bal_sign := CASE WHEN NOT _approve THEN 0 WHEN _type IN ('sale_invoice','purchase_return') THEN 1 WHEN _type IN ('purchase_invoice','sales_return') THEN -1 ELSE 0 END;
  _mv := CASE _type WHEN 'purchase_invoice' THEN 'purchase_invoice'::public.stock_movement_type WHEN 'sale_invoice' THEN 'sales_invoice'::public.stock_movement_type ELSE 'return'::public.stock_movement_type END;

  FOR _it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _q := (_it->>'quantity')::numeric; _price := coalesce((_it->>'unit_price')::numeric, 0);
    _disc := coalesce((_it->>'discount_rate')::numeric, 0); _vat := coalesce((_it->>'vat_rate')::numeric, 0);
    IF _q IS NULL OR _q <= 0 THEN RAISE EXCEPTION 'Miktar sıfırdan büyük olmalı'; END IF;
    IF _price < 0 OR _disc < 0 OR _disc > 100 OR _vat < 0 OR _vat > 100 THEN RAISE EXCEPTION 'Geçersiz fiyat/iskonto/KDV'; END IF;
    SELECT * INTO _p FROM public.products WHERE id = (_it->>'product_id')::uuid AND company_id = _company_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Ürün bulunamadı'; END IF;

    _gross := round(_q * _price, 2); _net := round(_gross * (1 - _disc / 100), 2); _linevat := round(_net * _vat / 100, 2);
    _subtotal := _subtotal + _gross; _disc_total := _disc_total + (_gross - _net); _vat_total := _vat_total + _linevat;

    INSERT INTO public.document_items(company_id, document_id, product_id, quantity, unit_price, vat_rate, discount_rate, total, product_name_snapshot, product_sku_snapshot, product_unit_snapshot)
    VALUES (_company_id, _doc_id, _p.id, _q, _price, _vat, _disc, _net + _linevat, _p.name, _p.sku, _p.unit);

    IF _stock_sign <> 0 THEN
      IF _p.quantity + _stock_sign * _q < 0 THEN RAISE EXCEPTION 'Yetersiz stok: % (mevcut: %)', _p.name, _p.quantity; END IF;
      UPDATE public.products SET quantity = quantity + _stock_sign * _q WHERE id = _p.id;
      INSERT INTO public.stock_movements(company_id, product_id, document_id, type, quantity, balance_after, description, operation_key, created_by)
      VALUES (_company_id, _p.id, _doc_id, _mv, _stock_sign * _q, _p.quantity + _stock_sign * _q, _num, _operation_key || ':' || _p.id, auth.uid());
    END IF;
  END LOOP;

  UPDATE public.documents SET subtotal = _subtotal, discount_total = _disc_total, vat_total = _vat_total,
    grand_total = _subtotal - _disc_total + _vat_total,
    status = CASE WHEN _approve THEN 'approved'::public.document_status ELSE 'draft'::public.document_status END
  WHERE id = _doc_id;

  IF _bal_sign <> 0 THEN
    UPDATE public.business_partners SET balance = balance + _bal_sign * (_subtotal - _disc_total + _vat_total) WHERE id = _business_partner_id;
  END IF;
  RETURN _doc_id;
END $$;

-- Onaylı belgeyi iptal: stok ve cari etkisini geri alır.
CREATE OR REPLACE FUNCTION public.document_cancel(_document_id uuid, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _d public.documents; _m record; _bal_sign int; _p public.products;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  SELECT * INTO _d FROM public.documents WHERE id = _document_id FOR UPDATE;
  IF NOT FOUND OR NOT public.has_company_role(_d.company_id, ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'Belge bulunamadı veya yetkiniz yok'; END IF;
  IF _d.status = 'cancelled' THEN RETURN; END IF;

  IF _d.status <> 'draft' THEN
    FOR _m IN SELECT * FROM public.stock_movements WHERE document_id = _d.id AND type <> 'reversal' ORDER BY product_id LOOP
      SELECT * INTO _p FROM public.products WHERE id = _m.product_id FOR UPDATE;
      IF _p.quantity - _m.quantity < 0 THEN RAISE EXCEPTION 'İptal stoku eksiye düşürür: %', _p.name; END IF;
      UPDATE public.products SET quantity = quantity - _m.quantity WHERE id = _p.id;
      INSERT INTO public.stock_movements(company_id, product_id, document_id, type, quantity, balance_after, description, created_by)
      VALUES (_d.company_id, _p.id, _d.id, 'reversal', -_m.quantity, _p.quantity - _m.quantity, 'İptal: ' || _d.doc_number, auth.uid());
    END LOOP;
    _bal_sign := CASE WHEN _d.type IN ('sale_invoice','purchase_return') THEN 1 WHEN _d.type IN ('purchase_invoice','sales_return') THEN -1 ELSE 0 END;
    IF _bal_sign <> 0 AND _d.business_partner_id IS NOT NULL THEN
      UPDATE public.business_partners SET balance = balance - _bal_sign * _d.grand_total WHERE id = _d.business_partner_id;
    END IF;
  END IF;
  UPDATE public.documents SET status = 'cancelled', description = trim(coalesce(description, '') || ' [İptal: ' || coalesce(_reason, '') || ']') WHERE id = _d.id;
END $$;

REVOKE ALL ON FUNCTION public.document_create(uuid, public.document_type, uuid, timestamptz, timestamptz, text, jsonb, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.document_cancel(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.document_create(uuid, public.document_type, uuid, timestamptz, timestamptz, text, jsonb, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.document_cancel(uuid, text) TO authenticated;