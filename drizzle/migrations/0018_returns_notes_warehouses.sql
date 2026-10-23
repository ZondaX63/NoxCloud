-- Faturaya bağlı iade (kısmi)
CREATE OR REPLACE FUNCTION public.document_return_create(_source_id uuid, _lines jsonb, _operation_key text, _description text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _src public.documents; _existing uuid; _new uuid; _l jsonb; _it public.document_items; _returned numeric; _items jsonb := '[]'::jsonb; _type public.document_type;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  SELECT * INTO _src FROM public.documents WHERE id = _source_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_company_member(_src.company_id) THEN RAISE EXCEPTION 'Belge bulunamadı'; END IF;
  SELECT id INTO _existing FROM public.documents WHERE company_id = _src.company_id AND operation_key = _operation_key;
  IF _existing IS NOT NULL THEN RETURN _existing; END IF;
  IF _src.type NOT IN ('sale_invoice','purchase_invoice','pos_sale') THEN RAISE EXCEPTION 'Bu belge türü için iade yapılamaz'; END IF;
  IF _src.status NOT IN ('approved','partially_paid','paid','completed') THEN RAISE EXCEPTION 'Yalnızca onaylı belgeler iade edilebilir'; END IF;
  IF _src.business_partner_id IS NULL THEN RAISE EXCEPTION 'Carisiz POS satışı iade edilemez; önce cari seçilmiş satış gerekir'; END IF;
  IF _lines IS NULL OR jsonb_typeof(_lines) <> 'array' OR jsonb_array_length(_lines) = 0 THEN RAISE EXCEPTION 'En az bir iade satırı gerekli'; END IF;
  _type := CASE WHEN _src.type = 'purchase_invoice' THEN 'purchase_return'::public.document_type ELSE 'sales_return'::public.document_type END;
  FOR _l IN SELECT * FROM jsonb_array_elements(_lines) LOOP
    IF coalesce((_l->>'quantity')::numeric,0) <= 0 THEN CONTINUE; END IF;
    SELECT * INTO _it FROM public.document_items WHERE id = (_l->>'item_id')::uuid AND document_id = _source_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'İade satırı orijinal belgede yok'; END IF;
    SELECT coalesce(sum(ri.quantity),0) INTO _returned FROM public.document_items ri JOIN public.documents rd ON rd.id = ri.document_id
      WHERE rd.source_document_id = _source_id AND rd.type = _type AND rd.status <> 'cancelled' AND ri.product_id = _it.product_id;
    IF _returned + (_l->>'quantity')::numeric > _it.quantity THEN
      RAISE EXCEPTION 'İade miktarı satılan miktarı aşıyor: % (kalan: %)', _it.product_name_snapshot, _it.quantity - _returned; END IF;
    _items := _items || jsonb_build_array(jsonb_build_object('product_id', _it.product_id, 'quantity', (_l->>'quantity')::numeric,
      'unit_price', _it.unit_price, 'discount_rate', _it.discount_rate, 'vat_rate', _it.vat_rate));
  END LOOP;
  IF jsonb_array_length(_items) = 0 THEN RAISE EXCEPTION 'En az bir satırda iade miktarı girin'; END IF;
  _new := public.document_create(_src.company_id, _type, _src.business_partner_id, now(), NULL,
    coalesce(nullif(trim(_description),''), _src.doc_number || ' iadesi'), _items, _operation_key, true);
  UPDATE public.documents SET source_document_id = _source_id WHERE id = _new;
  RETURN _new;
END $$;
REVOKE ALL ON FUNCTION public.document_return_create(uuid, jsonb, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.document_return_create(uuid, jsonb, text, text) TO authenticated;

-- Cari notları ve takip görevleri
CREATE TABLE public.partner_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL REFERENCES public.business_partners(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'note' CHECK (kind IN ('note','task')),
  body text NOT NULL CHECK (length(trim(body)) > 0),
  due_date date,
  done boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partner_notes_partner_idx ON public.partner_notes(partner_id, created_at DESC);
CREATE INDEX partner_notes_open_tasks_idx ON public.partner_notes(company_id, due_date) WHERE kind = 'task' AND NOT done;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.partner_notes TO authenticated;
GRANT ALL ON public.partner_notes TO service_role;
ALTER TABLE public.partner_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant read notes" ON public.partner_notes FOR SELECT TO authenticated USING (public.is_company_member(company_id));
CREATE POLICY "tenant add notes" ON public.partner_notes FOR INSERT TO authenticated WITH CHECK (public.is_company_member(company_id) AND created_by = auth.uid()
  AND EXISTS (SELECT 1 FROM public.business_partners b WHERE b.id = partner_id AND b.company_id = partner_notes.company_id));
CREATE POLICY "tenant update notes" ON public.partner_notes FOR UPDATE TO authenticated USING (public.is_company_member(company_id)) WITH CHECK (public.is_company_member(company_id));
CREATE POLICY "author or manager delete notes" ON public.partner_notes FOR DELETE TO authenticated USING (public.is_company_member(company_id) AND (created_by = auth.uid() OR public.has_company_role(company_id, ARRAY['owner','admin']::public.company_role[])));

-- Çoklu depo: ana depo = toplam stok - diğer depolardaki miktar
CREATE TABLE public.warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  address text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);
GRANT SELECT ON public.warehouses TO authenticated;
GRANT INSERT (company_id, name, address, is_active), UPDATE (name, address, is_active) ON public.warehouses TO authenticated;
GRANT ALL ON public.warehouses TO service_role;
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant read wh" ON public.warehouses FOR SELECT TO authenticated USING (public.is_company_member(company_id));
CREATE POLICY "stock managers add wh" ON public.warehouses FOR INSERT TO authenticated WITH CHECK (public.has_company_permission(company_id, 'stock.adjust'));
CREATE POLICY "stock managers edit wh" ON public.warehouses FOR UPDATE TO authenticated USING (public.has_company_permission(company_id, 'stock.adjust')) WITH CHECK (public.has_company_permission(company_id, 'stock.adjust'));

CREATE TABLE public.warehouse_stock (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity numeric NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  PRIMARY KEY (warehouse_id, product_id)
);
CREATE INDEX warehouse_stock_product_idx ON public.warehouse_stock(product_id);
GRANT SELECT ON public.warehouse_stock TO authenticated;
GRANT ALL ON public.warehouse_stock TO service_role;
ALTER TABLE public.warehouse_stock ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant read whs" ON public.warehouse_stock FOR SELECT TO authenticated USING (public.is_company_member(company_id));

CREATE TABLE public.warehouse_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  from_warehouse_id uuid REFERENCES public.warehouses(id),
  to_warehouse_id uuid REFERENCES public.warehouses(id),
  quantity numeric NOT NULL CHECK (quantity > 0),
  description text,
  operation_key text NOT NULL,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, operation_key)
);
CREATE INDEX warehouse_transfers_company_idx ON public.warehouse_transfers(company_id, created_at DESC);
GRANT SELECT ON public.warehouse_transfers TO authenticated;
GRANT ALL ON public.warehouse_transfers TO service_role;
ALTER TABLE public.warehouse_transfers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant read wht" ON public.warehouse_transfers FOR SELECT TO authenticated USING (public.is_company_member(company_id));

