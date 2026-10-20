REVOKE ALL ON public.payment_instruments FROM anon,authenticated;
GRANT SELECT ON public.payment_instruments TO authenticated;
GRANT ALL ON public.payment_instruments TO service_role;
REVOKE INSERT, UPDATE ON public.document_items FROM authenticated;
GRANT INSERT(company_id,document_id,product_id,quantity,unit_price,vat_rate,discount_rate,total,product_name_snapshot,product_sku_snapshot,product_unit_snapshot) ON public.document_items TO authenticated;
GRANT UPDATE(quantity,unit_price,vat_rate,discount_rate,total) ON public.document_items TO authenticated;
REVOKE INSERT,UPDATE ON public.documents FROM authenticated;
GRANT INSERT(company_id,business_partner_id,source_document_id,doc_number,type,status,currency,doc_date,due_date,description,operation_key) ON public.documents TO authenticated;
GRANT UPDATE(business_partner_id,doc_number,doc_date,due_date,description) ON public.documents TO authenticated;
CREATE OR REPLACE FUNCTION public.account_cancel_transaction(_transaction_id uuid,_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE tx public.account_transactions; r record; a public.accounts; sign integer;
BEGIN
 SELECT * INTO tx FROM public.account_transactions WHERE id=_transaction_id;
 IF tx.id IS NULL OR NOT public.has_company_role(tx.company_id,ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'İşlem bulunamadı veya yetkiniz yok'; END IF;
 PERFORM 1 FROM public.companies WHERE id=tx.company_id FOR UPDATE;
 IF tx.document_id IS NOT NULL THEN PERFORM 1 FROM public.documents WHERE id=tx.document_id FOR UPDATE; END IF;
 PERFORM 1 FROM public.accounts WHERE id IN (SELECT account_id FROM public.account_transactions WHERE id=tx.id OR (tx.transfer_group_id IS NOT NULL AND transfer_group_id=tx.transfer_group_id)) ORDER BY id FOR UPDATE;
 FOR r IN SELECT * FROM public.account_transactions WHERE (id=tx.id OR (tx.transfer_group_id IS NOT NULL AND transfer_group_id=tx.transfer_group_id)) AND status='active' ORDER BY account_id FOR UPDATE LOOP
 sign:=CASE WHEN r.type IN ('opening','income','collection','transfer_in') THEN 1 ELSE -1 END;
 SELECT * INTO a FROM public.accounts WHERE id=r.account_id;
 IF a.balance-sign*r.amount<0 AND NOT a.allow_negative THEN RAISE EXCEPTION 'İptal hesabı eksiye düşürür'; END IF;
 UPDATE public.accounts SET balance=balance-sign*r.amount WHERE id=r.account_id;
 UPDATE public.account_transactions SET status='cancelled',cancelled_at=now(),cancelled_by=auth.uid(),cancellation_reason=_reason WHERE id=r.id;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.instrument_lock_document() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 PERFORM 1 FROM public.documents WHERE id=NEW.document_id FOR UPDATE;
 RETURN NEW;
END $$;
CREATE TRIGGER instrument_lock_document BEFORE UPDATE ON public.payment_instruments FOR EACH ROW EXECUTE FUNCTION public.instrument_lock_document();