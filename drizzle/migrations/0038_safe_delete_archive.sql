ALTER TABLE public.partner_openings ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active', ADD COLUMN IF NOT EXISTS cancelled_at timestamptz, ADD COLUMN IF NOT EXISTS cancelled_by uuid, ADD COLUMN IF NOT EXISTS cancellation_reason text;

CREATE OR REPLACE FUNCTION public.partner_opening_cancel(_opening_id uuid, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.partner_openings;
BEGIN
  SELECT * INTO o FROM public.partner_openings WHERE id=_opening_id FOR UPDATE;
  IF o.id IS NULL OR NOT public.has_company_permission(o.company_id,'partners.opening') THEN RAISE EXCEPTION 'Kayıt bulunamadı veya yetkiniz yok'; END IF;
  IF o.status='cancelled' THEN RETURN; END IF;
  PERFORM 1 FROM public.business_partners WHERE id=o.partner_id FOR UPDATE;
  UPDATE public.business_partners SET balance=balance-o.amount WHERE id=o.partner_id;
  UPDATE public.partner_openings SET status='cancelled',cancelled_at=now(),cancelled_by=auth.uid(),cancellation_reason=_reason WHERE id=o.id;
  INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(o.company_id,auth.uid(),'partner_opening',o.id,'cancel',jsonb_build_object('amount',o.amount,'reason',_reason));
END $$;

-- Cari silme: hareketsizse kalıcı silinir, hareketliyse arşivlenir (geçmiş korunur). Bakiye sıfır olmalı.
CREATE OR REPLACE FUNCTION public.partner_delete(_partner_id uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.business_partners; used boolean;
BEGIN
  SELECT * INTO p FROM public.business_partners WHERE id=_partner_id FOR UPDATE;
  IF p.id IS NULL OR NOT public.has_company_role(p.company_id,ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'Cari bulunamadı veya yetkiniz yok'; END IF;
  IF p.balance<>0 THEN RAISE EXCEPTION 'Bakiyesi sıfır olmayan cari silinemez (bakiye: %). Önce hesabı kapatın.', p.balance; END IF;
  used := EXISTS(SELECT 1 FROM public.documents WHERE business_partner_id=p.id)
       OR EXISTS(SELECT 1 FROM public.account_transactions WHERE business_partner_id=p.id)
       OR EXISTS(SELECT 1 FROM public.partner_openings WHERE partner_id=p.id)
       OR EXISTS(SELECT 1 FROM public.partner_transfers WHERE from_partner_id=p.id OR to_partner_id=p.id);
  IF used THEN
    UPDATE public.business_partners SET is_active=false WHERE id=p.id;
    INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(p.company_id,auth.uid(),'business_partner',p.id,'archive',jsonb_build_object('name',p.name));
    RETURN 'archived';
  END IF;
  DELETE FROM public.partner_notes WHERE partner_id=p.id;
  DELETE FROM public.product_suppliers WHERE business_partner_id=p.id;
  DELETE FROM public.business_partners WHERE id=p.id;
  INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(p.company_id,auth.uid(),'business_partner',p.id,'delete',jsonb_build_object('name',p.name));
  RETURN 'deleted';
END $$;

-- Ürün silme: hareketsizse kalıcı silinir, hareketliyse arşivlenir. Stok sıfır olmalı.
CREATE OR REPLACE FUNCTION public.product_delete(_product_id uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.products; used boolean;
BEGIN
  SELECT * INTO p FROM public.products WHERE id=_product_id FOR UPDATE;
  IF p.id IS NULL OR NOT public.has_company_role(p.company_id,ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'Ürün bulunamadı veya yetkiniz yok'; END IF;
  IF p.quantity<>0 THEN RAISE EXCEPTION 'Stoğu sıfır olmayan ürün silinemez (stok: %). Önce stok düzeltmesi yapın.', p.quantity; END IF;
  used := EXISTS(SELECT 1 FROM public.document_items WHERE product_id=p.id)
       OR EXISTS(SELECT 1 FROM public.stock_movements WHERE product_id=p.id)
       OR EXISTS(SELECT 1 FROM public.inventory_count_items WHERE product_id=p.id)
       OR EXISTS(SELECT 1 FROM public.warehouse_transfers WHERE product_id=p.id);
  IF used THEN
    UPDATE public.products SET is_active=false WHERE id=p.id;
    INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(p.company_id,auth.uid(),'product',p.id,'archive',jsonb_build_object('sku',p.sku,'name',p.name));
    RETURN 'archived';
  END IF;
  DELETE FROM public.warehouse_stock WHERE product_id=p.id;
  DELETE FROM public.products WHERE id=p.id;
  INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES(p.company_id,auth.uid(),'product',p.id,'delete',jsonb_build_object('sku',p.sku,'name',p.name));
  RETURN 'deleted';
END $$;

REVOKE DELETE ON public.products FROM authenticated;
REVOKE DELETE ON public.business_partners FROM authenticated;
REVOKE ALL ON FUNCTION public.partner_opening_cancel(uuid,text), public.partner_delete(uuid), public.product_delete(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.partner_opening_cancel(uuid,text), public.partner_delete(uuid), public.product_delete(uuid) TO authenticated;