-- NULL depo = Ana depo
CREATE OR REPLACE FUNCTION public.warehouse_transfer(_product_id uuid, _from uuid, _to uuid, _quantity numeric, _description text, _operation_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _p public.products; _existing uuid; _id uuid; _avail numeric; _others numeric;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  SELECT * INTO _p FROM public.products WHERE id = _product_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_company_member(_p.company_id) THEN RAISE EXCEPTION 'Ürün bulunamadı'; END IF;
  IF NOT public.has_company_permission(_p.company_id, 'stock.adjust') THEN RAISE EXCEPTION 'Bu işlem için yetkiniz yok (stock.adjust)'; END IF;
  IF _operation_key IS NULL OR length(_operation_key) < 8 THEN RAISE EXCEPTION 'İşlem anahtarı gerekli'; END IF;
  SELECT id INTO _existing FROM public.warehouse_transfers WHERE company_id = _p.company_id AND operation_key = _operation_key;
  IF _existing IS NOT NULL THEN RETURN _existing; END IF;
  IF _quantity IS NULL OR _quantity <= 0 THEN RAISE EXCEPTION 'Miktar sıfırdan büyük olmalı'; END IF;
  IF _from IS NOT DISTINCT FROM _to THEN RAISE EXCEPTION 'Kaynak ve hedef depo farklı olmalı'; END IF;
  IF _from IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.warehouses WHERE id = _from AND company_id = _p.company_id) THEN RAISE EXCEPTION 'Kaynak depo bulunamadı'; END IF;
  IF _to IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.warehouses WHERE id = _to AND company_id = _p.company_id AND is_active) THEN RAISE EXCEPTION 'Hedef depo bulunamadı'; END IF;
  SELECT coalesce(sum(quantity),0) INTO _others FROM public.warehouse_stock WHERE product_id = _product_id;
  IF _from IS NULL THEN _avail := _p.quantity - _others;
  ELSE SELECT coalesce(quantity,0) INTO _avail FROM public.warehouse_stock WHERE warehouse_id = _from AND product_id = _product_id FOR UPDATE; _avail := coalesce(_avail,0); END IF;
  IF _avail < _quantity THEN RAISE EXCEPTION 'Kaynak depoda yetersiz stok (mevcut: %)', _avail; END IF;
  IF _from IS NOT NULL THEN UPDATE public.warehouse_stock SET quantity = quantity - _quantity WHERE warehouse_id = _from AND product_id = _product_id; END IF;
  IF _to IS NOT NULL THEN
    INSERT INTO public.warehouse_stock(company_id, warehouse_id, product_id, quantity) VALUES (_p.company_id, _to, _product_id, _quantity)
    ON CONFLICT (warehouse_id, product_id) DO UPDATE SET quantity = public.warehouse_stock.quantity + EXCLUDED.quantity;
  END IF;
  INSERT INTO public.warehouse_transfers(company_id, product_id, from_warehouse_id, to_warehouse_id, quantity, description, operation_key)
  VALUES (_p.company_id, _product_id, _from, _to, _quantity, _description, _operation_key) RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.warehouse_transfer(uuid, uuid, uuid, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.warehouse_transfer(uuid, uuid, uuid, numeric, text, text) TO authenticated;