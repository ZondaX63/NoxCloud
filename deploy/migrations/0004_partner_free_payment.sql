ALTER TABLE public.account_transactions ADD COLUMN IF NOT EXISTS affects_partner boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.partner_payment_post(_partner_id uuid,_account_id uuid,_inflow boolean,_amount numeric,_date timestamptz,_description text,_fifo boolean,_operation_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.business_partners; a public.accounts; rest numeric; d record; part numeric; n int:=0; t uuid; allocated jsonb:='[]'::jsonb; existing uuid;
BEGIN
 SELECT * INTO p FROM public.business_partners WHERE id=_partner_id;
 IF NOT FOUND OR NOT public.has_company_permission(p.company_id,'payments.manage') THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 IF _operation_key IS NULL OR length(_operation_key)<8 THEN RAISE EXCEPTION 'İşlem anahtarı gerekli'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR round(_amount,2)<>_amount THEN RAISE EXCEPTION 'Geçersiz tutar'; END IF;
 PERFORM 1 FROM public.companies WHERE id=p.company_id FOR UPDATE;
 SELECT id INTO existing FROM public.account_transactions WHERE company_id=p.company_id AND (operation_key=_operation_key OR operation_key LIKE _operation_key||':%') LIMIT 1;
 IF existing IS NOT NULL THEN RETURN jsonb_build_object('duplicate',true); END IF;
 SELECT * INTO a FROM public.accounts WHERE id=_account_id AND company_id=p.company_id;
 IF a.id IS NULL OR a.currency<>'TRY' OR NOT a.is_active THEN RAISE EXCEPTION 'Aktif TL hesabı seçin'; END IF;
 PERFORM 1 FROM public.business_partners WHERE id=p.id FOR UPDATE;
 rest:=_amount;
 IF _fifo THEN
  FOR d IN SELECT id, doc_number, grand_total-paid_amount AS remaining FROM public.documents
    WHERE company_id=p.company_id AND business_partner_id=p.id AND status IN ('approved','partially_paid')
      AND type IN (CASE WHEN _inflow THEN 'sale_invoice'::document_type ELSE 'purchase_invoice'::document_type END, CASE WHEN _inflow THEN 'pos_sale'::document_type ELSE 'sales_return'::document_type END, CASE WHEN _inflow THEN 'purchase_return'::document_type ELSE 'purchase_invoice'::document_type END)
      AND grand_total-paid_amount>0
    ORDER BY coalesce(due_date,doc_date), doc_date, created_at
  LOOP
   EXIT WHEN rest<=0;
   part:=least(rest,d.remaining); n:=n+1;
   PERFORM public.document_pay(d.id,a.id,part,_operation_key||':'||n,coalesce(nullif(_description,''),'Cari tahsilat')||' · '||d.doc_number);
   allocated:=allocated||jsonb_build_object('document_id',d.id,'doc_number',d.doc_number,'amount',part);
   rest:=rest-part;
  END LOOP;
 END IF;
 IF rest>0 THEN
  t:=public.account_post(a.id,CASE WHEN _inflow THEN 'collection'::account_tx_type ELSE 'payment'::account_tx_type END,rest,coalesce(nullif(_description,''),CASE WHEN _inflow THEN 'Serbest cari tahsilat' ELSE 'Serbest cari ödeme' END),_operation_key,coalesce(_date,now()),p.id);
  UPDATE public.account_transactions SET affects_partner=true WHERE id=t;
  UPDATE public.business_partners SET balance=balance+CASE WHEN _inflow THEN -rest ELSE rest END WHERE id=p.id;
 END IF;
 RETURN jsonb_build_object('allocated',allocated,'unallocated',rest,'transaction_id',t);
END $$;
REVOKE ALL ON FUNCTION public.partner_payment_post(uuid,uuid,boolean,numeric,timestamptz,text,boolean,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.partner_payment_post(uuid,uuid,boolean,numeric,timestamptz,text,boolean,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.payment_cancel_effect() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.documents;
BEGIN
 IF OLD.status='active' AND NEW.status='cancelled' AND OLD.document_id IS NOT NULL THEN
 SELECT * INTO d FROM public.documents WHERE id=OLD.document_id FOR UPDATE;
 UPDATE public.documents SET paid_amount=paid_amount-OLD.amount,status=CASE WHEN paid_amount-OLD.amount=0 THEN 'approved'::public.document_status ELSE 'partially_paid'::public.document_status END WHERE id=d.id;
 UPDATE public.business_partners SET balance=balance+CASE WHEN d.type IN ('sale_invoice','purchase_return','pos_sale') THEN OLD.amount ELSE -OLD.amount END WHERE id=d.business_partner_id;
 UPDATE public.payment_instruments SET status='pending',transaction_id=NULL WHERE transaction_id=OLD.id;
 ELSIF OLD.status='active' AND NEW.status='cancelled' AND OLD.affects_partner AND OLD.business_partner_id IS NOT NULL THEN
 UPDATE public.business_partners SET balance=balance+CASE WHEN OLD.type='collection' THEN OLD.amount ELSE -OLD.amount END WHERE id=OLD.business_partner_id;
 END IF; RETURN NEW;
END $$;