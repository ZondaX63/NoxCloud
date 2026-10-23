DROP POLICY "stock managers add wh" ON public.warehouses;
DROP POLICY "stock managers edit wh" ON public.warehouses;
CREATE POLICY "stock managers add wh" ON public.warehouses FOR INSERT TO authenticated WITH CHECK (public.has_company_permission(company_id, 'counts.post'));
CREATE POLICY "stock managers edit wh" ON public.warehouses FOR UPDATE TO authenticated USING (public.has_company_permission(company_id, 'counts.post')) WITH CHECK (public.has_company_permission(company_id, 'counts.post'));
CREATE OR REPLACE FUNCTION public.warehouse_transfer(_product_id uuid, _from uuid, _to uuid, _quantity numeric, _description text, _operation_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _p public.products; _existing uuid; _id uuid; _avail numeric; _others numeric;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oturum gerekli'; END IF;
  SELECT * INTO _p FROM public.products WHERE id = _product_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_company_member(_p.company_id) THEN RAISE EXCEPTION 'Ürün bulunamadı'; END IF;
  IF NOT public.has_company_permission(_p.company_id, 'counts.post') THEN RAISE EXCEPTION 'Bu işlem için yetkiniz yok (counts.post)'; END IF;
  IF _operation_key IS NULL OR length(_operation_key) < 8 THEN RAISE EXCEPTION 'İşlem anahtarı gerekli'; END IF;
  SELECT id INTO _existing FROM public.warehouse_transfers WHERE company_id = _p.company_id AND operation_key = _operation_key;
  IF _existing IS NOT NULL THEN RETURN _existing; END IF;
  IF _quantity IS NULL OR _quantity <= 0 THEN RAISE EXCEPTION 'Miktar sıfırdan büyük olmalı'; END IF;
  IF _from IS NOT DISTINCT FROM _to THEN RAISE EXCEPTION 'Kaynak ve hedef depo farklı olmalı'; END IF;
  IF _from IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.warehouses WHERE id = _from AND company_id = _p.company_id) THEN RAISE EXCEPTION 'Kaynak depo bulunamadı'; END IF;
  IF _to IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.warehouses WHERE id = _to AND company_id = _p.company_id AND is_active) THEN RAISE EXCEPTION 'Hedef depo bulunamadı'; END IF;
  SELECT coalesce(sum(quantity),0) INTO _others FROM public.warehouse_stock WHERE product_id = _product_id;
  IF _from IS NULL THEN _avail := _p.quantity - _others;
  ELSE SELECT quantity INTO _avail FROM public.warehouse_stock WHERE warehouse_id = _from AND product_id = _product_id FOR UPDATE; _avail := coalesce(_avail,0); END IF;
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